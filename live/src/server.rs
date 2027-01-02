//! The two ports: one for the pages, and one on this machine for `/health` and `/metrics`.

use crate::friends::Groups;
use crate::limits::{Addresses, Line, bits};
use crate::page;
use crate::resort::Resort;
use crate::settings::Settings;
use crate::stats::{self, Stats};
use crate::tls::Tls;
use fastwebsockets::{Role, after_handshake_split, upgrade};
use http_body_util::{Empty, Full};
use hyper::body::{Bytes, Incoming};
use hyper::header::{HeaderMap, ORIGIN, UPGRADE};
use hyper::server::conn::http1;
use hyper::service::service_fn;
use hyper::{Request, Response, StatusCode};
use hyper_util::rt::{TokioIo, TokioTimer};
use std::convert::Infallible;
use std::io;
use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::sync::atomic::{AtomicUsize, Ordering::Relaxed};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tokio::io::{AsyncRead, AsyncReadExt, AsyncWrite};
use tokio::net::{TcpListener, TcpSocket, TcpStream};
use tokio::sync::watch;
use tokio::task::JoinHandle;
use tokio::time::timeout;

/// What a socket holds back for a page that reads slowly, in bytes. More of it would only be older poses.
const SEND_BUFFER: u32 = 64 * 1024;
/// How long a visitor may take to ask for something.
const REQUEST_WITHIN: Duration = Duration::from_secs(5);
/// How long the connections get to end when the server stops. The program has 5 s in all.
const STOP_WITHIN: Duration = Duration::from_secs(4);

/// The server's clock: Unix time in ms. The lifts on every page run from it.
pub fn unix() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |time| time.as_millis() as u64)
}

/// What every connection needs.
pub struct Shared {
    pub settings: Settings,
    pub stats: Arc<Stats>,
    pub addresses: Arc<Addresses>,
    /// The same for those who have not finished their handshake yet.
    doors: Arc<Addresses>,
    tls: Option<Tls>,
    pub connections: AtomicUsize,
    pub resorts: Vec<Resort>,
    pub groups: Mutex<Groups>,
    pub stop: watch::Receiver<bool>,
}

pub struct Server {
    pub address: SocketAddr,
    pub watch: SocketAddr,
    shared: Arc<Shared>,
    stop: watch::Sender<bool>,
    accepting: JoinHandle<()>,
}

impl Server {
    pub async fn start(settings: Settings) -> io::Result<Self> {
        let tls = settings.tls.as_ref().map(Tls::open).transpose().map_err(io::Error::other)?;
        let (stop, stopped) = watch::channel(false);
        let stats = Arc::new(Stats::default());
        let pool = rayon::ThreadPoolBuilder::new().num_threads(settings.threads).build().map_err(io::Error::other)?;
        let (pool, began) = (Arc::new(pool), Instant::now());
        let open = |place: &crate::settings::Place| Resort::open(place.clone(), stats.clone(), pool.clone(), began);
        let resorts = settings.resorts.iter().map(open).collect::<io::Result<Vec<_>>>()?;

        let socket = if settings.listen.is_ipv4() { TcpSocket::new_v4()? } else { TcpSocket::new_v6()? };
        socket.set_reuseaddr(true)?;
        // Every connection gets this from the socket that listens.
        socket.set_send_buffer_size(SEND_BUFFER)?;
        socket.bind(settings.listen)?;
        let pages = socket.listen(4096)?;
        let watchers = TcpListener::bind((Ipv4Addr::LOCALHOST, settings.watch_port)).await?;
        let (address, watch) = (pages.local_addr()?, watchers.local_addr()?);

        let shared = Arc::new(Shared {
            addresses: Arc::new(Addresses::new(settings.per_address, settings.unlimited.clone())),
            // Everybody comes from a proxy's address, if there is one.
            doors: Arc::new(Addresses::new(
                settings.per_address,
                [&settings.unlimited[..], &settings.proxies].concat(),
            )),
            tls,
            settings,
            stats,
            connections: AtomicUsize::new(0),
            resorts,
            groups: Mutex::default(),
            stop: stopped,
        });
        let accepting = tokio::spawn(accept(pages, shared.clone()));
        tokio::spawn(answer_watchers(watchers, shared.clone()));
        tokio::spawn(watch_line(shared.clone()));
        tokio::spawn(watch_groups(shared.clone()));
        Ok(Server { address, watch, shared, stop, accepting })
    }

