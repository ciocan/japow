//! One resort and everybody on it. The time is an argument and nothing here reads a socket, so tests can run a
//! minute in a moment.
//!
//! What a page is drawing is only written down when a Frame is really on its way. A Frame that is skipped changes
//! nothing, and the next one makes up for it.

use crate::protocol::{
    BODY, Close, Frame, JUMPED, Moved, Newcomer, Pos, Pose, Seated, ToPage, VERSION, age, low, since, whole_metres,
};
use rayon::prelude::*;
use std::collections::{HashMap, VecDeque};
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering::Relaxed};
use tokio::sync::{mpsc, oneshot};

/// How many units there are in a metre.
pub const METRE: i32 = 256;

/// A page draws this many of the nearest riders, and keeps one it has until they are past `KEPT`.
const SHOWN: usize = 30;
const KEPT: usize = 36;
/// How far a rider can be when they appear, and when they are given up, squared.
const APPEARS: i64 = squared(300);
const LEAVES: i64 = squared(330);
const REACH: i32 = 330 * METRE;
/// Who is near is chosen every so many ticks, for a fifth of the riders in each.
const CHOOSE_EVERY: u64 = 5;
/// The size of a square of the grid.
const SQUARE: i32 = 128 * METRE;

/// The latest poses kept of each rider. A Move has at most this many.
const KEEPS: usize = 4;
/// Two pages name the same chair by times at most this far apart, in ms.
const SAME_CHAIR: i32 = 500;
/// How long an ID rests after its rider leaves, a page may go without a free place in its queue, and between dots.
const ID_RESTS: u64 = 60_000;
const TOO_SLOW: u64 = 5_000;
const DOTS_EVERY: u64 = 2_000;

const fn squared(metres: i64) -> i64 {
    let units = metres * METRE as i64;
    units * units
}

/// How often poses are sent: every one of the nearest few, and the latest of the others now and then.
struct Rate {
    near: usize,
    far_every: u64,
}

const NORMAL: Rate = Rate { near: 10, far_every: 3 };
const BUSY: Rate = Rate { near: 6, far_every: 5 };

/// The server's clock, and the time since it started, in ms. The second one never jumps.
#[derive(Clone, Copy, Debug)]
pub struct Now {
    pub unix: u64,
    pub up: u64,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Bounds {
    pub min: Pos,
    pub max: Pos,
}

impl Bounds {
    pub fn contains(&self, at: Pos) -> bool {
        (self.min.x..=self.max.x).contains(&at.x)
            && (self.min.y..=self.max.y).contains(&at.y)
            && (self.min.z..=self.max.z).contains(&at.z)
    }
}

/// The way to one page: a short queue of messages, and the reason when it has to go.
pub struct Outbox {
    pub frames: mpsc::Sender<Vec<u8>>,
    pub close: oneshot::Sender<Close>,
}

/// What a tick has to say for itself.
#[derive(Clone, Copy, Debug, Default)]
pub struct Report {
    /// Pages that had no free place for a Frame.
    pub skipped: usize,
}

enum Place {
    /// They have said Hello, but are not on the mountain yet.
    Nowhere,
    Riding,
    Chair(Seated),
}

struct Rider {
    id: u16,
    colour: u8,
    name: Arc<str>,
    place: Place,
    at: Pos,
    /// The latest poses, where pose number `n` is at `n % KEEPS`, and how many there were so far.
    poses: [Pose; KEEPS],
    count: u64,
    /// How many there were at the last tick. The ones after it are new in this tick.
    counted: u64,
    /// Poses before this number are from before their last lift.
    fresh_from: u64,
    /// The number after that of the last pose that jumped, or 0.
    jumped: u64,
    /// How often they changed chair or seat.
    chair: u64,
}

impl Rider {
    /// The poses from number `from` on, except those that are too old to be kept.
    fn poses_from(&self, from: u64) -> impl Iterator<Item = (u64, &Pose)> {
        let first = from.max(self.fresh_from).max(self.count.saturating_sub(KEEPS as u64));
        (first..self.count).map(|n| (n, &self.poses[n as usize % KEEPS]))
    }
}

/// Somebody that a page is drawing, and what it knows of them.
#[derive(Clone, Copy)]
struct Shown {
    id: u16,
    count: u64,
    chair: u64,
}

struct Page {
    outbox: Outbox,
    /// Who it should draw, the nearest first, and who it does draw.
    wanted: Vec<u16>,
    shown: Vec<Shown>,
    /// Nobody has been chosen for it yet.
    fresh: bool,
    full_since: Option<u64>,
    dots: bool,
    next_dots: u64,
    /// What goes out at the end of this tick.
    ready: Vec<Vec<u8>>,
}

/// Every rider, by place in a list and by ID. `pages` in the world has the same order.
struct Crowd {
    riders: Vec<Rider>,
    index: Vec<u32>,
}

const NOBODY: u32 = u32::MAX;

impl Crowd {
    fn index(&self, id: u16) -> Option<usize> {
        let index = self.index[usize::from(id)];
        (index != NOBODY).then_some(index as usize)
    }
}

pub struct World {
    crowd: Crowd,
    pages: Vec<Page>,
    ids: Ids,
    chairs: Chairs,
    grid: Grid,
    tick: u64,
}

impl World {
    pub fn new(bounds: Bounds) -> Self {
        World {
            crowd: Crowd { riders: Vec::new(), index: vec![NOBODY; 1 << 16] },
            pages: Vec::new(),
            ids: Ids::default(),
            chairs: Chairs::default(),
            grid: Grid::new(bounds),
            tick: 0,
        }
    }

