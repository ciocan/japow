//! Plays many riders at once, and measures what each of them gets. `cargo run --release --bin load -- --help`

use fastwebsockets::WebSocketError;
use japow_live::client::{self, Dial};
use japow_live::limits::bits;
use japow_live::protocol::{Frame, FromPage, Pos, Pose, ToPage, low, whole_time};
use rand::rngs::SmallRng;
use rand::{RngExt, SeedableRng};
use std::collections::{BTreeMap, HashMap};
use std::f64::consts::TAU;
use std::net::SocketAddr;
use std::path::PathBuf;
use std::process::ExitCode;
use std::str::FromStr;
use std::sync::atomic::{AtomicU8, AtomicU64, AtomicUsize, Ordering::Relaxed};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tokio::time::{MissedTickBehavior, interval_at, sleep};

const HELP: &str = "\
Plays many riders at once, and measures what each of them gets.

  --url URL        where to connect            ws://127.0.0.1:9410/ws/rusutsu
  --riders N       how many riders             1000
  --secs N         how long to measure         60
  --chairs SHARE   how many are on chairs      0
  --crowd SHARE    how many are in one circle  0
  --stall N        how many stop reading       0
  --stall-secs N   for how long they stop      20
  --stay SECS      leave and join again after about this long
  --rate N         connections a second        200
  --watch ADDRESS  the server's second port, to report on it too
  --origin URL     what page they say they are https://japow.run
  --ca FILE        a certificate to trust, for a server with its own
  --threads N      8";

/// The map of Rusutsu, a little inside its edges, in metres.
const WEST: f64 = -3600.;
const EAST: f64 = 1260.;
const NORTH: f64 = -5220.;
const SOUTH: f64 = 960.;
const CROWD: (f64, f64, f64) = (-1200., -2100., 150.);
const FASTEST: f64 = 25.;
/// Not numbers: the check for rude words reads 455 as three letters.
const NAMES: [&str; 5] = ["Yuki", "雪の子", "Łukasz", "Snowboarder", ""];
const LIFTS: u8 = 18;
/// How long a lift takes, in ms.
const RIDE: u64 = 240_000;
/// How long to wait between the last connection and the first measurement.
const SETTLE: Duration = Duration::from_secs(4);

struct Options {
    url: String,
    riders: usize,
    secs: u64,
    chairs: f64,
    crowd: f64,
    stall: usize,
    stall_secs: u64,
    stay: Option<f64>,
    rate: f64,
    watch: Option<SocketAddr>,
    origin: String,
    ca: Option<PathBuf>,
    threads: usize,
}

fn options() -> Result<Options, String> {
    let mut o = Options {
        url: "ws://127.0.0.1:9410/ws/rusutsu".into(),
        riders: 1000,
        secs: 60,
        chairs: 0.,
        crowd: 0.,
        stall: 0,
        stall_secs: 20,
        stay: None,
        rate: 200.,
        watch: None,
        origin: "https://japow.run".into(),
        ca: None,
        threads: 8,
    };
    let mut args = std::env::args().skip(1);
    while let Some(name) = args.next() {
        if name == "--help" {
            return Err(HELP.into());
        }
        let value = args.next().ok_or(format!("{name} needs a value\n\n{HELP}"))?;
        fn read<T: FromStr>(name: &str, value: &str) -> Result<T, String> {
            value.parse().map_err(|_| format!("{name} cannot be {value}"))
        }
        match name.as_str() {
            "--url" => o.url = value,
            "--origin" => o.origin = value,
            "--ca" => o.ca = Some(value.into()),
            "--riders" => o.riders = read(&name, &value)?,
            "--secs" => o.secs = read(&name, &value)?,
            "--chairs" => o.chairs = read(&name, &value)?,
            "--crowd" => o.crowd = read(&name, &value)?,
            "--stall" => o.stall = read(&name, &value)?,
            "--stall-secs" => o.stall_secs = read(&name, &value)?,
            "--stay" => o.stay = Some(read(&name, &value)?),
            "--rate" => o.rate = read(&name, &value)?,
            "--watch" => o.watch = Some(read(&name, &value)?),
            "--threads" => o.threads = read(&name, &value)?,
            _ => return Err(format!("There is no {name}\n\n{HELP}")),
        }
    }
    Ok(o)
}

