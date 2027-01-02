//! The messages of version 1, as bytes and as values. Nothing here reads a socket or a clock.
//!
//! Everything is little-endian. `PROTOCOL.md` has the tables that this follows.

use std::sync::Arc;

pub const VERSION: u8 = 1;
/// The part of a pose that only pages read.
pub const BODY: usize = 80;
/// The most bytes a name can take, and the most poses in one Move.
pub const NAME_BYTES: usize = 64;
pub const MOVE_POSES: usize = 4;
pub const COLOURS: u8 = 16;

/// The rider was just put somewhere else. Pages must not glide there from the last place.
pub const JUMPED: u8 = 1;
const FLAGS: u8 = 0b111;
/// How far a pose's time may be from the server's clock, in ms.
const TRUSTED: i32 = 2000;

/// Why a message cannot be read.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Broken {
    /// A Hello of another version.
    Version,
    Message,
}

/// Why the server closes a connection. The numbers are what the page gets.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Close {
    /// A page asked to leave its group.
    Normal = 1000,
    /// The server is restarting.
    Restart = 1012,
    /// No message for 15 s, or no Hello within 5 s.
    Quiet = 4000,
    Version = 4001,
    Name = 4002,
    /// The server is full, or one address has too many connections.
    Full = 4003,
    /// A broken message, or too many.
    Broken = 4004,
    /// The page reads too slowly.
    Slow = 4005,
    /// The invitation no longer leads to a group.
    Expired = 4006,
    /// All six places are taken, including those held for a phone to return.
    Six = 4007,
    /// A page is already using this ticket.
    Already = 4008,
}

/// A place in units of 1/256 m. x grows to the east, z to the south and y up.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Pos {
    pub x: i32,
    pub y: i32,
    pub z: i32,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Pose {
    pub time: u32,
    pub flags: u8,
    pub at: Pos,
    pub body: [u8; BODY],
}

/// What a page sends.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum FromPage {
    Hello { colour: u8, name: String },
    Move(Vec<Pose>),
    Chair { lift: u8, departed: u32, at: Pos },
    Ping(u32),
    Dots(bool),
}

/// What a page is sent.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum ToPage {
    Welcome { version: u8, id: u16, unix: u64, riders: u16 },
    Frame(Frame),
    Dots(Vec<(i16, i16)>),
    Pong { number: u32, unix: u64, riders: u16 },
}

/// What changed around one rider.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Frame {
    pub time: u32,
    pub gone: Vec<u16>,
    pub new: Vec<Newcomer>,
    pub moves: Vec<Moved>,
    pub chairs: Vec<Seated>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Newcomer {
    pub id: u16,
    pub colour: u8,
    pub name: Arc<str>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Moved {
    pub id: u16,
    /// The Frame's time minus the pose's, in ms.
    pub age: i16,
    pub flags: u8,
    pub at: Pos,
    pub body: [u8; BODY],
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Seated {
    pub id: u16,
    pub lift: u8,
    pub seat: u8,
    pub departed: u32,
}

/// The low 32 bits of the server's clock, as a `time` field holds them.
pub fn low(unix: u64) -> u32 {
    unix as u32
}

/// How long after `earlier` `later` is, in ms. It is negative when they are the other way round.
pub fn since(later: u32, earlier: u32) -> i32 {
    later.wrapping_sub(earlier) as i32
}

/// The Unix time that a `time` field stands for, given a clock within 24 days of it.
pub fn whole_time(time: u32, now: u64) -> u64 {
    now.wrapping_add_signed(since(time, low(now)).into())
}

/// How old a pose is in a Frame, held to what fits.
pub fn age(frame: u32, pose: u32) -> i16 {
    since(frame, pose).clamp(i16::MIN.into(), i16::MAX.into()) as i16
}

/// The pose's time, or the time it arrived when its clock is too far off.
pub fn settle(time: u32, now: u64) -> u32 {
    // Not abs(), which has no answer for the lowest number.
    if (-TRUSTED..=TRUSTED).contains(&since(time, low(now))) { time } else { low(now) }
}

/// A coordinate in whole metres, for the dots on the map.
pub fn whole_metres(v: i32) -> i16 {
    ((v + 128) >> 8).clamp(i16::MIN.into(), i16::MAX.into()) as i16
}

struct Reader<'a>(&'a [u8]);

impl Reader<'_> {
    fn bytes<const N: usize>(&mut self) -> Result<[u8; N], Broken> {
        let (head, rest) = self.0.split_first_chunk::<N>().ok_or(Broken::Message)?;
        self.0 = rest;
        Ok(*head)
    }
    fn u8(&mut self) -> Result<u8, Broken> {
        self.bytes().map(u8::from_le_bytes)
    }
    /// A `u8` that must be below `end`.
    fn below(&mut self, end: u8) -> Result<u8, Broken> {
        self.u8().and_then(|v| if v < end { Ok(v) } else { Err(Broken::Message) })
    }
    fn u16(&mut self) -> Result<u16, Broken> {
        self.bytes().map(u16::from_le_bytes)
    }
    fn i16(&mut self) -> Result<i16, Broken> {
        self.bytes().map(i16::from_le_bytes)
    }
    fn u32(&mut self) -> Result<u32, Broken> {
        self.bytes().map(u32::from_le_bytes)
    }
    fn u64(&mut self) -> Result<u64, Broken> {
        self.bytes().map(u64::from_le_bytes)
    }
    fn i24(&mut self) -> Result<i32, Broken> {
        // Put it in the top bytes, so that the shift back brings the sign along.
        self.bytes().map(|[a, b, c]| i32::from_le_bytes([0, a, b, c]) >> 8)
    }
    fn pos(&mut self) -> Result<Pos, Broken> {
        Ok(Pos { x: self.i24()?, y: self.i24()?, z: self.i24()? })
    }
    fn name(&mut self) -> Result<&str, Broken> {
        let length = self.u8()? as usize;
        if length > NAME_BYTES {
            return Err(Broken::Message);
        }
        let (name, rest) = self.0.split_at_checked(length).ok_or(Broken::Message)?;
        self.0 = rest;
        str::from_utf8(name).map_err(|_| Broken::Message)
    }
    fn list<T>(&mut self, count: usize, item: impl Fn(&mut Self) -> Result<T, Broken>) -> Result<Vec<T>, Broken> {
        (0..count).map(|_| item(self)).collect()
    }
    /// Nothing may be left over.
    fn end<T>(self, message: T) -> Result<T, Broken> {
        if self.0.is_empty() { Ok(message) } else { Err(Broken::Message) }
    }
}