    /// Everybody who has said Hello, also before they are on the mountain.
    pub fn riders(&self) -> usize {
        self.crowd.riders.len()
    }

    /// Welcome a rider, unless every ID is taken or resting.
    pub fn join(&mut self, name: Arc<str>, colour: u8, outbox: Outbox, now: Now) -> Option<u16> {
        let id = self.ids.take(now.up)?;
        self.crowd.index[usize::from(id)] = self.crowd.riders.len() as u32;
        self.crowd.riders.push(Rider {
            id,
            colour,
            name,
            place: Place::Nowhere,
            at: Pos::default(),
            poses: std::array::from_fn(|_| Pose { time: 0, flags: 0, at: Pos::default(), body: [0; BODY] }),
            count: 0,
            counted: 0,
            fresh_from: 0,
            jumped: 0,
            chair: 0,
        });
        let riders = u16::try_from(self.riders()).unwrap_or(u16::MAX);
        let welcome = ToPage::Welcome { version: VERSION, id, unix: now.unix, riders };
        // The queue is empty. If the page has gone already, a leave() is on its way.
        let _ = outbox.frames.try_send(welcome.encode());
        self.pages.push(Page {
            outbox,
            wanted: Vec::new(),
            shown: Vec::new(),
            fresh: true,
            full_since: None,
            dots: false,
            next_dots: 0,
            ready: Vec::new(),
        });
        Some(id)
    }

    /// New poses of a rider, the oldest first. They must be on the map.
    pub fn moved(&mut self, id: u16, poses: Vec<Pose>) {
        let Some(rider) = self.crowd.index(id).map(|i| &mut self.crowd.riders[i]) else {
            return;
        };
        if let Place::Chair(seated) = rider.place {
            self.chairs.stand(seated);
        }
        for pose in poses {
            rider.at = pose.at;
            if pose.flags & JUMPED != 0 {
                rider.jumped = rider.count + 1;
            }
            rider.poses[rider.count as usize % KEEPS] = pose;
            rider.count += 1;
            rider.place = Place::Riding;
        }
    }

    /// A rider is on the chair that left at `departed`, now at this place on the map.
    pub fn chair(&mut self, id: u16, lift: u8, departed: u32, at: Pos) {
        let Some(rider) = self.crowd.index(id).map(|i| &mut self.crowd.riders[i]) else {
            return;
        };
        rider.at = at;
        if let Place::Chair(seated) = rider.place {
            if seated.lift == lift && same_chair(seated.departed, departed) {
                return;
            }
            self.chairs.stand(seated);
        }
        rider.place = Place::Chair(self.chairs.sit(id, lift, departed));
        rider.chair += 1;
        rider.fresh_from = rider.count;
    }

    pub fn dots(&mut self, id: u16, on: bool) {
        if let Some(i) = self.crowd.index(id) {
            self.pages[i].dots = on;
        }
    }

