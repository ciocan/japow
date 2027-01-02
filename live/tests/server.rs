//! A real server on a local port, and pages that talk to it over real sockets.

use japow_live::client::{self, Dial, Reader, Writer};
use japow_live::protocol::*;
use japow_live::server::{Server, unix};
use japow_live::settings::Settings;
use std::path::PathBuf;
use std::time::Duration;
use tokio::io::AsyncReadExt;
use tokio::net::TcpStream;
use tokio::time::{Instant, sleep, timeout};

const ORIGIN: &str = "https://japow.run";

fn settings() -> Settings {
    let mut settings = Settings::read(|_| None).unwrap();
    settings.listen = "127.0.0.1:0".parse().unwrap();
    settings.watch_port = 0;
    settings
}

fn dial() -> Dial {
    Dial { origin: ORIGIN.into(), ..Dial::default() }
}

async fn start(settings: Settings) -> Server {
    Server::start(settings).await.unwrap()
}

struct Page {
    reader: Reader,
    writer: Writer,
}

fn metres(x: i32, z: i32) -> Pos {
    Pos { x: x * 256, y: 0, z: z * 256 }
}

fn pose(x: i32, z: i32, mark: u8) -> Pose {
    Pose { time: low(unix()), flags: 0, at: metres(x, z), body: [mark; BODY] }
}

impl Page {
    async fn open_at(server: &Server, resort: &str, dial: Dial) -> Self {
        let scheme = if dial.tls.is_some() { "wss" } else { "ws" };
        let url = format!("{scheme}://{}/ws/{resort}", server.address);
        let (reader, writer) = client::connect(&url, &dial).await.unwrap();
        Page { reader, writer }
    }

    async fn open(server: &Server) -> Self {
        Self::open_at(server, "rusutsu", dial()).await
    }

    /// Open as a proxy does for a page at this address.
    async fn open_from(server: &Server, address: &str) -> Self {
        Self::open_at(server, "rusutsu", Dial { headers: vec![("X-Forwarded-For", address.into())], ..dial() }).await
    }

    /// Open, say Hello, and return the ID too.
    async fn join(server: &Server, name: &str) -> (Self, u16) {
        Self::join_with(server, name, dial()).await
    }

    async fn join_with(server: &Server, name: &str, dial: Dial) -> (Self, u16) {
        let mut page = Self::open_at(server, "rusutsu", dial).await;
        page.send(FromPage::Hello { colour: 4, name: name.into() }).await;
        let ToPage::Welcome { version: 1, id, unix: time, riders } = page.next().await else { panic!("no Welcome") };
        assert!(unix().abs_diff(time) < 1000);
        assert!(riders >= 1);
        (page, id)
    }

    async fn send(&mut self, message: FromPage) {
        self.writer.send(message.encode()).await.unwrap();
    }

    async fn message(&mut self) -> Result<ToPage, u16> {
        let read = timeout(Duration::from_secs(8), self.reader.next()).await.expect("nothing for 8 s");
        read.map(|bytes| ToPage::decode(&bytes).unwrap())
    }

    async fn next(&mut self) -> ToPage {
        self.message().await.expect("it was closed")
    }

    async fn frame(&mut self) -> Frame {
        match self.next().await {
            ToPage::Frame(frame) => frame,
            other => panic!("{other:?}"),
        }
    }