/// Times in tenths of a ms, up to 10 s.
struct Times(Vec<AtomicU64>);

impl Times {
    fn new() -> Self {
        Times((0..100_000).map(|_| AtomicU64::new(0)).collect())
    }
    fn add(&self, ms: f64) {
        self.0[((ms * 10.) as usize).min(self.0.len() - 1)].fetch_add(1, Relaxed);
    }
    fn count(&self) -> u64 {
        self.0.iter().map(|n| n.load(Relaxed)).sum()
    }
    fn at(&self, share: f64) -> f64 {
        let wanted = (self.count() as f64 * share).ceil() as u64;
        let mut seen = 0;
        let i = self.0.iter().position(|n| {
            seen += n.load(Relaxed);
            seen >= wanted.max(1)
        });
        i.map_or(f64::NAN, |i| i as f64 / 10.)
    }
    /// The share of times below a limit.
    fn below(&self, ms: f64) -> f64 {
        let end = (ms * 10.) as usize;
        self.0[..end].iter().map(|n| n.load(Relaxed)).sum::<u64>() as f64 / self.count().max(1) as f64
    }
}

/// The server's clock, as the best Ping so far shows it.
struct Clock {
    began: Instant,
    unix_us: f64,
    /// The shortest way there and back, and how far the server is ahead, in µs.
    best: Mutex<(f64, f64)>,
}

impl Clock {
    fn new() -> Self {
        let unix = SystemTime::now().duration_since(UNIX_EPOCH).expect("it is after 1970").as_micros() as f64;
        Clock { began: Instant::now(), unix_us: unix, best: Mutex::new((f64::INFINITY, 0.)) }
    }
    fn local(&self) -> f64 {
        self.unix_us + self.began.elapsed().as_secs_f64() * 1e6
    }
    /// The server's time in ms.
    fn server(&self) -> f64 {
        (self.local() + self.best.lock().unwrap().1) / 1000.
    }
    /// A number for a Ping. It is the time it was sent, so there is nothing to remember.
    fn ping(&self) -> u32 {
        low(self.local() as u64)
    }
    fn pong(&self, number: u32, server_ms: u64) {
        let now = self.local();
        let took = f64::from(low(now as u64).wrapping_sub(number));
        let mut best = self.best.lock().unwrap();
        if took < best.0 {
            // The server cuts its time down to whole ms, so add half of one.
            *best = (took, (server_ms as f64 + 0.5) * 1000. - (now - took / 2.));
        }
    }
}

const JOINING: u8 = 0;
const MEASURING: u8 = 1;
const DONE: u8 = 2;

struct Shared {
    options: Options,
    dial: Dial,
    clock: Clock,
    phase: AtomicU8,
    /// Between two Frames, for pages that draw anybody, that draw a rider who is not on a chair, and that draw ten.
    gaps: Times,
    gaps_one: Times,
    gaps_ten: Times,
    /// How much longer a gap was than the time between the ticks of its two Frames.
    late: Times,
    /// From a pose being made to its arrival, and from the tick to the arrival.
    poses: Times,
    frames: Times,
    /// How far in the past a page has to draw a rider so that the next pose is there in time, for riders who come at
    /// the full rate and for the others.
    delay_near: Times,
    delay_far: Times,
    /// How many pages drew how many riders, looked at once a second.
    seen: Vec<AtomicU64>,
    joins: AtomicU64,
    failed: AtomicU64,
    /// Messages that break the protocol.
    wrong: AtomicU64,
    /// Connections that the server ended, by whether they had stopped reading and the code.
    closed: Mutex<BTreeMap<(bool, u16), usize>>,
    /// The kbit/s that each page got.
    rates: Mutex<Vec<f64>>,
}

