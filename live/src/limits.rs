//! How much one page and one address may ask for, and when the line counts as busy.

use std::collections::HashMap;
use std::net::{IpAddr, Ipv6Addr};
use std::sync::{Arc, Mutex, PoisonError};

/// A number of messages a second, with room for a burst. Times are in ms.
pub struct Tokens {
    /// In thousandths of a message, so that a ms at any whole rate is a whole number.
    left: u64,
    rate: u64,
    burst: u64,
    last: u64,
}

impl Tokens {
    pub fn new(rate: u64, burst: u64, now: u64) -> Self {
        Tokens { left: burst * 1000, rate, burst: burst * 1000, last: now }
    }

    /// Take one, if there is one.
    pub fn take(&mut self, now: u64) -> bool {
        self.left = (self.left + now.saturating_sub(self.last) * self.rate).min(self.burst);
        self.last = now;
        let enough = self.left >= 1000;
        if enough {
            self.left -= 1000;
        }
        enough
    }
}

/// How many connections each address has. They are only ever kept here, and only while they are connected.
pub struct Addresses {
    most: usize,
    unlimited: Vec<IpAddr>,
    open: Mutex<HashMap<IpAddr, usize>>,
}

/// One connection of an address. Dropping it takes it off the count.
pub struct Entry {
    addresses: Arc<Addresses>,
    key: IpAddr,
}

/// One person has a whole /64 of IPv6, so all of it counts as one address.
fn key(address: IpAddr) -> IpAddr {
    match address.to_canonical() {
        IpAddr::V6(v6) => {
            let [a, b, c, d, ..] = v6.segments();
            Ipv6Addr::new(a, b, c, d, 0, 0, 0, 0).into()
        }
        v4 => v4,
    }
}

impl Addresses {
    pub fn new(most: usize, unlimited: Vec<IpAddr>) -> Self {
        Addresses { most, unlimited: unlimited.into_iter().map(key).collect(), open: Mutex::default() }
    }

    pub fn enter(self: Arc<Self>, address: IpAddr) -> Option<Entry> {
        let key = key(address);
        let mut open = self.open.lock().unwrap_or_else(PoisonError::into_inner);
        let count = open.entry(key).or_insert(0);
        if *count >= self.most && !self.unlimited.contains(&key) {
            return None;
        }
        *count += 1;
        drop(open);
        Some(Entry { addresses: self, key })
    }

    /// How many addresses are connected.
    pub fn len(&self) -> usize {
        self.open.lock().unwrap_or_else(PoisonError::into_inner).len()
    }

    pub fn is_empty(&self) -> bool {
        self.len() == 0
    }
}

impl Drop for Entry {
    fn drop(&mut self) {
        let mut open = self.addresses.open.lock().unwrap_or_else(PoisonError::into_inner);
        if let Some(count) = open.get_mut(&self.key) {
            *count -= 1;
            if *count == 0 {
                open.remove(&self.key);
            }
        }
    }
}

/// What TCP, IP, TLS and the rest add to each message, in bytes.
pub const HEADERS: u64 = 116;

/// Whether the line out is so full that pages get fewer poses.
pub struct Line {
    busy_above: u64,
    calm_below: u64,
    busy: bool,
}

/// The bits a second of some messages, with their headers.
pub fn bits(bytes: u64, messages: u64, secs: f64) -> f64 {
    ((bytes + messages * HEADERS) * 8) as f64 / secs
}

impl Line {
    /// Both limits are in Mbit/s.
    pub fn new(busy_above: u64, calm_below: u64) -> Self {
        Line { busy_above, calm_below, busy: false }
    }

    /// Look at what was sent in about a second.
    pub fn second(&mut self, bytes: u64, messages: u64, secs: f64) -> bool {
        let limit = if self.busy { self.calm_below } else { self.busy_above };
        let sent = bits(bytes, messages, secs);
        let limit = limit as f64 * 1e6;
        self.busy = if self.busy { sent >= limit } else { sent > limit };
        self.busy
    }
}
