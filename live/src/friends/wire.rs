//! The extra messages on /ws/fox. The invitation stays out of URLs on the server.
//! A private run still uses the resort's Hello, Move, Welcome, Ping, Pong and Frame.
use crate::nickname::nickname;
use crate::protocol::{Broken, Close, FromPage, Pose};
use std::sync::Arc;

pub const LINES: u8 = 32;
pub const SEATS: usize = 6;
pub type Key = [u8; 16];
pub type Build = [u8; 6];
pub const NEW: Key = [0; 16];

/// A key only the page knows lets it claim its place after losing the connection.
pub struct Join {
    pub group: Key,
    pub ticket: Key,
    pub build: Build,
    pub line: u8,
    pub colour: u8,
    pub name: Arc<str>,
}

impl Join {
    pub fn read(bytes: &[u8]) -> Result<Self, Close> {
        let Some((&head, hello)) = bytes.split_first_chunk::<40>() else { return Err(Close::Broken) };
        if head[0] != 0x10 || head[1] >= LINES {
            return Err(Close::Broken);
        }
        let FromPage::Hello { colour, name } = FromPage::decode(hello).map_err(|why| match why {
            Broken::Version => Close::Version,
            Broken::Message => Close::Broken,
        })?
        else {
            return Err(Close::Broken);
        };
        let name = if name.is_empty() { name } else { nickname(&name).map_err(|_| Close::Name)? };
        let build = head[2..8].try_into().unwrap();
        let group = head[8..24].try_into().unwrap();
        let ticket = head[24..40].try_into().unwrap();
        if ticket == NEW {
            return Err(Close::Broken);
        }
        Ok(Self { group, ticket, build, line: head[1], colour, name: name.into() })
    }

    pub fn encode(&self) -> Vec<u8> {
        let mut bytes = vec![0x10, self.line];
        bytes.extend(self.build);
        bytes.extend(self.group);
        bytes.extend(self.ticket);
        bytes.extend(FromPage::Hello { colour: self.colour, name: self.name.to_string() }.encode());
        bytes
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Action {
    Ready(bool),
    Pick(u8),
    Start,
    Progress { metres: u16, score: u32 },
    Finish(u32),
    Out,
    Vote(u8),
    Move(Vec<Pose>),
}

/// The number changes whenever the host picks a line, even on a retry.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Turn {
    pub number: u32,
    pub action: Action,
}

impl Turn {
    pub fn read(bytes: &[u8]) -> Result<Self, Close> {
        let Some((&[tag, a, b, c, d], body)) = bytes.split_first_chunk::<5>() else { return Err(Close::Broken) };
        let action = match (tag, body) {
            (0x11, [r]) if *r <= 1 => Action::Ready(*r == 1),
            (0x12, [l]) if *l < LINES => Action::Pick(*l),
            (0x13, []) => Action::Start,
            (0x14, [a, b, c, d, e, f]) => {
                Action::Progress { metres: u16::from_le_bytes([*a, *b]), score: u32::from_le_bytes([*c, *d, *e, *f]) }
            }
            (0x15, [a, b, c, d]) => Action::Finish(u32::from_le_bytes([*a, *b, *c, *d])),
            (0x16, []) => Action::Out,
            (0x17, [vote]) if matches!(vote, 1 | 2) => Action::Vote(*vote),
            (0x18, _) => match FromPage::decode(body) {
                Ok(FromPage::Move(poses)) => Action::Move(poses),
                _ => return Err(Close::Broken),
            },
            _ => return Err(Close::Broken),
        };
        Ok(Self { number: u32::from_le_bytes([a, b, c, d]), action })
    }

    pub fn encode(&self) -> Vec<u8> {
        let mut b = vec![0];
        b.extend(self.number.to_le_bytes());
        b[0] = match &self.action {
            Action::Ready(yes) => {
                b.push(u8::from(*yes));
                0x11
            }
            Action::Pick(line) => {
                b.push(*line);
                0x12
            }
            Action::Start => 0x13,
            Action::Progress { metres, score } => {
                b.extend(metres.to_le_bytes());
                b.extend(score.to_le_bytes());
                0x14
            }
            Action::Finish(score) => {
                b.extend(score.to_le_bytes());
                0x15
            }
            Action::Out => 0x16,
            Action::Vote(vote) => {
                b.push(*vote);
                0x17
            }
            Action::Move(poses) => {
                b.extend(FromPage::Move(poses.clone()).encode());
                0x18
            }
        };
        b
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
#[repr(u8)]
pub enum Phase {
    Waiting,
    Riding,
    Results,
}
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
#[repr(u8)]
pub enum Status {
    Waiting,
    Ready,
    Riding,
    Finished,
    Out,
    Next,
}

pub struct Rider {
    pub id: u8,
    pub colour: u8,
    pub name: Arc<str>,
    pub connected: bool,
    pub status: Status,
    pub order: u8,
    pub vote: u8,
    pub metres: u16,
    pub score: u32,
}

pub struct Group {
    pub key: Key,
    pub number: u32,
    pub line: u8,
    pub draw: u32,
    pub host: u8,
    pub phase: Phase,
    pub start: u64,
    pub until: u64,
}

impl Group {
    /// Always a complete picture. A page can miss an update and still read the next one.
    pub fn encode<'a>(&self, riders: impl ExactSizeIterator<Item = &'a Rider>) -> Vec<u8> {
        let mut out = Vec::with_capacity(48 + riders.len() * 32);
        out.push(0x90);
        out.extend(self.key);
        out.extend(self.number.to_le_bytes());
        out.extend(self.draw.to_le_bytes());
        out.extend([self.line, self.host, self.phase as u8]);
        out.extend(self.start.to_le_bytes());
        out.extend(self.until.to_le_bytes());
        out.push(riders.len() as u8);
        for r in riders {
            out.extend([r.id, r.colour, u8::from(r.connected), r.status as u8, r.order, r.vote]);
            out.extend(r.metres.to_le_bytes());
            out.extend(r.score.to_le_bytes());
            out.push(r.name.len() as u8);
            out.extend(r.name.as_bytes());
        }
        out
    }
}