impl Shared {
    fn measuring(&self) -> bool {
        self.phase.load(Relaxed) == MEASURING
    }
}

/// Where a rider is and where they go.
enum Ride {
    Moving { x: f64, z: f64, heading: f64, speed: f64, inside: Option<(f64, f64, f64)> },
    Chair { lift: u8, departed: u64 },
}

/// The two ends of a lift, the same for every rider.
fn lift(number: u8) -> [(f64, f64); 2] {
    let rng = &mut SmallRng::seed_from_u64(number.into());
    let from = (rng.random_range(WEST + 900. ..EAST - 900.), rng.random_range(NORTH + 900. ..SOUTH - 900.));
    let heading = rng.random_range(0. ..TAU);
    [from, (from.0 + heading.cos() * 850., from.1 + heading.sin() * 850.)]
}

/// How often a chair leaves, in ms.
fn every(lift: u8) -> u64 {
    [6000, 7000, 12_000][usize::from(lift % 3)]
}

/// When the last chair left. The lifts' day is a whole number of chairs on every lift.
fn last_chair(lift: u8, now: u64) -> u64 {
    now - now % 84_000 % every(lift)
}

impl Ride {
    fn new(number: usize, o: &Options, rng: &mut SmallRng, now: u64) -> Self {
        let crowd = (o.crowd * o.riders as f64).round() as usize;
        let chairs = (o.chairs * o.riders as f64).round() as usize;
        let (heading, speed) = (rng.random_range(0. ..TAU), rng.random_range(5. ..FASTEST));
        if number < crowd {
            let (x, z, radius) = CROWD;
            let (far, turn) = (radius * rng.random::<f64>().sqrt(), rng.random_range(0. ..TAU));
            let (x, z) = (x + far * turn.cos(), z + far * turn.sin());
            Ride::Moving { x, z, heading, speed, inside: Some(CROWD) }
        } else if number < crowd + chairs {
            let lift = rng.random_range(0..LIFTS);
            let ago = rng.random_range(0..RIDE / 2 / every(lift)) * every(lift);
            Ride::Chair { lift, departed: last_chair(lift, now) - ago }
        } else {
            let (x, z) = (rng.random_range(WEST..EAST), rng.random_range(NORTH..SOUTH));
            Ride::Moving { x, z, heading, speed, inside: None }
        }
    }

    fn at(&self, now: u64) -> Pos {
        let (x, z) = match self {
            Ride::Moving { x, z, .. } => (*x, *z),
            Ride::Chair { lift: number, departed } => {
                let [from, to] = lift(*number);
                let way = now.saturating_sub(*departed) as f64 / RIDE as f64;
                (from.0 + (to.0 - from.0) * way, from.1 + (to.1 - from.1) * way)
            }
        };
        Pos { x: (x * 256.) as i32, y: 500 * 256, z: (z * 256.) as i32 }
    }

    /// Ride for 100 ms. At the edge they turn back, and at the top of a lift they take the next chair.
    fn go(&mut self, rng: &mut SmallRng, now: u64) {
        let (x, z, heading, speed, inside) = match self {
            Ride::Moving { x, z, heading, speed, inside } => (x, z, heading, speed, inside),
            Ride::Chair { lift, departed } => {
                if now > *departed + RIDE {
                    *departed = last_chair(*lift, now);
                }
                return;
            }
        };
        *heading += rng.random_range(-0.15..0.15);
        let (nx, nz) = (*x + heading.cos() * *speed / 10., *z + heading.sin() * *speed / 10.);
        let fits = match inside {
            Some((cx, cz, radius)) => (nx - *cx).hypot(nz - *cz) < *radius,
            None => (WEST..EAST).contains(&nx) && (NORTH..SOUTH).contains(&nz),
        };
        if fits { (*x, *z) = (nx, nz) } else { *heading += TAU / 2. + rng.random_range(-0.5..0.5) }
    }
}

