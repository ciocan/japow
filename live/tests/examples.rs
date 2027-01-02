//! The examples in `PROTOCOL.md`. They are made here, so the document always has what the code really does.
//!
//! After a change, `UPDATE=1 cargo test --test examples` writes them into the document again.

use japow_live::protocol::*;
use std::fmt::Write;

const START: &str = "<!-- The examples start here. tests/examples.rs writes them. -->\n";
const END: &str = "<!-- The examples end here. -->\n";
/// 28 December 2026, 0:00:00.123 in UTC.
const UNIX: u64 = 1_798_416_000_123;

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// A rotation in 4 bytes, as the appendix describes it.
fn rotation(q: [f64; 4]) -> [u8; 4] {
    let most = (0..4).max_by(|a, b| q[*a].abs().total_cmp(&q[*b].abs())).unwrap();
    let mut packed = most as u32;
    for i in (0..4).filter(|i| *i != most) {
        // JavaScript rounds a half up.
        let part = ((q[i] * q[most].signum() * 2_f64.sqrt() + 1.) * 511.5 + 0.5).floor() as u32;
        packed = packed << 10 | part;
    }
    packed.to_le_bytes()
}

/// A body whose every bone is turned a little more than the one before.
fn body(pelvis: [i16; 3], turn: f64, bent: [i8; 2]) -> [u8; BODY] {
    let mut out: Vec<u8> = pelvis.iter().flat_map(|v| v.to_le_bytes()).collect();
    for bone in 0..18 {
        let half = turn * f64::from(bone) / 2.;
        out.extend(rotation([half.cos(), half.sin() * 0.6, 0., half.sin() * -0.8]));
    }
    out.extend(bent.map(|v| v as u8));
    out.try_into().unwrap()
}

fn pose(ago: u64, flags: u8, at: [i32; 3], body: [u8; BODY]) -> Pose {
    Pose { time: low(UNIX - ago), flags, at: pos(at), body }
}

fn pos([x, y, z]: [i32; 3]) -> Pos {
    Pos { x, y, z }
}

fn place(at: Pos) -> String {
    format!("[{}, {}, {}]", at.x, at.y, at.z)
}

/// A list in JSON, with an item on each line.
fn list<T>(items: &[T], item: impl Fn(&T) -> String) -> String {
    let items: Vec<String> = items.iter().map(|i| format!("\n    {}", item(i))).collect();
    if items.is_empty() { "[]".into() } else { format!("[{}\n  ]", items.join(",")) }
}

fn from_page_json(message: &FromPage) -> String {
    match message {
        FromPage::Hello { colour, name } => {
            format!("{{ \"type\": \"hello\", \"version\": {VERSION}, \"colour\": {colour}, \"name\": \"{name}\" }}")
        }
        FromPage::Move(poses) => {
            let pose = |p: &Pose| {
                let (time, flags, at, body) = (p.time, p.flags, place(p.at), hex(&p.body));
                format!("{{ \"time\": {time}, \"flags\": {flags}, \"at\": {at}, \"pose\": \"{body}\" }}")
            };
            format!("{{\n  \"type\": \"move\",\n  \"poses\": {}\n}}", list(poses, pose))
        }
        FromPage::Chair { lift, departed, at } => {
            let at = place(*at);
            format!("{{ \"type\": \"chair\", \"lift\": {lift}, \"departed\": {departed}, \"at\": {at} }}")
        }
        FromPage::Ping(number) => format!("{{ \"type\": \"ping\", \"number\": {number} }}"),
        FromPage::Dots(on) => format!("{{ \"type\": \"dots\", \"on\": {on} }}"),
    }
}

