//! One resort's thread. It takes what the connections send, and runs the world's tick every 100 ms.

use crate::protocol::{Pos, Pose};
use crate::server::unix;
use crate::settings::Place;
use crate::stats::{Stats, Ticks};
use crate::world::{Now, Outbox, World};
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, AtomicUsize, Ordering::Relaxed};
use std::time::{Duration, Instant};
use tokio::sync::{mpsc, oneshot};

const TICK: Duration = Duration::from_millis(100);
/// How many messages can wait for a tick. 5,000 riders send about 2,600 in one.
const WAITING: usize = 16_384;

/// What a connection tells the world.
pub enum Event {
    /// The answer is an ID, or nothing if there is none left.
    Join {
        name: Arc<str>,
        colour: u8,
        outbox: Outbox,
        reply: oneshot::Sender<Option<u16>>,
    },
    Move(u16, Vec<Pose>),
    Chair {
        id: u16,
        lift: u8,
        departed: u32,
        at: Pos,
    },
    Dots(u16, bool),
    Leave(u16),
}

pub struct Resort {
    pub place: Place,
    pub events: mpsc::Sender<Event>,
    pub riders: Arc<AtomicUsize>,
    pub ticks: Arc<Ticks>,
    /// When the last tick ended, in ms after `began`.
    last: Arc<AtomicU64>,
    began: Instant,
}

impl Resort {
    /// Start a resort's thread. It ends when nobody can send it events any more.
    pub fn open(
        place: Place,
        stats: Arc<Stats>,
        pool: Arc<rayon::ThreadPool>,
        began: Instant,
    ) -> std::io::Result<Self> {
        let (events, inbox) = mpsc::channel(WAITING);
        let resort = Resort {
            place,
            events,
            riders: Arc::default(),
            ticks: Arc::default(),
            last: Arc::new(AtomicU64::new(began.elapsed().as_millis() as u64)),
            began,
        };
        let (name, bounds) = (resort.place.name, resort.place.bounds);
        let (riders, ticks, last) = (resort.riders.clone(), resort.ticks.clone(), resort.last.clone());
        std::thread::Builder::new().name(name.into()).spawn(move || {
            let run = || run(World::new(bounds), inbox, &stats, &pool, began, &riders, &ticks, &last);
            if catch_unwind(AssertUnwindSafe(run)).is_err() {
                // The panic has been printed. Without this thread nobody sees anybody, so let systemd start again.
                eprintln!("The world of {name} broke. Stopping.");
                std::process::exit(1);
            }
        })?;
        Ok(resort)
    }

    /// Whether the thread still ticks.
    pub fn is_well(&self) -> bool {
        let up = self.began.elapsed().as_millis() as u64;
        up.saturating_sub(self.last.load(Relaxed)) < 2000
    }
}

#[expect(clippy::too_many_arguments)]
fn run(
    mut world: World,
    mut inbox: mpsc::Receiver<Event>,
    stats: &Stats,
    pool: &rayon::ThreadPool,
    began: Instant,
    riders: &AtomicUsize,
    ticks: &Ticks,
    last: &AtomicU64,
) {
    let mut next = Instant::now();
    loop {
        // After a long tick, go on from now instead of catching up.
        next = (next + TICK).max(Instant::now());
        std::thread::sleep(next.saturating_duration_since(Instant::now()));
        let start = Instant::now();
        let now = Now { unix: unix(), up: began.elapsed().as_millis() as u64 };
        // What arrives from here on waits for the next tick.
        for _ in 0..inbox.len() {
            let Ok(event) = inbox.try_recv() else { break };
            apply(&mut world, event, now);
        }
        if inbox.is_closed() && inbox.is_empty() {
            return;
        }
        riders.store(world.riders(), Relaxed);
        let report = pool.install(|| world.tick(now, stats.busy.load(Relaxed)));
        stats.skipped.fetch_add(report.skipped as u64, Relaxed);
        ticks.count(start.elapsed());
        last.store(began.elapsed().as_millis() as u64, Relaxed);
    }
}

fn apply(world: &mut World, event: Event, now: Now) {
    match event {
        Event::Join { name, colour, outbox, reply } => {
            let id = world.join(name, colour, outbox, now);
            if let Err(Some(id)) = reply.send(id) {
                world.leave(id, now);
            }
        }
        Event::Move(id, poses) => world.moved(id, poses),
        Event::Chair { id, lift, departed, at } => world.chair(id, lift, departed, at),
        Event::Dots(id, on) => world.dots(id, on),
        Event::Leave(id) => world.leave(id, now),
    }
}