/// What one page has been told, and what it got.
#[derive(Default)]
struct Page {
    /// Who it draws, and the time of their latest pose. Riders on a chair have none.
    known: HashMap<u16, Option<u64>>,
    /// The last Frame: when it came, its own time, and how many riders not on chairs the page drew then.
    last: Option<(f64, u32, usize)>,
    bytes: u64,
    messages: u64,
}

impl Page {
    fn receive(&mut self, bytes: &[u8], shared: &Shared, measured: bool) {
        let now = shared.clock.server();
        if measured {
            self.bytes += bytes.len() as u64;
            self.messages += 1;
        }
        match ToPage::decode(bytes) {
            Ok(ToPage::Frame(frame)) => self.frame(&frame, now, shared, measured),
            Ok(ToPage::Pong { number, unix, .. }) => shared.clock.pong(number, unix),
            Ok(_) => {}
            Err(_) => _ = shared.wrong.fetch_add(1, Relaxed),
        }
    }

    fn frame(&mut self, frame: &Frame, now: f64, shared: &Shared, measured: bool) {
        // Every rule about who may be in a Frame is checked for every Frame.
        let mut wrong = 0;
        for id in &frame.gone {
            wrong += u64::from(self.known.remove(id).is_none());
        }
        for new in &frame.new {
            wrong += u64::from(self.known.insert(new.id, None).is_some());
        }
        let tick = whole_time(frame.time, now as u64) as f64;
        let mut same = None;
        for moved in &frame.moves {
            let Some(latest) = self.known.get_mut(&moved.id) else {
                wrong += 1;
                continue;
            };
            let time = (tick - f64::from(moved.age)) as u64;
            // Of two poses in one Frame, only the first was waited for.
            if let Some(last) = latest.replace(time)
                && measured
                && same != Some(moved.id)
            {
                let delays = if time.saturating_sub(last) < 150 { &shared.delay_near } else { &shared.delay_far };
                delays.add(now - last as f64);
            }
            same = Some(moved.id);
        }
        for seated in &frame.chairs {
            wrong += u64::from(self.known.get_mut(&seated.id).map(|latest| *latest = None).is_none());
        }
        shared.wrong.fetch_add(wrong, Relaxed);

        let moving = self.known.values().flatten().count();
        let last = self.last.replace((now, frame.time, moving));
        if !measured {
            return;
        }
        shared.frames.add(now - tick);
        for moved in &frame.moves {
            shared.poses.add(now - tick + f64::from(moved.age));
        }
        let Some((before, time, moved)) = last else { return };
        let gap = now - before;
        // Who has nobody near gets no Frames, so there is no gap to speak of.
        if self.known.is_empty() {
            return;
        }
        shared.gaps.add(gap);
        if moved.min(moving) >= 1 {
            shared.gaps_one.add(gap);
        }
        if moved.min(moving) >= 10 {
            shared.gaps_ten.add(gap);
        }
        shared.late.add(gap - f64::from(frame.time.wrapping_sub(time)));
    }
}

/// How a visit ended.
enum End {
    /// By itself, because it was over.
    Over,
    Closed(u16),
}