fn to_page_json(message: &ToPage) -> String {
    match message {
        ToPage::Welcome { version, id, unix, riders } => format!(
            "{{ \"type\": \"welcome\", \"version\": {version}, \"id\": {id}, \"unix\": {unix}, \"riders\": {riders} }}"
        ),
        ToPage::Frame(f) => {
            let new =
                |n: &Newcomer| format!("{{ \"id\": {}, \"colour\": {}, \"name\": \"{}\" }}", n.id, n.colour, n.name);
            let moved = |m: &Moved| {
                let (id, age, flags, at, body) = (m.id, m.age, m.flags, place(m.at), hex(&m.body));
                format!("{{ \"id\": {id}, \"age\": {age}, \"flags\": {flags}, \"at\": {at}, \"pose\": \"{body}\" }}")
            };
            let seated = |s: &Seated| {
                let Seated { id, lift, seat, departed } = s;
                format!("{{ \"id\": {id}, \"lift\": {lift}, \"seat\": {seat}, \"departed\": {departed} }}")
            };
            format!(
                "{{\n  \"type\": \"frame\",\n  \"time\": {},\n  \"gone\": {:?},\n  \"new\": {},\n  \"moves\": {},\n  \"chairs\": {}\n}}",
                f.time,
                f.gone,
                list(&f.new, new),
                list(&f.moves, moved),
                list(&f.chairs, seated)
            )
        }
        ToPage::Dots(dots) => {
            let dots: Vec<String> = dots.iter().map(|(x, z)| format!("[{x}, {z}]")).collect();
            format!("{{ \"type\": \"dots\", \"dots\": [{}] }}", dots.join(", "))
        }
        ToPage::Pong { number, unix, riders } => {
            format!("{{ \"type\": \"pong\", \"number\": {number}, \"unix\": {unix}, \"riders\": {riders} }}")
        }
    }
}

fn from_page() -> Vec<(&'static str, Vec<(&'static str, FromPage)>)> {
    let hello = |colour, name: &str| FromPage::Hello { colour, name: name.into() };
    let (standing, turning) = (body([0, 893, 0], 0., [0, 0]), body([-120, 742, 35], 0.09, [14, -6]));
    // Chairs of a lift with one every 6 s leave on whole 6 s of the lifts' day.
    let left = UNIX - UNIX % 84_000 % 6000;
    vec![
        (
            "Hello, `0x01`",
            vec![
                ("With a name", hello(5, "Yuki")),
                ("Without a name", hello(0, "")),
                ("A name of 9 bytes", hello(15, "雪の子")),
            ],
        ),
        (
            "Move, `0x02`",
            vec![
                (
                    "Two poses, 100 ms apart",
                    FromPage::Move(vec![
                        pose(100, 0, [-307_200, 128_000, -537_600], standing),
                        pose(0, 0, [-307_000, 127_900, -538_200], turning),
                    ]),
                ),
                ("Just put somewhere else, by flag bit 0", FromPage::Move(vec![pose(0, 1, [256, 0, -256], standing)])),
                ("Falling in the air, by flag bits 1 and 2", FromPage::Move(vec![pose(0, 6, [-1, 1, 0], turning)])),
            ],
        ),
        (
            "Chair, `0x03`",
            vec![
                (
                    "Just boarded",
                    FromPage::Chair { lift: 0, departed: low(left), at: pos([-307_200, 128_000, -537_600]) },
                ),
                (
                    "A minute later",
                    FromPage::Chair { lift: 0, departed: low(left), at: pos([-296_100, 151_300, -560_400]) },
                ),
                ("Another lift", FromPage::Chair { lift: 17, departed: low(left - 84_000), at: pos([1, -1, 0]) }),
            ],
        ),
        (
            "Ping, `0x04`",
            vec![
                ("The first", FromPage::Ping(1)),
                ("Any number will do", FromPage::Ping(305_419_896)),
                ("The highest", FromPage::Ping(u32::MAX)),
            ],
        ),
        (
            "Dots, `0x05`",
            vec![("On", FromPage::Dots(true)), ("Off", FromPage::Dots(false)), ("On again", FromPage::Dots(true))],
        ),
    ]
}