    pub fn leave(&mut self, id: u16, now: Now) {
        self.remove(id, now);
    }

    fn remove(&mut self, id: u16, now: Now) -> Option<Page> {
        let i = self.crowd.index(id)?;
        let rider = self.crowd.riders.swap_remove(i);
        let page = self.pages.swap_remove(i);
        self.crowd.index[usize::from(id)] = NOBODY;
        if let Some(moved) = self.crowd.riders.get(i) {
            self.crowd.index[usize::from(moved.id)] = i as u32;
        }
        if let Place::Chair(seated) = rider.place {
            self.chairs.stand(seated);
        }
        self.ids.rest(id, now.up + ID_RESTS);
        Some(page)
    }

    /// Tell every page what changed around its rider. Call it every 100 ms.
    pub fn tick(&mut self, now: Now, busy: bool) -> Report {
        self.tick += 1;
        self.grid.fill(&self.crowd.riders);
        let view =
            View { crowd: &self.crowd, grid: &self.grid, tick: self.tick, now, rate: if busy { BUSY } else { NORMAL } };
        let skipped = AtomicUsize::new(0);
        // From here on only a page's own notes change, so the pages can be done side by side.
        self.pages.par_iter_mut().zip(&self.crowd.riders).with_min_len(16).for_each_init(
            Scratch::default,
            |scratch, (page, me)| {
                if !view.update(page, me, scratch) {
                    skipped.fetch_add(1, Relaxed);
                }
            },
        );
        // Sending wakes the connections, and they would take the processor from the Frames that are not ready yet.
        for page in &mut self.pages {
            for message in page.ready.drain(..) {
                let _ = page.outbox.frames.try_send(message);
            }
        }
        let slow = |page: &Page| page.full_since.is_some_and(|since| now.up - since >= TOO_SLOW);
        let slow: Vec<u16> =
            self.pages.iter().zip(&self.crowd.riders).filter(|(page, _)| slow(page)).map(|(_, me)| me.id).collect();
        for rider in &mut self.crowd.riders {
            rider.counted = rider.count;
        }
        for id in slow {
            if let Some(page) = self.remove(id, now) {
                let _ = page.outbox.close.send(Close::Slow);
            }
        }
        Report { skipped: skipped.into_inner() }
    }
}

/// Memory that is used again for the next page.
#[derive(Default)]
struct Scratch {
    near: Vec<(i64, u16)>,
    next: Vec<Shown>,
    frame: Frame,
}

/// The mountain as it is during one tick.
struct View<'a> {
    crowd: &'a Crowd,
    grid: &'a Grid,
    tick: u64,
    now: Now,
    rate: Rate,
}