/// Connect, and ride until the test is over or for as long as `stay` says.
async fn visit(number: usize, shared: &Shared, rng: &mut SmallRng) -> Result<End, client::Error> {
    let o = &shared.options;
    let stalls = number < o.stall;
    let mut dial = shared.dial.clone();
    if stalls {
        // Without this, Linux would take in minutes of Frames for a page that does not read.
        dial.receive_buffer = Some(32 * 1024);
    }
    let (mut reader, mut writer) = client::connect(&o.url, &dial).await?;
    let hello = FromPage::Hello { colour: rng.random_range(0..16), name: NAMES[number % NAMES.len()].into() };
    writer.send(hello.encode()).await?;
    match reader.next().await {
        Ok(_) => shared.joins.fetch_add(1, Relaxed),
        Err(code) => return Ok(End::Closed(code)),
    };
    let mut page = Page::default();
    let seen = AtomicUsize::new(0);
    let leaves = o.stay.map(|stay| Instant::now() + Duration::from_secs_f64(stay * rng.random_range(0.5..1.5)));

    let receive = async {
        let mut has_stalled = false;
        loop {
            match reader.next().await {
                Ok(bytes) => page.receive(&bytes, shared, shared.measuring() && !stalls),
                Err(code) => return code,
            }
            seen.store(page.known.len(), Relaxed);
            if stalls && !has_stalled && shared.measuring() {
                has_stalled = true;
                sleep(Duration::from_secs(o.stall_secs)).await;
            }
        }
    };
    let send = async {
        // Everybody starts at another moment, as real pages do.
        let first = tokio::time::Instant::now() + Duration::from_micros(rng.random_range(0..100_000));
        let mut tick = interval_at(first, Duration::from_millis(100));
        tick.set_missed_tick_behavior(MissedTickBehavior::Delay);
        let mut ride: Option<Ride> = None;
        let mut poses = Vec::new();
        for ticks in 1_u32.. {
            tick.tick().await;
            if ticks <= 5 || ticks.is_multiple_of(200) {
                writer.send(FromPage::Ping(shared.clock.ping()).encode()).await?;
            }
            // The first Pong sets the clock.
            if ticks <= 2 {
                continue;
            }
            if shared.phase.load(Relaxed) == DONE || leaves.is_some_and(|at| at < Instant::now()) {
                break;
            }
            let now = shared.clock.server() as u64;
            let ride = ride.get_or_insert_with(|| Ride::new(number, o, rng, now));
            ride.go(rng, now);
            let at = ride.at(now);
            if let Ride::Chair { lift, departed } = *ride {
                if ticks % 10 == 3 {
                    writer.send(FromPage::Chair { lift, departed: low(departed), at }.encode()).await?;
                }
            } else {
                poses.push(Pose { time: low(now), flags: 0, at, body: rng.random() });
                if poses.len() == 2 {
                    writer.send(FromPage::Move(std::mem::take(&mut poses)).encode()).await?;
                }
            }
            if ticks % 10 == 0 && !stalls && shared.measuring() {
                shared.seen[seen.load(Relaxed).min(99)].fetch_add(1, Relaxed);
            }
        }
        // Half of them say goodbye, and the other half are just gone.
        if rng.random() {
            writer.close(1001).await?;
        }
        Ok::<(), WebSocketError>(())
    };
    let end = tokio::select! {
        code = receive => End::Closed(code),
        Ok(()) = send => End::Over,
    };
    if o.stay.is_none() && !stalls {
        let rate = bits(page.bytes, page.messages, o.secs as f64) / 1000.;
        shared.rates.lock().unwrap().push(rate);
    }
    Ok(end)
}

/// One of the many. With `stay` they come back until the test is over.
async fn rider(number: usize, shared: Arc<Shared>) {
    let mut rng = SmallRng::seed_from_u64(number as u64);
    loop {
        match visit(number, &shared, &mut rng).await {
            Ok(End::Over) => {}
            Ok(End::Closed(code)) => {
                *shared.closed.lock().unwrap().entry((number < shared.options.stall, code)).or_insert(0) += 1;
            }
            Err(_) => _ = shared.failed.fetch_add(1, Relaxed),
        }
        if shared.options.stay.is_none() || shared.phase.load(Relaxed) == DONE {
            return;
        }
    }
}

/// The server's own numbers, by name with labels.
type Numbers = HashMap<String, f64>;

async fn numbers(watch: Option<SocketAddr>) -> Option<Numbers> {
    let (_, text) = client::get(watch?, "/metrics").await.ok()?;
    let line = |line: &str| line.rsplit_once(' ').and_then(|(name, value)| Some((name.into(), value.parse().ok()?)));
    Some(text.lines().filter(|l| !l.starts_with('#')).filter_map(line).collect())
}