    /// The code that the server closes this with.
    async fn closed(&mut self) -> u16 {
        loop {
            if let Err(code) = self.message().await {
                return code;
            }
        }
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn two_riders_see_each_other_until_one_drops() {
    let server = start(settings()).await;
    let ((mut ann, ann_id), (mut bo, bo_id)) = (Page::join(&server, "Ann").await, Page::join(&server, "").await);
    ann.send(FromPage::Move(vec![pose(0, 0, 1)])).await;
    bo.send(FromPage::Move(vec![pose(3, 0, 2), pose(4, 0, 3)])).await;
    let (a, b) = (ann.frame().await, bo.frame().await);
    assert_eq!(a.new, [Newcomer { id: bo_id, colour: 4, name: "".into() }]);
    assert_eq!(b.new, [Newcomer { id: ann_id, colour: 4, name: "Ann".into() }]);
    let last = a.moves.last().unwrap();
    assert_eq!((last.id, last.at, last.body), (bo_id, metres(4, 0), [3; BODY]));
    assert!((0..1000).contains(&last.age), "{}", last.age);

    // The socket goes away without a word, as when a phone loses its network.
    drop(bo);
    let began = Instant::now();
    assert_eq!(ann.frame().await.gone, [bo_id]);
    assert!(began.elapsed() < Duration::from_secs(1));
    server.stop().await;
}

#[tokio::test(flavor = "multi_thread")]
async fn the_two_resorts_do_not_meet() {
    let server = start(settings()).await;
    let (mut here, _) = Page::join(&server, "Here").await;
    let mut there = Page::open_at(&server, "hirafu", dial()).await;
    there.send(FromPage::Hello { colour: 0, name: "There".into() }).await;
    let ToPage::Welcome { riders: 1, .. } = there.next().await else { panic!("somebody else is there") };
    there.send(FromPage::Move(vec![pose(0, 0, 0)])).await;
    here.send(FromPage::Move(vec![pose(0, 0, 0)])).await;
    sleep(Duration::from_millis(300)).await;
    here.send(FromPage::Ping(77)).await;
    let ToPage::Pong { number: 77, unix: time, riders: 1 } = here.next().await else { panic!("not a Pong") };
    assert!(unix().abs_diff(time) < 1000);
    server.stop().await;
}

#[tokio::test(flavor = "multi_thread")]
async fn only_known_addresses_and_origins_get_in() {
    let server = start(settings()).await;
    let status = |path: &'static str, origin: Option<&'static str>, upgrade: bool| {
        let url = format!("ws://{}{path}", server.address);
        let dial = Dial { origin: origin.unwrap_or_default().into(), ..Dial::default() };
        async move { client::status(&url, &dial, upgrade).await.unwrap() }
    };
    assert_eq!(status("/ws/rusutsu", Some(ORIGIN), true).await, 101);
    assert_eq!(status("/ws/hirafu", Some("http://localhost:4173"), true).await, 101);
    for path in ["/", "/ws", "/ws/", "/ws/niseko", "/ws/rusutsu/", "/ws/Rusutsu", "/health", "/metrics"] {
        assert_eq!(status(path, Some(ORIGIN), true).await, 404, "{path}");
    }
    for origin in [None, Some("https://japow.run.example"), Some("http://japow.run"), Some("null")] {
        assert_eq!(status("/ws/rusutsu", origin, true).await, 403, "{origin:?}");
    }
    assert_eq!(status("/ws/rusutsu", Some(ORIGIN), false).await, 426);
    server.stop().await;
}

#[tokio::test(flavor = "multi_thread")]
async fn what_is_wrong_is_closed_with_its_code() {
    let server = start(settings()).await;
    let hello = || FromPage::Hello { colour: 0, name: String::new() }.encode();
    let long = [&[0x02][..], &[0; 2048]].concat();
    let cases: Vec<(&str, Vec<Vec<u8>>, u16)> = vec![
        ("another version", vec![vec![0x01, 2, 9]], 4001),
        ("a rude name", vec![FromPage::Hello { colour: 0, name: "sh1t".into() }.encode()], 4002),
        ("one letter", vec![FromPage::Hello { colour: 0, name: "a".into() }.encode()], 4002),
        ("no Hello first", vec![FromPage::Ping(1).encode()], 4004),
        ("Hello twice", vec![hello(), hello()], 4004),
        ("nothing in it", vec![vec![]], 4004),
        ("an unknown type", vec![hello(), vec![0x09]], 4004),
        ("a wrong length", vec![hello(), vec![0x04, 1]], 4004),
        ("too long", vec![hello(), long], 4004),
        ("too many", [vec![hello()], vec![FromPage::Ping(1).encode(); 60]].concat(), 4004),
    ];
    for (what, messages, code) in cases {
        let mut page = Page::open(&server).await;
        for message in messages {
            // It may be closed before everything is sent.
            let _ = page.writer.send(message).await;
        }
        assert_eq!(page.closed().await, code, "{what}");
    }
    let mut page = Page::open(&server).await;
    page.writer.send_text("hello").await.unwrap();
    assert_eq!(page.closed().await, 4004);
    server.stop().await;
}

#[tokio::test(flavor = "multi_thread")]
async fn a_message_in_pieces_counts_as_a_whole() {
    let server = start(settings()).await;
    let mut page = Page::open(&server).await;
    let hello = FromPage::Hello { colour: 0, name: "Yuki".into() }.encode();
    page.writer.send_pieces(&[&hello[..3], &hello[3..5], &hello[5..]]).await.unwrap();
    assert!(matches!(page.next().await, ToPage::Welcome { .. }));
    // Each piece is small enough, but together they are not.
    page.writer.send_pieces(&[&[2; 1000][..]; 3]).await.unwrap();
    assert_eq!(page.closed().await, 4004);
    server.stop().await;
}

#[tokio::test(flavor = "multi_thread")]
async fn a_place_off_the_map_loses_the_message_and_not_the_connection() {
    let server = start(settings()).await;
    let ((mut ann, _), (mut bo, bo_id)) = (Page::join(&server, "Ann").await, Page::join(&server, "Bo").await);
    ann.send(FromPage::Move(vec![pose(1290, 0, 0)])).await;
    bo.send(FromPage::Move(vec![pose(1290, 1, 1), pose(1301, 1, 2)])).await;
    bo.send(FromPage::Chair { lift: 0, departed: 0, at: metres(1301, 0) }).await;
    sleep(Duration::from_millis(300)).await;
    bo.send(FromPage::Move(vec![pose(1290, 1, 3)])).await;
    let frame = ann.frame().await;
    assert_eq!(frame.moves.iter().map(|m| (m.id, m.body[0])).collect::<Vec<_>>(), [(bo_id, 3)]);
    server.stop().await;
}

#[tokio::test(flavor = "multi_thread")]
async fn a_quiet_page_is_closed() {
    let server = start(Settings {
        hello_within: Duration::from_millis(300),
        quiet_after: Duration::from_millis(600),
        ..settings()
    })
    .await;
    let mut silent = Page::open(&server).await;
    let began = Instant::now();
    assert_eq!(silent.closed().await, 4000);
    assert!((250..550).contains(&(began.elapsed().as_millis() as u64)));
    let (mut page, _) = Page::join(&server, "Yuki").await;
    let began = Instant::now();
    for _ in 0..4 {
        sleep(Duration::from_millis(250)).await;
        page.send(FromPage::Dots(false)).await;
    }
    assert_eq!(page.closed().await, 4000);
    assert!(began.elapsed() > Duration::from_millis(1500));
    server.stop().await;
}

#[tokio::test(flavor = "multi_thread")]
async fn too_many_from_one_address_or_in_all_are_turned_away() {
    let server = start(Settings { per_address: 2, riders: 5, ..settings() }).await;
    let from = |address: &'static str| Page::open_from(&server, address);
    let (_one, two) = (from("192.0.2.1").await, from("192.0.2.1").await);
    // What a visitor claims comes first, and what the proxy saw comes last.
    assert_eq!(from("198.51.100.7, 192.0.2.1").await.closed().await, 4003);
    let _three = from("192.0.2.2").await;
    drop(two);
    sleep(Duration::from_millis(100)).await;
    let _again = from("192.0.2.1").await;
    let (_four, _five) = (from("192.0.2.3").await, from("192.0.2.4").await);
    assert_eq!(from("192.0.2.5").await.closed().await, 4003);
    server.stop().await;
}

#[tokio::test(flavor = "multi_thread")]
async fn x_forwarded_for_counts_only_from_the_proxy() {
    let server = start(Settings { per_address: 1, proxies: vec![], ..settings() }).await;
    let _one = Page::open_from(&server, "192.0.2.1").await;
    let mut two = Page::open_from(&server, "192.0.2.2").await;
    assert_eq!(two.closed().await, 4003);
    server.stop().await;
}

#[tokio::test(flavor = "multi_thread")]
async fn stopping_closes_everyone_with_1012() {
    let server = start(settings()).await;
    let ((mut ann, _), mut early) = (Page::join(&server, "Ann").await, Page::open(&server).await);
    let address = server.address;
    let began = Instant::now();
    let (_, ann, early) = tokio::join!(server.stop(), ann.closed(), early.closed());
    assert_eq!((ann, early), (1012, 1012));
    assert!(began.elapsed() < Duration::from_secs(5));
    assert!(tokio::net::TcpStream::connect(address).await.is_err());
}

#[tokio::test(flavor = "multi_thread")]
async fn the_second_port_has_health_and_numbers() {
    let server = start(settings()).await;
    assert!(server.watch.ip().is_loopback());
    let (mut page, _) = Page::join(&server, "Hidden").await;
    page.send(FromPage::Move(vec![pose(0, 0, 0)])).await;
    page.send(FromPage::Ping(1)).await;
    page.next().await;
    let mut bad = Page::open(&server).await;
    bad.writer.send(vec![0]).await.unwrap();
    assert_eq!(bad.closed().await, 4004);
    sleep(Duration::from_millis(300)).await;
    let get = |path: &'static str| client::get(server.watch, path);
    assert_eq!(get("/health").await.unwrap(), (200, "ok\n".into()));
    assert_eq!(get("/else").await.unwrap().0, 404);
    let (status, text) = get("/metrics").await.unwrap();
    assert_eq!(status, 200);
    for line in [
        "japow_riders{resort=\"rusutsu\"} 1",
        "japow_riders{resort=\"hirafu\"} 0",
        "japow_closed_total{code=\"4004\"} 1",
        "japow_messages_total{direction=\"in\"} 4",
        "japow_messages_total{direction=\"out\"} 2",
        "japow_frames_skipped_total 0",
        "japow_busy 0",
    ] {
        assert!(text.lines().any(|l| l == line), "{line} is not in\n{text}");
    }
    assert!(text.contains("japow_tick_seconds_bucket{resort=\"rusutsu\",le=\"0.05\"}"));
    assert!(!text.contains("Hidden"));
    server.stop().await;
}

/// A folder with a certificate for 127.0.0.1, which goes away with the test.
struct Certificate(PathBuf);

impl Certificate {
    fn new(name: &str) -> Self {
        let folder = std::env::temp_dir().join(format!("japow-live-{}-{name}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        let certificate = Certificate(folder);
        certificate.replace();
        certificate
    }

    /// Put another one in its place.
    fn replace(&self) {
        let made = rcgen::generate_simple_self_signed(["127.0.0.1".to_owned()]).unwrap();
        std::fs::write(self.0.join("cert.pem"), made.cert.pem()).unwrap();
        std::fs::write(self.0.join("key.pem"), made.signing_key.serialize_pem()).unwrap();
    }

    fn settings(&self) -> Settings {
        Settings { tls: Some((self.0.join("cert.pem"), self.0.join("key.pem"))), ..settings() }
    }

    /// Trust the one that is there now.
    fn dial(&self) -> Dial {
        Dial { tls: Some(client::tls(Some(&self.0.join("cert.pem"))).unwrap()), ..dial() }
    }
}

impl Drop for Certificate {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn riders_meet_over_tls_and_stay_when_the_certificate_changes() {
    let certificate = Certificate::new("change");
    let server = start(certificate.settings()).await;
    let old = certificate.dial();
    let (mut ann, _) = Page::join_with(&server, "Ann", old.clone()).await;
    ann.send(FromPage::Move(vec![pose(0, 0, 1)])).await;

    certificate.replace();
    server.read_certificate().unwrap();
    let url = format!("wss://{}/ws/rusutsu", server.address);
    assert!(client::connect(&url, &old).await.is_err(), "the old certificate is still in use");
    let (mut bo, bo_id) = Page::join_with(&server, "Bo", certificate.dial()).await;
    bo.send(FromPage::Move(vec![pose(3, 0, 2)])).await;
    assert_eq!(ann.frame().await.new, [Newcomer { id: bo_id, colour: 4, name: "Bo".into() }]);
    assert_eq!(bo.frame().await.moves[0].body, [1; BODY]);

    // Files that make no sense change nothing.
    std::fs::write(certificate.0.join("key.pem"), "not a key").unwrap();
    assert!(server.read_certificate().is_err());
    Page::join_with(&server, "Cy", certificate.dial()).await;

    let (_, a, b) = tokio::join!(server.stop(), ann.closed(), bo.closed());
    assert_eq!((a, b), (1012, 1012));
}

#[tokio::test(flavor = "multi_thread")]
async fn without_its_certificate_the_server_does_not_start() {
    let certificate = Certificate::new("none");
    std::fs::remove_file(certificate.0.join("cert.pem")).unwrap();
    assert!(Server::start(certificate.settings()).await.is_err());
}

#[tokio::test(flavor = "multi_thread")]
async fn visitors_who_say_nothing_are_few_and_do_not_stay() {
    let certificate = Certificate::new("silent");
    for (settings, dial) in [(settings(), dial()), (certificate.settings(), certificate.dial())] {
        // Not from a proxy, whose visitors all have the same address.
        let server = start(Settings { proxies: vec![], per_address: 3, ..settings }).await;
        let mut silent = Vec::new();
        for _ in 0..3 {
            silent.push(TcpStream::connect(server.address).await.unwrap());
        }
        let mut one_more = TcpStream::connect(server.address).await.unwrap();
        let read = timeout(Duration::from_secs(1), one_more.read(&mut [0; 8])).await;
        assert!(matches!(read, Ok(Ok(0) | Err(_))), "the fourth may stay: {read:?}");
        let began = Instant::now();
        for mut visitor in silent {
            let read = timeout(Duration::from_secs(8), visitor.read(&mut [0; 8])).await;
            assert!(matches!(read, Ok(Ok(0) | Err(_))), "{read:?}");
        }
        assert!(began.elapsed() < Duration::from_secs(7));
        Page::join_with(&server, "Ann", dial).await;
        server.stop().await;
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn a_full_group_shares_one_line_and_stays_out_of_the_resort() {
    use japow_live::friends::wire::{Action, Join, NEW, Turn};
    let server = start(settings()).await;
    let (mut public, _) = Page::join(&server, "").await;
    let mut group = NEW;
    let mut pages = Vec::new();
    for id in 1..=7 {
        let mut page = Page::open_at(&server, "fox", dial()).await;
        let join = Join { group, ticket: [id; 16], name: "".into(), build: [34; 6], line: 7, colour: 2 };
        page.writer.send(join.encode()).await.unwrap();
        if id == 7 {
            assert_eq!(page.closed().await, Close::Six as u16);
            break;
        }
        let ToPage::Welcome { id: given, .. } = page.next().await else { panic!("expected a welcome") };
        assert_eq!(given, u16::from(id));
        let list = timeout(Duration::from_secs(2), page.reader.next()).await.unwrap().unwrap();
        assert_eq!(list[0], 0x90);
        if id == 1 {
            group = list[1..17].try_into().unwrap()
        }
        assert_ne!(group, NEW);
        assert_eq!(&list[1..17], group);
        assert_eq!(list[25], 7);
        assert_eq!(list[44], id);
        page.writer.send(Turn { number: 1, action: Action::Ready(true) }.encode()).await.unwrap();
        pages.push(page);
    }
    let host = &mut pages[0];
    // Wait until all six are ready. Each rider in this example has a zero byte name.
    timeout(Duration::from_secs(3), async {
        loop {
            let list = host.reader.next().await.unwrap();
            let (riders, rest) = list[45..].as_chunks::<13>();
            assert!(rest.is_empty());
            assert_eq!(riders.len(), usize::from(list[44]));
            if riders.len() == 6 && riders.iter().all(|p| p[3] == 1) {
                break;
            }
        }
    })
    .await
    .unwrap();
    host.writer.send(Turn { number: 1, action: Action::Start }.encode()).await.unwrap();
    let mut shared = None;
    for page in &mut pages {
        let list = timeout(Duration::from_secs(3), async {
            loop {
                let b = page.reader.next().await.unwrap();
                if b[27] == 1 {
                    break b;
                }
            }
        })
        .await
        .unwrap();
        assert_eq!(&list, shared.get_or_insert(list.clone()));
        let f = page.frame().await;
        assert_eq!(f.new.len(), 5);
        assert!(f.moves.is_empty());
    }
    public.send(FromPage::Ping(9)).await;
    assert!(matches!(public.next().await, ToPage::Pong { number: 9, riders: 1, .. }));
    // The host gives up their place immediately. No public page can use these messages.
    pages[0].writer.send(vec![0x19]).await.unwrap();
    assert_eq!(pages[0].closed().await, 1000);
    public.writer.send(Turn { number: 1, action: Action::Start }.encode()).await.unwrap();
    assert_eq!(public.closed().await, Close::Broken as u16);
    drop(pages);
    server.stop().await;
}

#[tokio::test]
async fn a_group_is_invitation_only() {
    use japow_live::friends::wire::Join;
    let server = start(settings()).await;
    let mut page = Page::open_at(&server, "fox", dial()).await;
    let join = Join { group: [1; 16], ticket: [2; 16], name: "".into(), build: [14; 6], line: 1, colour: 0 };
    page.writer.send(join.encode()).await.unwrap();
    assert_eq!(page.closed().await, Close::Expired as u16);
    let mut wrong = Page::open_at(&server, "fox", dial()).await;
    wrong.send(FromPage::Hello { colour: 4, name: "".into() }).await;
    assert_eq!(wrong.closed().await, Close::Broken as u16);
    server.stop().await;
}
