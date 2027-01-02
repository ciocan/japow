//! A private fox run has at most six riders. Its members never enter either public resort.
//! Only the sockets carry names, scores and invitation keys. Nothing goes to disk.
#[cfg(test)]
mod tests;
pub mod wire;

use self::wire::{Action, Build, Group, Join, Key, LINES, NEW, Phase, Rider, SEATS, Status, Turn};
use crate::protocol::{Close, Frame, Moved, Newcomer, Pose, ToPage, VERSION, age, low, settle};
use crate::world::{Bounds, Outbox};
use std::collections::HashMap;

/// Leave room for a phone to return from the share sheet or a change of network.
const REJOIN: u64 = 30_000;
const COUNT: u64 = 4_000;
/// Between one board and the next. At most three seconds between the first and the last.
const GAP: u64 = 600;
const RIDE: u64 = 8 * 60_000;
const FINISH: u64 = 60_000;
const VOTE: u64 = 15_000;
const TOO_SLOW: u64 = 5000;
/// Order of the catalogue in src/engine/fox-index.ts.
const RUSUTSU: u8 = 17;

#[derive(Default)]
pub struct Groups {
    rooms: HashMap<Key, Room>,
    serial: u64,
}

#[derive(Clone, Copy)]
pub struct Seat {
    group: Key,
    /// An old socket can hang up after the phone has already come back.
    serial: u64,
}

struct Room {
    group: Group,
    build: Build,
    people: Vec<Person>,
    dirty: bool,
    last: u64,
}

struct Person {
    ticket: Key,
    serial: u64,
    blocked: Option<u64>,
    rider: Rider,
    link: Option<Outbox>,
    /// Until when to keep the seat for this page.
    expires: u64,
    /// Who was sent to this page on the previous tick, one bit per jacket slot.
    known: u8,
    poses: Vec<Pose>,
    needs_list: bool,
    /// On the next run let the last score go first.
    previous: u32,
}

impl Person {
    fn away(&mut self, now: u64) {
        self.link = None;
        self.blocked = None;
        self.rider.connected = false;
        self.expires = now + REJOIN;
        self.known = 0;
        self.poses.clear();
        if self.rider.status == Status::Ready {
            self.rider.status = Status::Waiting
        }
    }
}

impl Groups {
    pub fn join(&mut self, join: Join, link: Outbox, now: u64, limit: usize) -> Result<Seat, Close> {
        if join.group != NEW {
            let room = self.rooms.get_mut(&join.group).ok_or(Close::Expired)?;
            room.tidy(now);
            if room.people.is_empty() {
                self.rooms.remove(&join.group);
                return Err(Close::Expired);
            }
        }
        let key = if join.group == NEW {
            if self.rooms.len() >= limit {
                return Err(Close::Full);
            }
            let mut k = rand::random();
            while k == NEW || self.rooms.contains_key(&k) {
                k = rand::random()
            }
            self.rooms.insert(
                k,
                Room {
                    group: Group {
                        key: k,
                        number: 1,
                        line: join.line,
                        draw: rand::random(),
                        host: 1,
                        phase: Phase::Waiting,
                        start: 0,
                        until: 0,
                    },
                    build: join.build,
                    people: Vec::new(),
                    dirty: true,
                    last: 0,
                },
            );
            k
        } else {
            join.group
        };
        let room = self.rooms.get_mut(&key).ok_or(Close::Expired)?;
        if room.build != join.build {
            return Err(Close::Version);
        }
        let riders = room.online() as u16 + 1;
        let ticket = join.ticket;
        self.serial = self.serial.wrapping_add(1);
        let serial = self.serial;
        let p = if let Some(i) = room.people.iter().position(|p| p.ticket == ticket) {
            let p = &mut room.people[i];
            if p.rider.connected {
                return Err(Close::Already);
            }
            p
        } else {
            let id = (1..=SEATS as u8).find(|i| room.people.iter().all(|p| p.rider.id != *i)).ok_or(Close::Six)?;
            // Friends can turn up with the same jacket. Keep the change local to this group.
            let mut colour = join.colour;
            while room.people.iter().any(|p| p.rider.colour == colour) {
                colour = (colour + 1) % crate::protocol::COLOURS
            }
            let status = if room.group.phase == Phase::Waiting { Status::Waiting } else { Status::Next };
            room.people.push(Person {
                ticket,
                serial,
                blocked: None,
                link: None,
                expires: 0,
                known: 0,
                poses: Vec::new(),
                needs_list: true,
                previous: 0,
                rider: Rider {
                    id,
                    colour,
                    name: join.name,
                    connected: true,
                    status,
                    order: 0,
                    vote: 0,
                    metres: 0,
                    score: 0,
                },
            });
            room.people.last_mut().unwrap()
        };
        p.serial = serial;
        p.known = 0;
        p.needs_list = true;
        p.rider.connected = true;
        p.expires = 0;
        let welcome = ToPage::Welcome { version: VERSION, id: u16::from(p.rider.id), unix: now, riders };
        let _ = link.frames.try_send(welcome.encode());
        p.link = Some(link);
        room.host();
        room.dirty = true;
        Ok(Seat { group: key, serial })
    }