impl View<'_> {
    /// Get ready what a page needs. It is false when there is no place in its queue.
    fn update(&self, page: &mut Page, me: &Rider, scratch: &mut Scratch) -> bool {
        let placed = !matches!(me.place, Place::Nowhere);
        if placed && (page.fresh || (self.tick + u64::from(me.id)).is_multiple_of(CHOOSE_EVERY)) {
            page.fresh = false;
            self.choose(page, me, &mut scratch.near);
        }
        if page.outbox.frames.is_closed() {
            // Its leave() is on the way.
            return true;
        }
        // Only the world fills this queue, so a place that is free now is still free when the Frame is ready. Without
        // one, nothing may be written down.
        let mut places = page.outbox.frames.capacity();
        if places == 0 {
            page.full_since.get_or_insert(self.now.up);
            return false;
        }
        page.full_since = None;
        self.write(&page.wanted, &mut page.shown, me.id, scratch);
        if !scratch.frame.is_empty() {
            page.ready.push(scratch.frame.encode());
            places -= 1;
        }
        if page.dots && self.now.up >= page.next_dots && places > 0 {
            page.ready.push(self.dots(me.id));
            page.next_dots = self.now.up + DOTS_EVERY;
        }
        true
    }

    /// Choose who a page should draw: the nearest 30, and those it has until they are too far down the list.
    fn choose(&self, page: &mut Page, me: &Rider, near: &mut Vec<(i64, u16)>) {
        near.clear();
        self.grid.around(me.at, |id, at| {
            let far = distance(me.at, at);
            if far <= LEAVES && id != me.id {
                near.push((far, id));
            }
        });
        if near.len() > KEPT {
            near.select_nth_unstable(KEPT - 1);
            near.truncate(KEPT);
        }
        near.sort_unstable();
        page.wanted.clear();
        for (i, (far, id)) in near.iter().enumerate() {
            if (i < SHOWN && *far <= APPEARS) || page.shown.iter().any(|s| s.id == *id) {
                page.wanted.push(*id);
            }
        }
    }

    /// Fill in a Frame, and note in `shown` what the page will know after it.
    fn write(&self, wanted: &[u16], shown: &mut Vec<Shown>, me: u16, Scratch { frame, next, .. }: &mut Scratch) {
        let time = low(self.now.unix);
        frame.clear(time);
        next.clear();
        let mut stay = 0;
        for (i, id) in wanted.iter().enumerate() {
            // They may have left since they were chosen.
            let Some(rider) = self.crowd.index(*id) else { continue };
            // Mostly a page draws the same riders in the same order as before.
            let same = shown.get(next.len()).filter(|s| s.id == *id);
            let known = same.or_else(|| shown.iter().find(|s| s.id == *id)).copied();
            stay += usize::from(known.is_some());
            let near = i < self.rate.near;
            // Each pair has its own turn, so that the poses of the far ones do not all come at once. Looking at a
            // rider costs most of a tick's time, so leave them alone until then.
            let turn = self.tick + u64::from(me) + u64::from(*id);
            if !near && !turn.is_multiple_of(self.rate.far_every) {
                next.extend(known);
                continue;
            }
            let rider = &self.crowd.riders[rider];
            let mut told = known.unwrap_or_else(|| {
                frame.new.push(Newcomer { id: *id, colour: rider.colour, name: rider.name.clone() });
                Shown { id: *id, count: 0, chair: 0 }
            });
            if let Place::Chair(seated) = rider.place {
                if told.chair != rider.chair {
                    frame.chairs.push(seated);
                }
            } else {
                // What is new in this tick, or else the latest, unless the page has it already.
                let latest = rider.count - 1;
                let first = if near && known.is_some() { rider.counted.min(latest) } else { latest };
                let mut jumped = rider.jumped > told.count && known.is_some();
                for (n, pose) in rider.poses_from(first.max(told.count)) {
                    // A jump in a pose that is left out is told with the next one that is not.
                    let flags = if jumped && rider.jumped <= n { pose.flags | JUMPED } else { pose.flags };
                    jumped = false;
                    frame.moves.push(Moved { id: *id, age: age(time, pose.time), flags, at: pose.at, body: pose.body });
                }
            }
            told.count = rider.count;
            told.chair = rider.chair;
            next.push(told);
        }
        if stay < shown.len() {
            let gone = shown.iter().filter(|s| !next.iter().any(|n| n.id == s.id));
            frame.gone.extend(gone.map(|s| s.id));
        }
        std::mem::swap(shown, next);
    }

    /// Everybody on the mountain but one, as a message.
    fn dots(&self, me: u16) -> Vec<u8> {
        let placed = |r: &&Rider| r.id != me && !matches!(r.place, Place::Nowhere);
        let dot = |r: &Rider| (whole_metres(r.at.x), whole_metres(r.at.z));
        ToPage::Dots(self.crowd.riders.iter().filter(placed).map(dot).collect()).encode()
    }
}

/// The distance between two places, squared.
fn distance(a: Pos, b: Pos) -> i64 {
    let square = |a: i32, b: i32| i64::from(a - b).pow(2);
    square(a.x, b.x) + square(a.y, b.y) + square(a.z, b.z)
}

/// Everybody on the mountain by square, filled again in every tick.
struct Grid {
    bounds: Bounds,
    columns: usize,
    rows: usize,
    /// The riders of square `i` are `riders[starts[i]..starts[i + 1]]`.
    starts: Vec<u32>,
    riders: Vec<(u16, Pos)>,
}

impl Grid {
    fn new(bounds: Bounds) -> Self {
        let squares = |min: i32, max: i32| ((max - min) / SQUARE + 1) as usize;
        let (columns, rows) = (squares(bounds.min.x, bounds.max.x), squares(bounds.min.z, bounds.max.z));
        Grid { bounds, columns, rows, starts: vec![0; columns * rows + 1], riders: Vec::new() }
    }

