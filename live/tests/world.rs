//! Who sees whom, how often, and what a page is told when somebody comes or goes.

use japow_live::protocol::*;
use japow_live::world::{Bounds, Now, Outbox, World};
use std::collections::{BTreeMap, BTreeSet};
use tokio::sync::{mpsc, oneshot};

/// One second before the low 32 bits of the clock start again from 0.
const START: u64 = (1 << 32) * 419 - 1000;

struct Page {
    inbox: mpsc::Receiver<Vec<u8>>,
    close: oneshot::Receiver<Close>,
    /// Who this page is drawing.
    known: BTreeSet<u16>,
}

struct Sim {
    world: World,
    now: Now,
    busy: bool,
    pages: BTreeMap<u16, Page>,
}

fn at(x: f64, z: f64) -> Pos {
    Pos { x: (x * 256.) as i32, y: 0, z: (z * 256.) as i32 }
}

impl Sim {
    fn new() -> Self {
        let bounds = Bounds { min: at(-3640., -5260.), max: at(1300., 1000.) };
        let now = Now { unix: START, up: 0 };
        Sim { world: World::new(bounds), now, busy: false, pages: BTreeMap::new() }
    }

    fn join(&mut self) -> u16 {
        let (frames, mut inbox) = mpsc::channel(4);
        let (close, closed) = oneshot::channel();
        let name = format!("r{}", self.pages.len());
        let id = self.world.join(name.into(), 3, Outbox { frames, close }, self.now).unwrap();
        let welcome = ToPage::decode(&inbox.try_recv().unwrap()).unwrap();
        let riders = self.world.riders() as u16;
        assert_eq!(welcome, ToPage::Welcome { version: 1, id, unix: self.now.unix, riders });
        self.pages.insert(id, Page { inbox, close: closed, known: BTreeSet::new() });
        id
    }

    /// Join and stand at a place.
    fn place(&mut self, x: f64, z: f64) -> u16 {
        let id = self.join();
        self.pose(id, x, z);
        id
    }

    fn pose_with(&mut self, id: u16, flags: u8, x: f64, z: f64) {
        let pose = Pose { time: low(self.now.unix), flags, at: at(x, z), body: [id as u8; BODY] };
        self.world.moved(id, vec![pose]);
    }

    fn pose(&mut self, id: u16, x: f64, z: f64) {
        self.pose_with(id, 0, x, z);
    }

    fn tick(&mut self) {
        self.now.unix += 100;
        self.now.up += 100;
        self.world.tick(self.now, self.busy);
    }

    fn ticks(&mut self, count: usize) {
        (0..count).for_each(|_| self.tick());
    }

    /// Everything that waits for a page, as one Frame, and the last dots.
    fn read_all(&mut self, id: u16) -> (Frame, Option<Vec<(i16, i16)>>) {
        let page = self.pages.get_mut(&id).unwrap();
        let (mut all, mut last) = (Frame::default(), None);
        while let Ok(bytes) = page.inbox.try_recv() {
            match ToPage::decode(&bytes).unwrap() {
                ToPage::Frame(frame) => {
                    assert!(!frame.is_empty(), "a Frame with nothing to say");
                    for id in &frame.gone {
                        assert!(page.known.remove(id), "{id} is gone but was never here, or twice");
                    }
                    for new in &frame.new {
                        assert!(page.known.insert(new.id), "{} is new twice", new.id);
                    }
                    let seen = frame.moves.iter().map(|m| m.id).chain(frame.chairs.iter().map(|c| c.id));
                    for other in seen {
                        assert!(page.known.contains(&other), "{other} moved before being new");
                        assert_ne!(other, id, "a page is told about its own rider");
                    }
                    assert!(page.known.len() <= 36);
                    all.time = frame.time;
                    all.gone.extend(frame.gone);
                    all.new.extend(frame.new);
                    all.moves.extend(frame.moves);
                    all.chairs.extend(frame.chairs);
                }
                ToPage::Dots(dots) => last = Some(dots),
                other => panic!("{other:?}"),
            }
        }
        (all, last)
    }

