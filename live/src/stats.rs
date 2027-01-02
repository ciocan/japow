//! What the server counts about itself, for `/metrics`. There is nothing here about any one rider.

use std::fmt::Write;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering::Relaxed};
use std::time::Duration;

/// The codes a connection can end with. Pages can send any number, so the others are counted together.
const CODES: [u16; 14] = [1000, 1001, 1005, 1006, 1012, 4000, 4001, 4002, 4003, 4004, 4005, 4006, 4007, 4008];

/// The upper ends of the times that ticks are sorted into, in µs.
const TICKS: [u64; 11] = [500, 1000, 2000, 5000, 10_000, 20_000, 30_000, 50_000, 75_000, 100_000, 200_000];

#[derive(Default)]
pub struct Stats {
    pub messages_in: AtomicU64,
    pub bytes_in: AtomicU64,
    pub messages_out: AtomicU64,
    pub bytes_out: AtomicU64,
    pub skipped: AtomicU64,
    /// Bits a second going out, with headers, and whether that is too many.
    pub line: AtomicU64,
    pub busy: AtomicBool,
    closed: [AtomicU64; CODES.len() + 1],
}

/// How long the ticks of one resort took.
#[derive(Default)]
pub struct Ticks {
    sorted: [AtomicU64; TICKS.len() + 1],
    total: AtomicU64,
}

impl Ticks {
    pub fn count(&self, took: Duration) {
        let took = took.as_micros() as u64;
        self.sorted[TICKS.partition_point(|end| *end < took)].fetch_add(1, Relaxed);
        self.total.fetch_add(took, Relaxed);
    }
}

/// One resort, as `/metrics` shows it.
pub struct Resort<'a> {
    pub name: &'a str,
    pub riders: usize,
    pub ticks: &'a Ticks,
}

impl Stats {
    pub fn received(&self, bytes: usize) {
        self.messages_in.fetch_add(1, Relaxed);
        self.bytes_in.fetch_add(bytes as u64, Relaxed);
    }

    pub fn sent(&self, bytes: usize) {
        self.messages_out.fetch_add(1, Relaxed);
        self.bytes_out.fetch_add(bytes as u64, Relaxed);
    }

    pub fn closed(&self, code: u16) {
        let i = CODES.iter().position(|c| *c == code).unwrap_or(CODES.len());
        self.closed[i].fetch_add(1, Relaxed);
    }

    /// Everything, in the format that Prometheus reads.
    pub fn text(&self, resorts: &[Resort], connections: usize) -> String {
        let mut out = String::new();
        let mut kind = |name: &str, kind: &str, lines: &[(String, String)]| {
            let _ = writeln!(out, "# TYPE {name} {kind}");
            for (labels, value) in lines {
                let _ = writeln!(out, "{name}{labels} {value}");
            }
        };
        let one = |value: u64| [(String::new(), value.to_string())];
        let pair = |a: &AtomicU64, b: &AtomicU64| {
            [("in", a), ("out", b)].map(|(way, n)| (format!("{{direction=\"{way}\"}}"), n.load(Relaxed).to_string()))
        };
        let riders: Vec<_> =
            resorts.iter().map(|r| (format!("{{resort=\"{}\"}}", r.name), r.riders.to_string())).collect();
        kind("japow_riders", "gauge", &riders);
        kind("japow_connections", "gauge", &one(connections as u64));
        kind("japow_messages_total", "counter", &pair(&self.messages_in, &self.messages_out));
        kind("japow_bytes_total", "counter", &pair(&self.bytes_in, &self.bytes_out));
        kind("japow_line_bits_per_second", "gauge", &one(self.line.load(Relaxed)));
        kind("japow_busy", "gauge", &one(self.busy.load(Relaxed).into()));
        kind("japow_frames_skipped_total", "counter", &one(self.skipped.load(Relaxed)));
        let names = CODES.iter().map(u16::to_string).chain(["other".to_string()]);
        let closed: Vec<_> = names
            .zip(&self.closed)
            .map(|(code, n)| (format!("{{code=\"{code}\"}}"), n.load(Relaxed).to_string()))
            .collect();
        kind("japow_closed_total", "counter", &closed);

        let _ = writeln!(out, "# TYPE japow_tick_seconds histogram");
        for Resort { name, ticks, .. } in resorts {
            let mut count = 0;
            let ends = TICKS.iter().map(|end| (*end as f64 / 1e6).to_string()).chain(["+Inf".to_string()]);
            for (end, n) in ends.zip(&ticks.sorted) {
                count += n.load(Relaxed);
                let _ = writeln!(out, "japow_tick_seconds_bucket{{resort=\"{name}\",le=\"{end}\"}} {count}");
            }
            let total = ticks.total.load(Relaxed) as f64 / 1e6;
            let _ = writeln!(out, "japow_tick_seconds_sum{{resort=\"{name}\"}} {total}");
            let _ = writeln!(out, "japow_tick_seconds_count{{resort=\"{name}\"}} {count}");
        }
        if let Some((cpu, memory)) = process() {
            let _ = writeln!(out, "# TYPE process_cpu_seconds_total counter\nprocess_cpu_seconds_total {cpu}");
            let _ = writeln!(out, "# TYPE process_resident_memory_bytes gauge\nprocess_resident_memory_bytes {memory}");
        }
        out
    }
}

/// The processor time and the memory of this program, from Linux.
fn process() -> Option<(f64, u64)> {
    let stat = std::fs::read_to_string("/proc/self/stat").ok()?;
    // The name of the program is in brackets and may have spaces in it.
    let fields: Vec<&str> = stat.rsplit_once(')')?.1.split_whitespace().collect();
    // Linux always counts these in hundredths of a second.
    let ticks: u64 = fields.get(11)?.parse::<u64>().ok()? + fields.get(12)?.parse::<u64>().ok()?;
    let status = std::fs::read_to_string("/proc/self/status").ok()?;
    let memory = status.lines().find_map(|line| line.strip_prefix("VmRSS:"))?;
    let kb: u64 = memory.trim().trim_end_matches("kB").trim().parse().ok()?;
    Some((ticks as f64 / 100., kb * 1024))
}