    /// Read the certificate again. Everybody stays connected.
    pub fn read_certificate(&self) -> Result<(), String> {
        self.shared.tls.as_ref().map_or(Ok(()), Tls::read_again)
    }

    /// Take nobody new, and close everybody else with 1012.
    pub async fn stop(self) {
        let _ = self.stop.send(true);
        let _ = self.accepting.await;
        let began = Instant::now();
        while self.shared.connections.load(Relaxed) > 0 && began.elapsed() < STOP_WITHIN {
            tokio::time::sleep(Duration::from_millis(20)).await;
        }
    }
}

async fn stopped(shared: &Shared) {
    let _ = shared.stop.clone().wait_for(|stop| *stop).await;
}

/// The next connection. Having no file left for one is an error that passes.
async fn next(listener: &TcpListener) -> (TcpStream, SocketAddr) {
    loop {
        match listener.accept().await {
            Ok(connection) => return connection,
            Err(error) => {
                eprintln!("Cannot take a connection: {error}");
                tokio::time::sleep(Duration::from_millis(200)).await;
            }
        }
    }
}

async fn accept(listener: TcpListener, shared: Arc<Shared>) {
    loop {
        let (stream, peer) = tokio::select! {
            connection = next(&listener) => connection,
            () = stopped(&shared) => return,
        };
        // Who has too many open that say nothing gets no answer either.
        let Some(door) = shared.doors.clone().enter(peer.ip()) else { continue };
        let shared = shared.clone();
        tokio::spawn(async move {
            let _door = door;
            if stream.set_nodelay(true).is_err() {
                return;
            }
            // An error here is about one visitor, and nothing about a visitor is logged.
            if let Some(tls) = &shared.tls {
                if let Ok(Ok(stream)) = timeout(REQUEST_WITHIN, tls.acceptor().accept(stream)).await {
                    greet(stream, peer.ip(), &shared).await;
                }
            } else {
                greet(stream, peer.ip(), &shared).await;
            }
        });
    }
}

/// Answer what a visitor asks for, until it is a WebSocket or they are gone.
async fn greet<S: AsyncRead + AsyncWrite + Send + Unpin + 'static>(stream: S, peer: IpAddr, shared: &Arc<Shared>) {
    let answer = service_fn(|request| {
        let answer = answer::<S>(request, peer, shared);
        async { Ok::<_, Infallible>(answer) }
    });
    let _ = http1::Builder::new()
        .timer(TokioTimer::new())
        .header_read_timeout(REQUEST_WITHIN)
        .max_buf_size(16 * 1024)
        .serve_connection(TokioIo::new(stream), answer)
        .with_upgrades()
        .await;
}

/// Where a page comes from. Only what a proxy of ours added counts, and it adds to the end.
fn address(headers: &HeaderMap, peer: IpAddr, proxies: &[IpAddr]) -> IpAddr {
    let peer = peer.to_canonical();
    if !proxies.contains(&peer) {
        return peer;
    }
    let last = headers.get_all("x-forwarded-for").iter().next_back();
    let last = last.and_then(|value| value.to_str().ok()).and_then(|value| value.rsplit(',').next());
    last.and_then(|address| address.trim().parse().ok()).unwrap_or(peer)
}