    fn read(&mut self, id: u16) -> Frame {
        self.read_all(id).0
    }

    fn read_everyone_but(&mut self, id: u16) {
        let others: Vec<u16> = self.pages.keys().copied().filter(|other| *other != id).collect();
        for other in others {
            self.read(other);
        }
    }

    /// Who a page draws once its 30 have been chosen again. read() checks what every other page is told too.
    fn sees(&mut self, id: u16) -> BTreeSet<u16> {
        // 5 ticks to be chosen, and up to 5 more until the turn of one who is far.
        for _ in 0..10 {
            self.tick();
            self.read_everyone_but(id);
            self.read(id);
        }
        self.pages[&id].known.clone()
    }
}

fn new_ids(frame: &Frame) -> Vec<u16> {
    frame.new.iter().map(|n| n.id).collect()
}

#[test]
fn a_page_sees_the_nearest_30() {
    let mut sim = Sim::new();
    let me = sim.place(0., 0.);
    // The far ones come first, so the order they joined in does not help. They cross several squares.
    let others: Vec<u16> = (1..=50).rev().map(|i| sim.place(-5. * f64::from(i), 0.)).collect();
    assert_eq!(sim.sees(me), others[20..].iter().copied().collect());
}

#[test]
fn a_rider_is_shown_within_300_m_and_kept_until_330() {
    let mut sim = Sim::new();
    let (me, other) = (sim.place(0., 0.), sim.place(-301., 0.));
    assert!(sim.sees(me).is_empty());
    for (x, seen) in [(-299., true), (-329., true), (-331., false), (-329., false), (-301., false), (-300., true)] {
        sim.pose(other, x, 0.);
        assert_eq!(sim.sees(me).contains(&other), seen, "at {x} m");
    }
}

#[test]
fn a_rider_is_kept_until_past_36th_place() {
    let mut sim = Sim::new();
    let me = sim.place(0., 0.);
    let edge = sim.place(100., 0.);
    for i in 1..=29 {
        sim.place(f64::from(i), 0.);
    }
    assert!(sim.sees(me).contains(&edge)); // the 30th
    for i in 30..=35 {
        sim.place(f64::from(i), 0.);
        assert!(sim.sees(me).contains(&edge), "pushed out by number {i}");
    }
    sim.place(36., 0.);
    assert!(!sim.sees(me).contains(&edge)); // the 37th
}

#[test]
fn people_who_were_never_placed_are_not_seen() {
    let mut sim = Sim::new();
    let (me, waiting) = (sim.place(0., 0.), sim.join());
    assert!(sim.sees(me).is_empty());
    assert_eq!(sim.world.riders(), 2);
    sim.pose(waiting, 1., 0.);
    assert_eq!(sim.sees(me), [waiting].into());
    // They see others from their own first tick.
    let late = sim.place(2., 0.);
    sim.tick();
    assert_eq!(new_ids(&sim.read(late)).len(), 2);
}

/// Poses a page gets of each of 30 riders, from the nearest, when each makes one in every tick.
fn rates(busy: bool) -> Vec<usize> {
    let mut sim = Sim::new();
    sim.busy = busy;
    let me = sim.place(0., 0.);
    let others: Vec<u16> = (1..=30).map(|i| sim.place(f64::from(i), 0.)).collect();
    assert_eq!(sim.sees(me).len(), 30);
    let mut counts = BTreeMap::new();
    for _ in 0..30 {
        for (i, id) in others.iter().enumerate() {
            sim.pose(*id, 1. + i as f64, 0.);
        }
        sim.tick();
        let frame = sim.read(me);
        for moved in &frame.moves {
            assert_eq!(moved.age, 100);
            *counts.entry(moved.id).or_insert(0) += 1;
        }
    }
    others.iter().map(|id| counts[id]).collect()
}

#[test]
fn the_nearest_10_come_at_the_full_rate_and_the_others_at_a_third() {
    assert_eq!(rates(false), [vec![30; 10], vec![10; 20]].concat());
}

#[test]
fn on_a_busy_line_only_6_come_at_the_full_rate() {
    assert_eq!(rates(true), [vec![30; 6], vec![6; 24]].concat());
}