fn to_page() -> Vec<(&'static str, Vec<(&'static str, ToPage)>)> {
    let (standing, turning) = (body([0, 893, 0], 0., [0, 0]), body([-120, 742, 35], 0.09, [14, -6]));
    let new = |id, colour, name: &str| Newcomer { id, colour, name: name.into() };
    let left = low(UNIX - UNIX % 84_000 % 6000);
    let moved = |id, age, flags, at, body| Moved { id, age, flags, at: pos(at), body };
    vec![
        (
            "Welcome, `0x81`",
            vec![
                ("The first rider", ToPage::Welcome { version: 1, id: 0, unix: UNIX, riders: 1 }),
                ("One of many", ToPage::Welcome { version: 1, id: 4660, unix: UNIX, riders: 812 }),
                ("The highest ID", ToPage::Welcome { version: 1, id: 65_535, unix: UNIX, riders: 5000 }),
            ],
        ),
        (
            "Frame, `0x82`",
            vec![
                (
                    "Somebody appears and moves",
                    ToPage::Frame(Frame {
                        time: low(UNIX),
                        new: vec![new(7, 5, "Yuki")],
                        moves: vec![moved(7, 140, 0, [-307_200, 128_000, -537_600], standing)],
                        ..Frame::default()
                    }),
                ),
                (
                    "Two leave, one without a name sits on a chair, and one sends two poses",
                    ToPage::Frame(Frame {
                        time: low(UNIX + 100),
                        gone: vec![3, 65_535],
                        new: vec![new(8, 0, "")],
                        moves: vec![
                            moved(7, 175, 0, [-307_000, 127_900, -538_200], turning),
                            moved(7, 75, 2, [-306_800, 127_800, -538_800], turning),
                        ],
                        chairs: vec![Seated { id: 8, lift: 0, seat: 1, departed: left }],
                    }),
                ),
                (
                    "Somebody who paused is only gone",
                    ToPage::Frame(Frame { time: low(UNIX + 5000), gone: vec![7], ..Frame::default() }),
                ),
            ],
        ),
        (
            "Dots, `0x83`",
            vec![
                ("Nobody else", ToPage::Dots(vec![])),
                ("One", ToPage::Dots(vec![(-1200, -2100)])),
                ("Three", ToPage::Dots(vec![(0, -1), (1300, 1000), (-3640, -5260)])),
            ],
        ),
        (
            "Pong, `0x84`",
            vec![
                ("To the first Ping", ToPage::Pong { number: 1, unix: UNIX, riders: 1 }),
                ("Any number comes back", ToPage::Pong { number: 305_419_896, unix: UNIX + 20_000, riders: 812 }),
                ("The highest", ToPage::Pong { number: u32::MAX, unix: UNIX + 40_000, riders: 5000 }),
            ],
        ),
    ]
}

/// One example, with its bytes in lines of 32.
fn example(out: &mut String, title: &str, bytes: &[u8], json: &str) {
    let line = |line: &[u8]| line.iter().map(|b| format!("{b:02x}")).collect::<Vec<_>>().join(" ");
    let lines: Vec<String> = bytes.chunks(32).map(line).collect();
    let _ = write!(out, "\n{title}:\n\n```\n{}\n```\n\n```json\n{json}\n```\n", lines.join("\n"));
}