/// Let a page in, or say why not.
fn answer<S: AsyncRead + AsyncWrite + Send + Unpin + 'static>(
    mut request: Request<Incoming>,
    peer: IpAddr,
    shared: &Arc<Shared>,
) -> Response<Empty<Bytes>> {
    let refuse = |status| {
        let mut response = Response::new(Empty::new());
        *response.status_mut() = status;
        response
    };
    let name = request.uri().path().strip_prefix("/ws/");
    let resort = shared.resorts.iter().position(|r| Some(r.place.name) == name);
    if resort.is_none() && name != Some("fox") {
        return refuse(StatusCode::NOT_FOUND);
    };
    if !upgrade::is_upgrade_request(&request) {
        let mut response = refuse(StatusCode::UPGRADE_REQUIRED);
        response.headers_mut().insert(UPGRADE, hyper::header::HeaderValue::from_static("websocket"));
        return response;
    }
    let origin = request.headers().get(ORIGIN).map(|origin| origin.as_bytes());
    if !shared.settings.origins.iter().any(|known| Some(known.as_bytes()) == origin) {
        return refuse(StatusCode::FORBIDDEN);
    }
    let address = address(request.headers(), peer, &shared.settings.proxies);
    let Ok((response, upgrading)) = upgrade::upgrade(&mut request) else {
        return refuse(StatusCode::BAD_REQUEST);
    };
    let shared = shared.clone();
    tokio::spawn(async move {
        let Ok(ws) = upgrading.await else { return };
        // Take hyper's wrapping off again, for the stream underneath.
        let Ok(parts) = ws.into_inner().into_inner().downcast::<TokioIo<S>>() else {
            return;
        };
        let (read, write) = tokio::io::split(parts.io.into_inner());
        let halves = after_handshake_split(io::Cursor::new(parts.read_buf).chain(read), write, Role::Server);
        page::serve(halves, address, resort.map(|i| &shared.resorts[i]), &shared).await;
    });
    response
}

/// Private groups are small. A tick never waits for a socket or holds a lock over an await.
async fn watch_groups(shared: Arc<Shared>) {
    loop {
        tokio::select! {
            () = tokio::time::sleep(Duration::from_millis(100)) => shared.groups.lock().unwrap().tick(unix()),
            () = stopped(&shared) => return,
        }
    }
}

/// Count what goes out each second, and let the worlds know when it is too much.
async fn watch_line(shared: Arc<Shared>) {
    let Shared { settings, stats, .. } = &*shared;
    let mut line = Line::new(settings.busy_mbit, settings.calm_mbit);
    let (mut last, mut bytes, mut messages) = (Instant::now(), 0, 0);
    loop {
        tokio::select! {
            () = tokio::time::sleep(Duration::from_secs(1)) => {}
            () = stopped(&shared) => return,
        }
        let secs = last.elapsed().as_secs_f64();
        last = Instant::now();
        let (bytes_now, messages_now) = (stats.bytes_out.load(Relaxed), stats.messages_out.load(Relaxed));
        let (sent, in_messages) = (bytes_now - bytes, messages_now - messages);
        (bytes, messages) = (bytes_now, messages_now);
        stats.line.store(bits(sent, in_messages, secs) as u64, Relaxed);
        stats.busy.store(line.second(sent, in_messages, secs), Relaxed);
    }
}

async fn answer_watchers(listener: TcpListener, shared: Arc<Shared>) {
    loop {
        let (stream, _) = tokio::select! {
            connection = next(&listener) => connection,
            () = stopped(&shared) => return,
        };
        let shared = shared.clone();
        tokio::spawn(async move {
            let answer = service_fn(|request: Request<Incoming>| {
                let (status, text) = watched(request.uri().path(), &shared);
                let mut response = Response::new(Full::<Bytes>::from(text));
                *response.status_mut() = status;
                async { Ok::<_, Infallible>(response) }
            });
            let _ = http1::Builder::new()
                .timer(TokioTimer::new())
                .header_read_timeout(REQUEST_WITHIN)
                .serve_connection(TokioIo::new(stream), answer)
                .await;
        });
    }
}

fn watched(path: &str, shared: &Shared) -> (StatusCode, String) {
    match path {
        "/health" if shared.resorts.iter().all(Resort::is_well) => (StatusCode::OK, "ok\n".into()),
        "/health" => (StatusCode::SERVICE_UNAVAILABLE, "a resort has stopped\n".into()),
        "/metrics" => {
            let resorts: Vec<_> = shared
                .resorts
                .iter()
                .map(|r| stats::Resort { name: r.place.name, riders: r.riders.load(Relaxed), ticks: &r.ticks })
                .collect();
            (StatusCode::OK, shared.stats.text(&resorts, shared.connections.load(Relaxed)))
        }
        _ => (StatusCode::NOT_FOUND, String::new()),
    }
}