#[test]
fn both_poses_of_a_move_arrive_in_order() {
    let mut sim = Sim::new();
    let (me, other) = (sim.place(0., 0.), sim.place(1., 0.));
    sim.sees(me);
    let time = low(sim.now.unix);
    let pose = |ago, x| Pose { time: time.wrapping_sub(ago), flags: 0, at: at(x, 0.), body: [9; BODY] };
    sim.world.moved(other, vec![pose(100, 2.), pose(0, 3.)]);
    sim.tick();
    let frame = sim.read(me);
    let got: Vec<_> = frame.moves.iter().map(|m| (m.age, m.at, m.body[0])).collect();
    assert_eq!(got, [(200, at(2., 0.), 9), (100, at(3., 0.), 9)]);
    // Nothing new was made since, so there is nothing to say.
    sim.ticks(10);
    assert_eq!(sim.read(me), Frame::default());
}

#[test]
fn who_comes_near_does_not_bring_their_old_poses() {
    let mut sim = Sim::new();
    let me = sim.place(0., 0.);
    let near: Vec<u16> = (1..=10).map(|i| sim.place(f64::from(i), 0.)).collect();
    let far = sim.place(20., 0.);
    sim.sees(me);
    // They ride for two ticks without a turn, and then somebody nearer leaves.
    let mut sent = 0;
    for _ in 0..12 {
        sim.pose(far, 20., 0.);
        sim.tick();
        sent += sim.read(me).moves.len();
    }
    assert_eq!(sent, 4);
    sim.world.leave(near[0], sim.now);
    let mut most = 0;
    for _ in 0..12 {
        sim.pose(far, 20., 0.);
        sim.tick();
        most = most.max(sim.read(me).moves.len());
    }
    assert_eq!(most, 1);
    // One that stops is still seen where they stopped.
    sim.pose(far, 21., 0.);
    sim.tick();
    assert_eq!(sim.read(me).moves[0].at, at(21., 0.));
}

#[test]
fn a_far_rider_is_new_when_their_turn_comes() {
    let mut sim = Sim::new();
    let me = sim.place(0., 0.);
    for i in 1..=30 {
        sim.place(f64::from(i), 0.);
    }
    let mut ticks = vec![];
    for tick in 0..3 {
        sim.tick();
        let frame = sim.read(me);
        assert_eq!(new_ids(&frame), frame.moves.iter().map(|m| m.id).collect::<Vec<_>>());
        ticks.extend(new_ids(&frame).iter().map(|_| tick));
    }
    let count = |tick| ticks.iter().filter(|t| **t == tick).count();
    assert_eq!((ticks.len(), count(0) >= 10 + 6, count(2) >= 6), (30, true, true));
}

#[test]
fn a_jump_is_not_lost_between_two_poses_that_were_sent() {
    let mut sim = Sim::new();
    let me = sim.place(0., 0.);
    for i in 1..=10 {
        sim.place(f64::from(i), 0.);
    }
    let far = sim.place(20., 0.); // at a third of the rate, so most of their poses are left out
    sim.sees(me);
    let mut flags = vec![];
    for i in 0..12 {
        sim.pose_with(far, if i == 4 { JUMPED } else { 0 }, 20. + f64::from(i), 0.);
        sim.tick();
        flags.extend(sim.read(me).moves.iter().filter(|m| m.id == far).map(|m| m.flags));
    }
    assert_eq!((flags.len(), flags.iter().filter(|f| **f == JUMPED).count()), (4, 1), "{flags:?}");
}

#[test]
fn a_rider_who_leaves_is_gone_once() {
    let mut sim = Sim::new();
    let (me, other) = (sim.place(0., 0.), sim.place(1., 0.));
    assert_eq!(sim.sees(me), [other].into());
    sim.world.leave(other, sim.now);
    sim.tick();
    assert_eq!(sim.read(me).gone, [other]);
    sim.ticks(10);
    assert_eq!(sim.read(me), Frame::default());
}

