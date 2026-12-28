//! What can be changed from outside. Every setting is an environment variable with a default.

use crate::protocol::Pos;
use crate::world::{Bounds, METRE};
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr};
use std::path::PathBuf;
use std::str::FromStr;
use std::time::Duration;

/// A resort, by its name in the address.
#[derive(Clone, Debug)]
pub struct Place {
    pub name: &'static str,
    pub bounds: Bounds,
}

#[derive(Clone, Debug)]
pub struct Settings {
    pub listen: SocketAddr,
    /// The files with the certificate and its key. Without them the server speaks no TLS, and needs a proxy that does.
    pub tls: Option<(PathBuf, PathBuf)>,
    /// The port of `/health` and `/metrics`. It is always on 127.0.0.1.
    pub watch_port: u16,
    pub origins: Vec<String>,
    pub resorts: [Place; 2],
    pub riders: usize,
    pub per_address: usize,
    /// Addresses that may have any number of connections, for the load test.
    pub unlimited: Vec<IpAddr>,
    /// Who may say in `X-Forwarded-For` where a page comes from.
    pub proxies: Vec<IpAddr>,
    /// Messages a second from one page, and how many at once.
    pub messages: u64,
    pub burst: u64,
    pub busy_mbit: u64,
    pub calm_mbit: u64,
    pub threads: usize,
    pub hello_within: Duration,
    pub quiet_after: Duration,
}

/// The value of a variable, or its default.
fn value<T: FromStr>(get: &impl Fn(&str) -> Option<String>, name: &str, default: T) -> Result<T, String> {
    match get(name) {
        None => Ok(default),
        Some(text) => text.trim().parse().map_err(|_| format!("{name} cannot be \"{text}\"")),
    }
}

/// A list with commas between.
fn list<T: FromStr>(get: &impl Fn(&str) -> Option<String>, name: &str, default: Vec<T>) -> Result<Vec<T>, String> {
    let Some(text) = get(name) else { return Ok(default) };
    let items = text.split(',').map(str::trim).filter(|item| !item.is_empty());
    items.map(|item| item.parse().map_err(|_| format!("{name} cannot have \"{item}\""))).collect()
}

/// The edges of a map in metres: the lowest and highest x, then y, then z.
fn bounds(get: &impl Fn(&str) -> Option<String>, name: &str, default: [i32; 6]) -> Result<Bounds, String> {
    let edges = match get(name) {
        None => default,
        Some(text) => {
            let edges: Result<Vec<i32>, _> = text.split_whitespace().map(str::parse).collect();
            edges.ok().and_then(|e| <[i32; 6]>::try_from(e).ok()).ok_or(format!("{name} must be six whole numbers"))?
        }
    };
    let [x0, x1, y0, y1, z0, z1] = edges;
    // An i24 of 1/256 m ends just before 32,768 m.
    if x0 >= x1 || y0 >= y1 || z0 >= z1 || edges.iter().any(|e| !(-32_768..32_768).contains(e)) {
        return Err(format!("{name} must be the lowest and the highest x, y and z, all within 32,767 m"));
    }
    let at = |x, y, z| Pos { x: x * METRE, y: y * METRE, z: z * METRE };
    Ok(Bounds { min: at(x0, y0, z0), max: at(x1, y1, z1) })
}

impl Settings {
    /// Read the settings, given a way to look up a variable.
    pub fn read(get: impl Fn(&str) -> Option<String>) -> Result<Self, String> {
        let get = &get;
        let cores = std::thread::available_parallelism().map_or(1, usize::from);
        let settings = Settings {
            listen: value(get, "LIVE_LISTEN", SocketAddr::from(([127, 0, 0, 1], 9410)))?,
            tls: match (get("LIVE_CERT"), get("LIVE_KEY")) {
                (Some(certificate), Some(key)) => Some((certificate.into(), key.into())),
                (None, None) => None,
                _ => return Err("LIVE_CERT and LIVE_KEY only work together".into()),
            },
            watch_port: value(get, "LIVE_WATCH_PORT", 9411)?,
            origins: list(get, "LIVE_ORIGINS", vec!["https://japow.run".into(), "http://localhost:4173".into()])?,
            resorts: [
                Place {
                    name: "rusutsu",
                    bounds: bounds(get, "LIVE_BOUNDS_RUSUTSU", [-3640, 1300, -500, 3000, -5260, 1000])?,
                },
                Place {
                    name: "hirafu",
                    bounds: bounds(get, "LIVE_BOUNDS_HIRAFU", [-2240, 2060, -500, 3000, -1550, 1270])?,
                },
            ],
            riders: value(get, "LIVE_RIDERS", 5000)?,
            per_address: value(get, "LIVE_PER_ADDRESS", 20)?,
            unlimited: list(get, "LIVE_UNLIMITED", vec![])?,
            proxies: list(get, "LIVE_PROXIES", vec![Ipv4Addr::LOCALHOST.into(), Ipv6Addr::LOCALHOST.into()])?,
            messages: value(get, "LIVE_MESSAGES", 20)?,
            burst: value(get, "LIVE_BURST", 40)?,
            busy_mbit: value(get, "LIVE_BUSY_MBIT", 700)?,
            calm_mbit: value(get, "LIVE_CALM_MBIT", 600)?,
            threads: value(get, "LIVE_THREADS", cores.min(8))?,
            hello_within: Duration::from_secs(5),
            quiet_after: Duration::from_secs(15),
        };
        // An ID is a u16, and 60 s of leavers need some too.
        if !(1..=30_000).contains(&settings.riders) {
            return Err("LIVE_RIDERS must be from 1 to 30,000".into());
        }
        if settings.calm_mbit > settings.busy_mbit {
            return Err("LIVE_CALM_MBIT cannot be above LIVE_BUSY_MBIT".into());
        }
        if settings.threads == 0 || settings.messages == 0 || settings.burst == 0 {
            return Err("LIVE_THREADS, LIVE_MESSAGES and LIVE_BURST must be at least 1".into());
        }
        Ok(settings)
    }
}