    /// The column or row of a coordinate. What is off the map counts to the last one.
    fn line(v: i32, min: i32, count: usize) -> usize {
        (((v - min) / SQUARE).max(0) as usize).min(count - 1)
    }

    fn square(&self, at: Pos) -> usize {
        let column = Self::line(at.x, self.bounds.min.x, self.columns);
        Self::line(at.z, self.bounds.min.z, self.rows) * self.columns + column
    }

    /// Count the riders of each square, turn the counts into places in the list, and put everyone in theirs.
    fn fill(&mut self, riders: &[Rider]) {
        let placed = || riders.iter().filter(|r| !matches!(r.place, Place::Nowhere));
        self.starts.fill(0);
        for rider in placed() {
            let square = self.square(rider.at);
            self.starts[square] += 1;
        }
        let mut end = 0;
        for start in &mut self.starts {
            end += *start;
            *start = end;
        }
        self.riders.clear();
        self.riders.resize(end as usize, (0, Pos::default()));
        for rider in placed() {
            let square = self.square(rider.at);
            self.starts[square] -= 1;
            self.riders[self.starts[square] as usize] = (rider.id, rider.at);
        }
    }

    /// Everybody in the squares that anyone within reach can be in.
    fn around(&self, at: Pos, mut visit: impl FnMut(u16, Pos)) {
        let columns = Self::line(at.x - REACH, self.bounds.min.x, self.columns)
            ..=Self::line(at.x + REACH, self.bounds.min.x, self.columns);
        for row in Self::line(at.z - REACH, self.bounds.min.z, self.rows)
            ..=Self::line(at.z + REACH, self.bounds.min.z, self.rows)
        {
            // The squares of one row are next to each other in the list.
            let row = row * self.columns;
            let riders = self.starts[row + columns.start()] as usize..self.starts[row + columns.end() + 1] as usize;
            for (id, at) in &self.riders[riders] {
                visit(*id, *at);
            }
        }
    }
}

/// The IDs, and those that rest because their rider has just left.
#[derive(Default)]
struct Ids {
    never_used: u32,
    resting: VecDeque<(u64, u16)>,
}

impl Ids {
    fn take(&mut self, now: u64) -> Option<u16> {
        if self.resting.front().is_some_and(|(until, _)| *until <= now) {
            return self.resting.pop_front().map(|(_, id)| id);
        }
        let id = u16::try_from(self.never_used).ok()?;
        self.never_used += 1;
        Some(id)
    }

    fn rest(&mut self, id: u16, until: u64) {
        self.resting.push_back((until, id));
    }
}

fn same_chair(a: u32, b: u32) -> bool {
    (-SAME_CHAIR..=SAME_CHAIR).contains(&since(a, b))
}

/// The chairs with somebody on them, by lift.
#[derive(Default)]
struct Chairs(HashMap<u8, Vec<Chair>>);

struct Chair {
    departed: u32,
    /// One bit for each seat that is taken. The server does not know how many a chair really has.
    taken: [u64; 4],
}

impl Chairs {
    /// Take the lowest free seat. All pages are told the time that the first rider gave.
    fn sit(&mut self, id: u16, lift: u8, departed: u32) -> Seated {
        let chairs = self.0.entry(lift).or_default();
        let i = chairs.iter().position(|c| same_chair(c.departed, departed)).unwrap_or_else(|| {
            chairs.push(Chair { departed, taken: [0; 4] });
            chairs.len() - 1
        });
        let chair = &mut chairs[i];
        // When all 256 are taken, the last one is shared.
        let seat = (0..=255_u8).find(|s| chair.taken[usize::from(s / 64)] >> (s % 64) & 1 == 0).unwrap_or(255);
        chair.taken[usize::from(seat / 64)] |= 1 << (seat % 64);
        Seated { id, lift, seat, departed: chair.departed }
    }

    fn stand(&mut self, seated: Seated) {
        let Some(chairs) = self.0.get_mut(&seated.lift) else {
            return;
        };
        let Some(i) = chairs.iter().position(|c| c.departed == seated.departed) else {
            return;
        };
        chairs[i].taken[usize::from(seated.seat / 64)] &= !(1 << (seated.seat % 64));
        if chairs[i].taken == [0; 4] {
            chairs.swap_remove(i);
        }
    }
}