#[test]
fn skipped_frames_lose_nobody() {
    let mut sim = Sim::new();
    let me = sim.place(0., 0.);
    let (stays, leaves) = (sim.place(1., 0.), sim.place(2., 0.));
    assert_eq!(sim.sees(me), [stays, leaves].into());
    // Not reading fills the queue, and what happens then is told later.
    for _ in 0..4 {
        sim.pose(stays, 1., 0.);
        sim.tick();
        sim.read_everyone_but(me);
    }
    sim.world.leave(leaves, sim.now);
    let comes = sim.place(3., 0.);
    let passes = sim.place(4., 0.);
    for _ in 0..10 {
        sim.pose(stays, 1., 0.);
        sim.now = Now { unix: sim.now.unix + 100, up: sim.now.up + 100 };
        assert_eq!(sim.world.tick(sim.now, false).skipped, 1);
        sim.read_everyone_but(me);
    }
    sim.world.leave(passes, sim.now);
    assert!(sim.read(me).gone.is_empty()); // the four that waited are from before
    let seen = sim.sees(me); // read() checks that nobody is new or gone twice
    assert_eq!(seen, [stays, comes].into());
}

#[test]
fn a_page_that_never_reads_is_closed_after_5_s() {
    let mut sim = Sim::new();
    let (me, other) = (sim.place(0., 0.), sim.place(1., 0.));
    let mut full = 0;
    while sim.world.riders() == 2 {
        sim.pose(other, 1., 0.);
        sim.tick();
        sim.read(other);
        full += 1;
        assert!(full < 100);
    }
    // Four Frames fit, and the fifth tick is the first without a place.
    assert_eq!(full, 5 + 50);
    assert_eq!(sim.pages.get_mut(&me).unwrap().close.try_recv(), Ok(Close::Slow));
    sim.tick();
    assert_eq!(sim.read(other).gone, [me]);
}

#[test]
fn riders_on_a_chair_get_the_lowest_free_seat() {
    let mut sim = Sim::new();
    let me = sim.place(0., 0.);
    let time = low(sim.now.unix);
    let riders: Vec<u16> = (0..4).map(|_| sim.join()).collect();
    // The pages disagree by up to 500 ms, also across the wrap, and everyone is told the same time.
    for (id, off) in riders.iter().zip([0, 500, -500]) {
        sim.world.chair(*id, 2, time.wrapping_add_signed(off), at(5., 0.));
    }
    sim.world.chair(riders[3], 2, time.wrapping_add(6000), at(5., 0.)); // the next chair
    sim.tick();
    let mut chairs = sim.read(me).chairs;
    chairs.sort_by_key(|c| c.id);
    let seated = |i: usize, seat, departed| Seated { id: riders[i], lift: 2, seat, departed };
    let next = time.wrapping_add(6000);
    assert_eq!(chairs, [seated(0, 0, time), seated(1, 1, time), seated(2, 2, time), seated(3, 0, next)]);

    // Saying the same again each second changes nothing.
    for i in 0..20 {
        sim.world.chair(riders[1], 2, time.wrapping_add(500), at(5. + f64::from(i), 0.));
        sim.tick();
    }
    assert_eq!(sim.read(me), Frame::default());

    // Seat 0 becomes free, by leaving or by riding away, and the others stay where they are.
    sim.world.leave(riders[0], sim.now);
    sim.pose(riders[1], 5., 0.);
    sim.world.chair(riders[3], 2, time, at(5., 0.));
    sim.tick();
    let frame = sim.read(me);
    assert_eq!((frame.gone, frame.chairs), (vec![riders[0]], vec![seated(3, 0, time)]));
    assert_eq!(frame.moves.iter().map(|m| m.id).collect::<Vec<_>>(), [riders[1]]);
    sim.world.chair(riders[1], 2, time, at(5., 0.));
    sim.tick();
    assert_eq!(sim.read(me).chairs, [seated(1, 1, time)]);
}