/// What a share of the ticks took at most, as the end of its bucket in ms.
fn tick_time(before: &Numbers, after: &Numbers, resort: &str, share: f64) -> f64 {
    let start = format!("japow_tick_seconds_bucket{{resort=\"{resort}\",le=\"");
    let end_of = |name: &str| name.strip_prefix(&start)?.trim_end_matches("\"}").replace("+Inf", "inf").parse().ok();
    let mut ends: Vec<(f64, f64)> = after
        .iter()
        .filter_map(|(name, count)| Some((end_of(name)?, count - before.get(name).unwrap_or(&0.))))
        .collect();
    ends.sort_by(|a, b| a.0.total_cmp(&b.0));
    let all = ends.last().map_or(0., |(_, count)| *count);
    ends.iter().find(|(_, count)| *count >= all * share).map_or(f64::NAN, |(end, _)| end * 1000.)
}

fn report_server(before: &Numbers, after: &Numbers, memory: &[f64], secs: f64, url: &str) {
    let more = |name: &str| after.get(name).unwrap_or(&f64::NAN) - before.get(name).unwrap_or(&0.);
    let out = |what: &str| more(&format!("japow_{what}_total{{direction=\"out\"}}"));
    let resort = url.rsplit('/').next().unwrap_or_default();
    let tick = |share| tick_time(before, after, resort, share);
    println!("The server");
    println!("  processor          {:.2} cores", more("process_cpu_seconds_total") / secs);
    println!(
        "  out                {:.0} Mbit/s with headers",
        bits(out("bytes") as u64, out("messages") as u64, secs) / 1e6
    );
    println!("  ticks              half within {} ms, 99% within {} ms", tick(0.5), tick(0.99));
    println!("  Frames skipped     {}", more("japow_frames_skipped_total"));
    let mut closed: Vec<_> = after.keys().filter(|n| n.starts_with("japow_closed") && more(n) > 0.).collect();
    closed.sort();
    let closed = closed.iter().map(|n| format!("{} with {}", more(n), n.split('"').nth(1).unwrap_or_default()));
    println!("  closed             {}", closed.collect::<Vec<_>>().join(", "));
    let memory: Vec<String> = memory.iter().map(|bytes| format!("{:.0}", bytes / 1e6)).collect();
    println!("  memory             {} MB, every 10 s", memory.join(" "));
}

fn report(shared: &Shared) {
    let middle_and_worst = |times: &Times, unit: &str| {
        format!("{:>7.1} {unit}   {:>7.1} {unit}   {:>10} times", times.at(0.5), times.at(0.99), times.count())
    };
    println!("The pages                  median        99%");
    let mut rates = shared.rates.lock().unwrap().clone();
    rates.sort_by(f64::total_cmp);
    if let Some(last) = rates.last() {
        let at = |share: f64| rates[((rates.len() - 1) as f64 * share).round() as usize];
        println!("  received           {:>7.1} kbit/s {:>6.1} kbit/s, at most {last:.1}", at(0.5), at(0.99));
    }
    println!("  between Frames     {}", middle_and_worst(&shared.gaps, "ms"));
    println!("  pose to arrival    {}", middle_and_worst(&shared.poses, "ms"));
    println!("  tick to arrival    {}", middle_and_worst(&shared.frames, "ms"));
    println!("  delay, full rate   {}", middle_and_worst(&shared.delay_near, "ms"));
    println!("  delay, the others  {}", middle_and_worst(&shared.delay_far, "ms"));
    println!("  gaps beyond ticks  {}", middle_and_worst(&shared.late, "ms"));
    for (who, gaps) in
        [("anybody near", &shared.gaps), ("1 rider near", &shared.gaps_one), ("10 riders near", &shared.gaps_ten)]
    {
        let (under_150, under_200) = (gaps.below(150.) * 100., gaps.below(200.) * 100.);
        println!(
            "  gaps, {who:<14} {under_150:.2}% under 150 ms, {under_200:.2}% under 200, 99% under {}",
            gaps.at(0.99)
        );
    }
    let seen: Vec<u64> = shared.seen.iter().map(|n| n.load(Relaxed)).collect();
    let all: u64 = seen.iter().sum();
    let at = |share: f64| {
        let mut sum = 0;
        seen.iter().position(|n| {
            sum += n;
            sum as f64 >= all as f64 * share
        })
    };
    let (half, most) = (at(0.5).unwrap_or(0), seen.iter().rposition(|n| *n > 0).unwrap_or(0));
    println!("  riders drawn       {half:>7}      {:>7}      at most {most}", at(0.99).unwrap_or(0));
    println!("  joined             {}, and {} could not", shared.joins.load(Relaxed), shared.failed.load(Relaxed));
    println!("  broken messages    {}", shared.wrong.load(Relaxed));
    let closed = shared.closed.lock().unwrap();
    let text = |(stalled, code): &(bool, u16), count: &usize| {
        format!("{count} with {code}{}", if *stalled { " after they stopped reading" } else { "" })
    };
    let closed: Vec<String> = closed.iter().map(|(key, count)| text(key, count)).collect();
    println!("  connections lost   {}", if closed.is_empty() { "0".into() } else { closed.join(", ") });
    let (took, ahead) = *shared.clock.best.lock().unwrap();
    println!("  clock              the server is {:.1} ms ahead, by a Ping of {:.1} ms", ahead / 1000., took / 1000.);
}