    /// The page closing the socket can be an ordinary phone going to sleep.
    pub fn leave(&mut self, seat: Seat, now: u64, quit: bool) {
        let Some(room) = self.rooms.get_mut(&seat.group) else { return };
        if let Some(p) = room.people.iter_mut().find(|p| p.serial == seat.serial && p.rider.connected) {
            p.away(now);
            room.dirty = true;
            if quit {
                p.expires = now
            }
        }
        room.tidy(now);
        if room.people.is_empty() {
            self.rooms.remove(&seat.group);
        }
    }

    pub fn play(&mut self, seat: Seat, turn: Turn, now: u64, west: Bounds, east: Bounds) {
        let Some(room) = self.rooms.get_mut(&seat.group) else { return };
        if turn.number != room.group.number {
            return;
        }
        let Some(i) = room.people.iter().position(|p| p.serial == seat.serial && p.rider.connected) else { return };
        let g = &mut room.group;
        let p = &mut room.people[i];
        let r = &mut p.rider;
        let riding = g.phase == Phase::Riding && r.status == Status::Riding;
        let moving = riding && now >= g.start + u64::from(r.order) * GAP && now < g.until;
        match turn.action {
            Action::Ready(yes) if g.phase == Phase::Waiting => {
                r.status = if yes { Status::Ready } else { Status::Waiting };
            }
            Action::Pick(line) if g.phase == Phase::Waiting && r.id == g.host && line < LINES => {
                room.pick(line, rand::random());
            }
            Action::Start if g.phase == Phase::Waiting && r.id == g.host => room.start(now),
            Action::Move(poses) if moving => {
                let bounds = if g.line < RUSUTSU { west } else { east };
                if poses.iter().any(|q| !bounds.contains(q.at)) {
                    return;
                }
                for mut pose in poses {
                    pose.time = settle(pose.time, now);
                    if p.poses.len() == 4 {
                        p.poses.remove(0);
                    }
                    p.poses.push(pose)
                }
                return;
            }
            Action::Progress { metres, score } if moving => {
                r.metres = metres.min(6000);
                r.score = score.min(9_999_999);
                return;
            }
            Action::Finish(score) if moving => {
                r.score = score.min(9_999_999);
                r.status = Status::Finished;
                g.until = g.until.min(now + FINISH);
            }
            Action::Out if riding => r.status = Status::Out,
            Action::Vote(v) if g.phase == Phase::Results && matches!(v, 1 | 2) && (g.until == 0 || now < g.until) => {
                r.vote = v;
                if g.until == 0 {
                    g.until = now + VOTE
                }
            }
            _ => return,
        }
        room.dirty = true;
    }

    pub fn tick(&mut self, now: u64) {
        self.rooms.retain(|_, room| {
            room.tidy(now);
            if room.people.is_empty() {
                return false;
            }
            room.advance(now);
            room.send(now);
            true
        });
    }
}

impl Room {
    fn online(&self) -> usize {
        self.people.iter().filter(|p| p.rider.connected).count()
    }

    fn host(&mut self) {
        if self.people.iter().any(|p| p.rider.connected && p.rider.id == self.group.host) {
            return;
        }
        if let Some(first) = self.people.iter().find(|p| p.rider.connected) {
            self.group.host = first.rider.id;
        }
    }

    fn tidy(&mut self, now: u64) {
        for p in &mut self.people {
            if p.blocked.is_some_and(|since| now >= since + TOO_SLOW)
                && p.link.as_ref().is_some_and(|o| o.frames.capacity() == 0)
            {
                if let Some(out) = p.link.take() {
                    let _ = out.close.send(Close::Slow);
                }
                p.away(now);
                self.dirty = true;
            } else if p.link.as_ref().is_some_and(|o| o.frames.is_closed()) {
                p.away(now);
                self.dirty = true;
            }
        }
        let count = self.people.len();
        self.people.retain(|p| p.rider.connected || p.expires > now);
        self.dirty |= self.people.len() != count;
        self.host();
    }

    fn pick(&mut self, line: u8, draw: u32) {
        let g = &mut self.group;
        g.line = line;
        g.draw = draw;
        g.number = g.number.wrapping_add(1);
        g.start = 0;
        g.until = 0;
        g.phase = Phase::Waiting;
        for p in &mut self.people {
            let r = &mut p.rider;
            if r.status == Status::Finished {
                p.previous = r.score
            } else if r.status != Status::Waiting && r.status != Status::Ready {
                p.previous = 0
            }
            r.status = Status::Waiting;
            r.order = 0;
            r.vote = 0;
            r.score = 0;
            r.metres = 0;
            p.known = 0;
            p.poses.clear();
        }
        self.dirty = true
    }