#[test]
fn poses_from_before_a_lift_are_not_sent_after_it() {
    let mut sim = Sim::new();
    let (me, other) = (sim.place(0., 0.), sim.place(1., 0.));
    sim.sees(me);
    sim.pose(other, 2., 0.);
    sim.world.chair(other, 0, 0, at(2., 0.));
    sim.tick();
    let frame = sim.read(me);
    assert_eq!((frame.moves.len(), frame.chairs.len()), (0, 1));
    sim.pose(other, 90., 0.);
    sim.tick();
    assert_eq!(sim.read(me).moves.iter().map(|m| m.at).collect::<Vec<_>>(), [at(90., 0.)]);
}

#[test]
fn an_id_waits_60_s() {
    let mut sim = Sim::new();
    let _stays = sim.join();
    let id = sim.join();
    let left = sim.now.up;
    sim.world.leave(id, sim.now);
    sim.now.up = left + 59_999;
    assert_ne!(sim.join(), id);
    sim.now.up = left + 60_000;
    assert_eq!(sim.join(), id);
    assert_ne!(sim.join(), id);
}

#[test]
fn a_world_can_run_out_of_ids() {
    let mut world = World::new(Bounds { min: at(-1., -1.), max: at(1., 1.) });
    let now = Now { unix: START, up: 0 };
    let mut join = |up| {
        let outbox = Outbox { frames: mpsc::channel(1).0, close: oneshot::channel().0 };
        let id = world.join("".into(), 0, outbox, Now { up, ..now });
        id.inspect(|id| world.leave(*id, Now { up, ..now }))
    };
    let all: BTreeSet<_> = (0..65_536).map(|_| join(0).unwrap()).collect();
    assert_eq!(all.len(), 65_536);
    assert_eq!(join(59_999), None);
    assert!(join(60_000).is_some());
}

#[test]
fn dots_go_out_every_2_s_while_they_are_on() {
    let mut sim = Sim::new();
    let me = sim.place(10., -20.);
    sim.place(-3000.4, -5000.6);
    sim.join(); // not on the mountain yet
    sim.tick();
    assert_eq!(sim.read_all(me).1, None);
    let count = |sim: &mut Sim, ticks: usize| {
        let mut messages = 0;
        for _ in 0..ticks {
            sim.tick();
            if let Some(dots) = sim.read_all(me).1 {
                assert_eq!(dots, [(-3000, -5001)]);
                messages += 1;
            }
        }
        messages
    };
    sim.world.dots(me, true);
    assert_eq!(count(&mut sim, 60), 3);
    // Turning them off and on again does not bring them sooner.
    let toggle = |sim: &mut Sim| {
        sim.world.dots(me, false);
        sim.world.dots(me, true);
        count(sim, 1)
    };
    assert_eq!((0..20).map(|_| toggle(&mut sim)).sum::<i32>(), 1);
    sim.world.dots(me, false);
    assert_eq!(count(&mut sim, 60), 0);
}

#[test]
fn a_page_that_is_choosing_a_place_gets_dots_too() {
    let mut sim = Sim::new();
    let (me, _other) = (sim.join(), sim.place(1., 2.));
    sim.world.dots(me, true);
    sim.tick();
    assert_eq!(sim.read_all(me), (Frame::default(), Some(vec![(1, 2)])));
}

#[test]
fn the_edge_of_the_map_is_on_it() {
    let bounds = Bounds { min: Pos { x: -10, y: -10, z: -10 }, max: Pos { x: 10, y: 10, z: 10 } };
    for v in [-10, 0, 10] {
        assert!(bounds.contains(Pos { x: v, y: -v, z: v }));
    }
    for (x, y, z) in [(11, 0, 0), (0, 11, 0), (0, 0, 11), (-11, 0, 0), (0, -11, 0), (0, 0, -11)] {
        assert!(!bounds.contains(Pos { x, y, z }));
    }
}

#[test]
fn messages_about_a_rider_who_left_change_nothing() {
    let mut sim = Sim::new();
    let (me, other) = (sim.place(0., 0.), sim.place(1., 0.));
    sim.world.leave(other, sim.now);
    sim.world.leave(other, sim.now);
    sim.pose(other, 1., 0.);
    sim.world.chair(other, 1, 1, at(0., 0.));
    sim.world.dots(other, true);
    assert!(sim.sees(me).is_empty());
    assert_eq!(sim.world.riders(), 1);
}