fn put_pos(out: &mut Vec<u8>, at: Pos) {
    for v in [at.x, at.y, at.z] {
        debug_assert!((-(1 << 23)..1 << 23).contains(&v), "{v} does not fit an i24");
        out.extend_from_slice(&v.to_le_bytes()[..3]);
    }
}

/// The count of a list that has at most 255 items, then the items.
fn put_list<T>(out: &mut Vec<u8>, items: &[T], put: impl Fn(&mut Vec<u8>, &T)) {
    let count = u8::try_from(items.len()).expect("no list in a message passes 255");
    out.push(count);
    for item in items {
        put(out, item);
    }
}

fn put_name(out: &mut Vec<u8>, name: &str) {
    put_list(out, name.as_bytes(), |out, byte| out.push(*byte));
}

impl FromPage {
    pub fn decode(bytes: &[u8]) -> Result<Self, Broken> {
        let mut r = Reader(bytes);
        let message = match r.u8()? {
            0x01 => {
                if r.u8()? != VERSION {
                    return Err(Broken::Version);
                }
                FromPage::Hello { colour: r.below(COLOURS)?, name: r.name()?.to_owned() }
            }
            0x02 => {
                let count = r.u8()? as usize;
                if !(1..=MOVE_POSES).contains(&count) {
                    return Err(Broken::Message);
                }
                FromPage::Move(r.list(count, |r| {
                    Ok(Pose { time: r.u32()?, flags: r.below(FLAGS + 1)?, at: r.pos()?, body: r.bytes()? })
                })?)
            }
            0x03 => FromPage::Chair { lift: r.u8()?, departed: r.u32()?, at: r.pos()? },
            0x04 => FromPage::Ping(r.u32()?),
            0x05 => FromPage::Dots(r.below(2)? == 1),
            _ => return Err(Broken::Message),
        };
        r.end(message)
    }

    pub fn encode(&self) -> Vec<u8> {
        let mut out = Vec::new();
        match self {
            FromPage::Hello { colour, name } => {
                out.extend([0x01, VERSION, *colour]);
                put_name(&mut out, name);
            }
            FromPage::Move(poses) => {
                out.push(0x02);
                put_list(&mut out, poses, |out, pose| {
                    out.extend(pose.time.to_le_bytes());
                    out.push(pose.flags);
                    put_pos(out, pose.at);
                    out.extend(pose.body);
                });
            }
            FromPage::Chair { lift, departed, at } => {
                out.extend([0x03, *lift]);
                out.extend(departed.to_le_bytes());
                put_pos(&mut out, *at);
            }
            FromPage::Ping(number) => {
                out.push(0x04);
                out.extend(number.to_le_bytes());
            }
            FromPage::Dots(on) => out.extend([0x05, u8::from(*on)]),
        }
        out
    }
}