    fn start(&mut self, now: u64) {
        if self.online() < 2 || self.people.iter().any(|p| p.rider.connected && p.rider.status != Status::Ready) {
            return;
        }
        self.group.start = now + COUNT;
        self.group.until = self.group.start + RIDE;
        self.group.phase = Phase::Riding;
        // Put the late arrivals ahead on their first run. After that, let the last score go first.
        let mut order = self.people.iter_mut().filter(|p| p.rider.connected).collect::<Vec<_>>();
        order.sort_by_key(|p| (p.previous, std::cmp::Reverse(p.rider.id)));
        for (i, p) in order.into_iter().enumerate() {
            p.rider.order = i as u8;
            p.rider.status = Status::Riding;
        }
        for p in &mut self.people {
            if !p.rider.connected {
                p.rider.status = Status::Next;
            }
        }
        self.dirty = true
    }

    fn advance(&mut self, now: u64) {
        let g = &mut self.group;
        if g.phase == Phase::Riding {
            if now < g.until && self.people.iter().any(|p| p.rider.status == Status::Riding) {
                return;
            }
            for p in &mut self.people {
                if p.rider.status == Status::Riding {
                    p.rider.status = Status::Out;
                }
            }
            g.phase = Phase::Results;
            g.until = 0;
            self.dirty = true;
        } else if g.phase == Phase::Results && g.until > 0 {
            let mut votes = [0; 3];
            for p in &self.people {
                if p.rider.connected {
                    votes[p.rider.vote as usize] += 1;
                }
            }
            if now < g.until && votes[0] != 0 {
                return;
            }
            let (line, draw) = if votes[1] > votes[2] {
                (g.line, g.draw)
            } else {
                let next = rand::random_range(1..LINES);
                ((g.line + next) % LINES, rand::random())
            };
            self.pick(line, draw);
        }
    }

    fn send(&mut self, now: u64) {
        // A whole scorecard twice a second while riding also repairs a missed update.
        let update = self.dirty || (self.group.phase == Phase::Riding && now >= self.last + 500);
        if update {
            self.last = now;
            self.dirty = false
        }
        if update || self.people.iter().any(|p| p.needs_list && p.rider.connected) {
            let list = self.group.encode(self.people.iter().map(|p| &p.rider));
            for p in &mut self.people {
                if p.rider.connected && (update || p.needs_list) {
                    p.needs_list = !p.send(list.clone(), now)
                }
            }
        }
        if self.group.phase != Phase::Riding {
            return;
        }
        let mut present = 0;
        let mut frame = Frame { time: low(now), ..Frame::default() };
        for p in &mut self.people {
            if !p.rider.connected || !matches!(p.rider.status, Status::Riding | Status::Finished) {
                continue;
            }
            present |= 1 << p.rider.id;
            let id = u16::from(p.rider.id);
            for pose in p.poses.drain(..) {
                frame.moves.push(Moved {
                    id,
                    age: age(frame.time, pose.time),
                    flags: pose.flags,
                    at: pose.at,
                    body: pose.body,
                });
            }
        }
        // Each person only sees the five others. The view on a phone does not depend on
        // the nearest thirty strangers, or lose a friend who is a little farther away.
        for i in 0..self.people.len() {
            let p = &self.people[i];
            if !p.rider.connected || !matches!(p.rider.status, Status::Riding | Status::Finished) {
                continue;
            }
            let id = p.rider.id;
            let show = present & !(1 << id);
            if show == p.known && frame.moves.is_empty() {
                continue;
            }
            let mut view = Frame { time: frame.time, ..Frame::default() };
            for j in 1..=SEATS as u8 {
                if p.known & !show & (1 << j) != 0 {
                    view.gone.push(u16::from(j))
                }
            }
            for other in &self.people {
                let r = &other.rider;
                if show & !p.known & (1 << r.id) != 0 {
                    view.new.push(Newcomer { id: r.id.into(), colour: r.colour, name: r.name.clone() });
                }
            }
            view.moves.extend(frame.moves.iter().filter(|m| m.id != u16::from(id)).cloned());
            if (!view.new.is_empty() || !view.gone.is_empty() || !view.moves.is_empty())
                && self.people[i].send(ToPage::Frame(view).encode(), now)
            {
                self.people[i].known = show
            }
        }
    }
}

impl Person {
    fn send(&mut self, bytes: Vec<u8>, now: u64) -> bool {
        if self.link.as_ref().is_some_and(|out| out.frames.try_send(bytes).is_ok()) {
            self.blocked = None;
            true
        } else {
            self.blocked.get_or_insert(now);
            false
        }
    }
}