/// The private messages use the same Welcome, Frame, Ping and Pong as the public ones.
fn friends(out: &mut String) {
    use japow_live::friends::wire::*;
    out.push_str("\n### Friends\n");
    let join = Join { group: [34; 16], ticket: [85; 16], build: [52; 6], line: 7, colour: 2, name: "雪子".into() };
    assert_eq!(Join::read(&join.encode()).unwrap().ticket, join.ticket);
    example(
        out,
        "Join",
        &join.encode(),
        &format!(
            r#"{{ "type": "join", "line": 7, "colour": 2, "name": "雪子", "build": "{}", "key": "{}", "ticket": "{}" }}"#,
            hex(&join.build),
            hex(&join.group),
            hex(&join.ticket)
        ),
    );
    let poses = vec![pose(40, 1, [1, 7, 9], [3; BODY])];
    let moved = FromPage::Move(poses.clone()).encode();
    for (name, action, data) in [
        ("Ready", Action::Ready(true), "1".into()),
        ("Pick", Action::Pick(12), "12".into()),
        ("Start", Action::Start, "null".into()),
        ("Progress", Action::Progress { metres: 431, score: 10343 }, "[431,10343]".into()),
        ("Finish", Action::Finish(76543), "76543".into()),
        ("Out", Action::Out, "null".into()),
        ("Vote", Action::Vote(2), "2".into()),
        ("Move", Action::Move(poses), format!("\\\"{}\\\"", hex(&moved))),
    ] {
        let turn = Turn { number: 751, action };
        let bytes = turn.encode();
        assert_eq!(Turn::read(&bytes), Ok(turn));
        example(
            out,
            name,
            &bytes,
            &format!(r#"{{ "type": "{}", "number": 751, "data": {data} }}"#, name.to_lowercase()),
        );
    }
    example(out, "Leave", &[0x19], r#"{ "type": "leave" }"#);
    let g = Group {
        key: join.group,
        number: 751,
        line: 7,
        host: 1,
        draw: 3_453_215_678,
        phase: Phase::Riding,
        start: UNIX,
        until: UNIX + 60_000,
    };
    let riders = [
        Rider {
            id: 1,
            colour: 2,
            name: join.name,
            connected: true,
            status: Status::Finished,
            order: 1,
            vote: 0,
            metres: 910,
            score: 76543,
        },
        Rider {
            id: 2,
            colour: 3,
            name: "".into(),
            connected: false,
            status: Status::Riding,
            order: 0,
            vote: 0,
            metres: 431,
            score: 10343,
        },
    ];
    example(
        out,
        "Group",
        &g.encode(riders.iter()),
        &format!(
            r#"{{
  "type": "group",
  "key": "{}",
  "number": 751,
  "draw": 3453215678,
  "line": 7,
  "host": 1,
  "phase": "riding",
  "start": {},
  "until": {},
  "riders": [
    {{ "id": 1, "colour": 2, "name": "雪子", "connected": true, "status": "finished", "order": 1, "vote": 0, "metres": 910, "score": 76543 }},
    {{ "id": 2, "colour": 3, "name": "", "connected": false, "status": "riding", "order": 0, "vote": 0, "metres": 431, "score": 10343 }}
  ]
}}"#,
            hex(&g.key),
            g.start,
            g.until
        ),
    );
}

fn examples() -> String {
    let mut out = String::new();
    let heading = |out: &mut String, name: &str| _ = write!(out, "\n#### {name}\n");
    out.push_str("\n### From the page\n");
    for (name, messages) in from_page() {
        heading(&mut out, name);
        for (title, message) in messages {
            let bytes = message.encode();
            assert_eq!(FromPage::decode(&bytes).as_ref(), Ok(&message));
            example(&mut out, title, &bytes, &from_page_json(&message));
        }
    }
    out.push_str("\n### To the page\n");
    for (name, messages) in to_page() {
        heading(&mut out, name);
        for (title, message) in messages {
            let bytes = message.encode();
            assert_eq!(ToPage::decode(&bytes).as_ref(), Ok(&message));
            example(&mut out, title, &bytes, &to_page_json(&message));
        }
    }
    friends(&mut out);
    out.push('\n');
    out
}

#[test]
fn the_document_has_these_examples() {
    let file = concat!(env!("CARGO_MANIFEST_DIR"), "/PROTOCOL.md");
    let text = std::fs::read_to_string(file).unwrap();
    let (before, rest) = text.split_once(START).expect("PROTOCOL.md has lost the line where they start");
    let (written, after) = rest.split_once(END).expect("PROTOCOL.md has lost the line where they end");
    let right = examples();
    if std::env::var_os("UPDATE").is_some() {
        std::fs::write(file, [before, START, &right, END, after].concat()).unwrap();
    } else {
        // How it is laid out is up to `bun fmt`.
        let bare = |text: &str| text.split_whitespace().collect::<String>();
        let help = "the examples are out of date. UPDATE=1 cargo test --test examples writes them, and then bun fmt";
        assert!(bare(written) == bare(&right), "{help}");
    }
}

#[test]
fn a_rotation_is_packed_as_the_appendix_says() {
    // No turn at all: the first part is left out, and the other three are 0, which is 511.5 rounded up.
    assert_eq!(u32::from_le_bytes(rotation([1., 0., 0., 0.])), 512 << 20 | 512 << 10 | 512);
    // The sign flips so that the largest part is positive.
    assert_eq!(rotation([0.1, -0.9, 0.3, 0.3]), rotation([-0.1, 0.9, -0.3, -0.3]));
    assert_eq!(rotation([0.1, 0.9, 0.3, 0.3])[3] >> 6, 1);
}