impl ToPage {
    pub fn decode(bytes: &[u8]) -> Result<Self, Broken> {
        let mut r = Reader(bytes);
        let message = match r.u8()? {
            0x81 => ToPage::Welcome { version: r.u8()?, id: r.u16()?, unix: r.u64()?, riders: r.u16()? },
            0x82 => {
                let time = r.u32()?;
                let count = r.u8()? as usize;
                let gone = r.list(count, Reader::u16)?;
                let count = r.u8()? as usize;
                let new = r.list(count, |r| {
                    Ok(Newcomer { id: r.u16()?, colour: r.below(COLOURS)?, name: r.name()?.into() })
                })?;
                let count = r.u8()? as usize;
                let moves = r.list(count, |r| {
                    Ok(Moved {
                        id: r.u16()?,
                        age: r.i16()?,
                        flags: r.below(FLAGS + 1)?,
                        at: r.pos()?,
                        body: r.bytes()?,
                    })
                })?;
                let count = r.u8()? as usize;
                let chairs =
                    r.list(count, |r| Ok(Seated { id: r.u16()?, lift: r.u8()?, seat: r.u8()?, departed: r.u32()? }))?;
                ToPage::Frame(Frame { time, gone, new, moves, chairs })
            }
            0x83 => {
                let count = r.u16()? as usize;
                ToPage::Dots(r.list(count, |r| Ok((r.i16()?, r.i16()?)))?)
            }
            0x84 => ToPage::Pong { number: r.u32()?, unix: r.u64()?, riders: r.u16()? },
            _ => return Err(Broken::Message),
        };
        r.end(message)
    }

    pub fn encode(&self) -> Vec<u8> {
        match self {
            ToPage::Welcome { version, id, unix, riders } => {
                let mut out = vec![0x81, *version];
                out.extend(id.to_le_bytes());
                out.extend(unix.to_le_bytes());
                out.extend(riders.to_le_bytes());
                out
            }
            ToPage::Frame(frame) => frame.encode(),
            ToPage::Dots(dots) => {
                let mut out = Vec::with_capacity(3 + dots.len() * 4);
                out.push(0x83);
                out.extend(u16::try_from(dots.len()).expect("IDs are u16, so riders fit too").to_le_bytes());
                for (x, z) in dots {
                    out.extend(x.to_le_bytes());
                    out.extend(z.to_le_bytes());
                }
                out
            }
            ToPage::Pong { number, unix, riders } => {
                let mut out = vec![0x84];
                out.extend(number.to_le_bytes());
                out.extend(unix.to_le_bytes());
                out.extend(riders.to_le_bytes());
                out
            }
        }
    }
}

impl Frame {
    pub fn is_empty(&self) -> bool {
        self.gone.is_empty() && self.new.is_empty() && self.moves.is_empty() && self.chairs.is_empty()
    }

    /// Make it a Frame of another time with nothing in it, and keep its memory.
    pub fn clear(&mut self, time: u32) {
        self.time = time;
        self.gone.clear();
        self.new.clear();
        self.moves.clear();
        self.chairs.clear();
    }

    pub fn encode(&self) -> Vec<u8> {
        let names: usize = self.new.iter().map(|n| 4 + n.name.len()).sum();
        let size = 9 + self.gone.len() * 2 + names + self.moves.len() * (14 + BODY) + self.chairs.len() * 8;
        let mut out = Vec::with_capacity(size);
        out.push(0x82);
        out.extend(self.time.to_le_bytes());
        put_list(&mut out, &self.gone, |out, id| out.extend(id.to_le_bytes()));
        put_list(&mut out, &self.new, |out, new| {
            out.extend(new.id.to_le_bytes());
            out.push(new.colour);
            put_name(out, &new.name);
        });
        put_list(&mut out, &self.moves, |out, moved| {
            out.extend(moved.id.to_le_bytes());
            out.extend(moved.age.to_le_bytes());
            out.push(moved.flags);
            put_pos(out, moved.at);
            out.extend(moved.body);
        });
        put_list(&mut out, &self.chairs, |out, seated| {
            out.extend(seated.id.to_le_bytes());
            out.extend([seated.lift, seated.seat]);
            out.extend(seated.departed.to_le_bytes());
        });
        debug_assert_eq!(out.len(), size);
        out
    }
}