async fn run(options: Options) -> Result<(), client::Error> {
    let tls = options.url.starts_with("wss").then(|| client::tls(options.ca.as_deref())).transpose()?;
    let shared = Arc::new(Shared {
        dial: Dial { origin: options.origin.clone(), tls, ..Dial::default() },
        clock: Clock::new(),
        phase: AtomicU8::new(JOINING),
        gaps: Times::new(),
        gaps_one: Times::new(),
        gaps_ten: Times::new(),
        late: Times::new(),
        poses: Times::new(),
        frames: Times::new(),
        delay_near: Times::new(),
        delay_far: Times::new(),
        seen: (0..100).map(|_| AtomicU64::new(0)).collect(),
        joins: AtomicU64::new(0),
        failed: AtomicU64::new(0),
        wrong: AtomicU64::new(0),
        closed: Mutex::default(),
        rates: Mutex::default(),
        options,
    });
    let o = &shared.options;
    let began = tokio::time::Instant::now();
    let mut riders = Vec::new();
    for number in 0..o.riders {
        tokio::time::sleep_until(began + Duration::from_secs_f64(number as f64 / o.rate)).await;
        riders.push(tokio::spawn(rider(number, shared.clone())));
    }
    sleep(SETTLE).await;
    println!("{} of {} joined in {:.0} s", shared.joins.load(Relaxed), o.riders, began.elapsed().as_secs_f64());

    let (before, start) = (numbers(o.watch).await, Instant::now());
    shared.phase.store(MEASURING, Relaxed);
    let mut memory = Vec::new();
    for second in 0..o.secs {
        if second % 10 == 0
            && let Some(numbers) = numbers(o.watch).await
        {
            memory.push(numbers["process_resident_memory_bytes"]);
        }
        sleep(Duration::from_secs(second + 1).saturating_sub(start.elapsed())).await;
    }
    let (after, secs) = (numbers(o.watch).await, start.elapsed().as_secs_f64());
    shared.phase.store(DONE, Relaxed);
    for rider in riders {
        let _ = tokio::time::timeout(Duration::from_secs(5), rider).await;
    }
    report(&shared);
    if let (Some(before), Some(after)) = (before, after) {
        report_server(&before, &after, &memory, secs, &o.url);
    }
    Ok(())
}

fn main() -> ExitCode {
    let options = match options() {
        Ok(options) => options,
        Err(text) => {
            eprintln!("{text}");
            return ExitCode::FAILURE;
        }
    };
    let runtime = tokio::runtime::Builder::new_multi_thread().worker_threads(options.threads).enable_all().build();
    match runtime.map_err(client::Error::from).and_then(|runtime| runtime.block_on(run(options))) {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("{error}");
            ExitCode::FAILURE
        }
    }
}
