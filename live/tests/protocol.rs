//! Every message, there and back, and everything that must be refused.

use japow_live::protocol::*;
use rand::{RngExt, SeedableRng, rngs::SmallRng};

const ENDS: [i32; 7] = [-8_388_608, -8_388_607, -257, -1, 0, 1, 8_388_607];

fn pose(rng: &mut SmallRng) -> Pose {
    Pose {
        time: rng.random(),
        flags: rng.random_range(0..8),
        at: Pos {
            x: ENDS[rng.random_range(0..7)],
            y: rng.random_range(-8_388_608..=8_388_607),
            z: ENDS[rng.random_range(0..7)],
        },
        body: std::array::from_fn(|_| rng.random()),
    }
}

fn from_page(rng: &mut SmallRng) -> Vec<FromPage> {
    let mut all = vec![
        FromPage::Hello { colour: 0, name: String::new() },
        FromPage::Hello { colour: 15, name: "雪の子".into() },
        FromPage::Hello { colour: 7, name: "x".repeat(64) },
        FromPage::Ping(0),
        FromPage::Ping(u32::MAX),
        FromPage::Dots(true),
        FromPage::Dots(false),
    ];
    for x in ENDS {
        all.push(FromPage::Chair { lift: rng.random(), departed: rng.random(), at: Pos { x, y: -x - 1, z: x } });
    }
    for count in 1..=4 {
        all.push(FromPage::Move((0..count).map(|_| pose(rng)).collect()));
    }
    all
}

fn to_page(rng: &mut SmallRng) -> Vec<ToPage> {
    let moved = |rng: &mut SmallRng| {
        let Pose { flags, at, body, .. } = pose(rng);
        Moved { id: rng.random(), age: rng.random(), flags, at, body }
    };
    vec![
        ToPage::Welcome { version: 1, id: 65_535, unix: u64::MAX, riders: 5000 },
        ToPage::Pong { number: 7, unix: 1_798_329_600_000, riders: 0 },
        ToPage::Dots(vec![]),
        ToPage::Dots(vec![(i16::MIN, i16::MAX), (-1, 0)]),
        ToPage::Frame(Frame { time: 5, ..Frame::default() }),
        ToPage::Frame(Frame {
            time: u32::MAX,
            gone: vec![0, 1, 65_535],
            new: vec![
                Newcomer { id: 3, colour: 15, name: "Łukasz".into() },
                Newcomer { id: 4, colour: 0, name: "".into() },
            ],
            moves: (0..66).map(|_| moved(rng)).collect(),
            chairs: vec![Seated { id: 9, lift: 17, seat: 255, departed: u32::MAX }],
        }),
    ]
}

#[test]
fn every_message_comes_back_the_same() {
    let rng = &mut SmallRng::seed_from_u64(1);
    for message in from_page(rng) {
        assert_eq!(FromPage::decode(&message.encode()), Ok(message));
    }
    for message in to_page(rng) {
        assert_eq!(ToPage::decode(&message.encode()), Ok(message));
    }
}

#[test]
fn the_bytes_are_the_ones_in_the_table() {
    let hello = FromPage::Hello { colour: 5, name: "Yuki".into() };
    assert_eq!(hello.encode(), b"\x01\x01\x05\x04Yuki");
    let chair = FromPage::Chair { lift: 3, departed: 0x0102_0304, at: Pos { x: -1, y: 256, z: -8_388_608 } };
    assert_eq!(chair.encode(), [0x03, 3, 4, 3, 2, 1, 0xff, 0xff, 0xff, 0x00, 0x01, 0x00, 0x00, 0x00, 0x80]);
    let one = FromPage::Move(vec![pose(&mut SmallRng::seed_from_u64(2))]);
    assert_eq!(one.encode().len(), 2 + 94);
    let welcome = ToPage::Welcome { version: 1, id: 0x0201, unix: 0x0a, riders: 0x0403 };
    assert_eq!(welcome.encode(), [0x81, 1, 1, 2, 10, 0, 0, 0, 0, 0, 0, 0, 3, 4]);
    // A rider's pose costs 94 bytes in a Frame too. The line is planned on this number.
    let frame = |moves| ToPage::Frame(Frame { moves, ..Frame::default() }).encode().len();
    let moved = Moved { id: 1, age: 0, flags: 0, at: Pos::default(), body: [0; 80] };
    assert_eq!(frame(vec![moved.clone(), moved]) - frame(vec![]), 2 * 94);
}

#[test]
fn a_message_of_the_wrong_length_is_refused() {
    let rng = &mut SmallRng::seed_from_u64(3);
    for message in from_page(rng) {
        let bytes = message.encode();
        for end in 0..bytes.len() {
            assert!(FromPage::decode(&bytes[..end]).is_err(), "{message:?} cut to {end}");
        }
        assert!(FromPage::decode(&[&bytes[..], &[0]].concat()).is_err(), "{message:?} with a byte more");
    }
    for message in to_page(rng) {
        let bytes = message.encode();
        for end in 0..bytes.len() {
            assert!(ToPage::decode(&bytes[..end]).is_err());
        }
        assert!(ToPage::decode(&[&bytes[..], &[0]].concat()).is_err());
    }
}

#[test]
fn values_outside_the_table_are_refused() {
    let mut one = FromPage::Move(vec![pose(&mut SmallRng::seed_from_u64(4))]).encode();
    one[6] = 0b1000; // a flag that does not exist
    let five = [&[0x02, 5][..], &[0; 5 * 94]].concat();
    let long = [&[0x01, 1, 0, 65][..], &[b'x'; 65]].concat();
    let bad: [&[u8]; 11] = [
        &[],
        &[0x00],
        &[0x06],
        &[0x81],
        &[0x01, 1, 16, 0],            // colour
        &[0x01, 1, 0, 2, 0xc3, 0x28], // not UTF-8
        &long,
        &[0x02, 0],
        &five,
        &one,
        &[0x05, 2],
    ];
    for bytes in bad {
        assert_eq!(FromPage::decode(bytes), Err(Broken::Message), "{bytes:02x?}");
    }
}

#[test]
fn another_version_is_told_apart_from_a_broken_message() {
    // Another version may have other fields after the number, so nothing else is read.
    for bytes in [&[0x01, 2][..], &[0x01, 0, 99, 200], &[0x01, 255, 0, 0]] {
        assert_eq!(FromPage::decode(bytes), Err(Broken::Version));
    }
    assert_eq!(FromPage::decode(&[0x01]), Err(Broken::Message));
}

#[test]
fn random_bytes_never_panic() {
    let rng = &mut SmallRng::seed_from_u64(5);
    let real: Vec<Vec<u8>> =
        from_page(rng).iter().map(FromPage::encode).chain(to_page(rng).iter().map(ToPage::encode)).collect();
    for round in 0..200_000 {
        let mut bytes: Vec<u8> = if round % 2 == 0 {
            (0..rng.random_range(0..600)).map(|_| rng.random()).collect()
        } else {
            // A real message with a few bytes changed gets further in.
            let mut bytes = real[rng.random_range(0..real.len())].clone();
            for _ in 0..rng.random_range(1..4) {
                let at = rng.random_range(0..bytes.len());
                bytes[at] = rng.random();
            }
            bytes
        };
        if round % 4 == 0 && !bytes.is_empty() {
            bytes[0] = [1, 2, 3, 4, 5, 0x81, 0x82, 0x83, 0x84][rng.random_range(0..9)];
        }
        // What is accepted must be written back the same.
        if let Ok(message) = FromPage::decode(&bytes) {
            assert_eq!(message.encode(), bytes);
        }
        if let Ok(message) = ToPage::decode(&bytes) {
            assert_eq!(message.encode(), bytes);
        }
    }
}

#[test]
fn times_compare_across_the_wrap() {
    assert_eq!(since(5, 3), 2);
    assert_eq!(since(3, 5), -2);
    assert_eq!(since(1, u32::MAX), 2);
    assert_eq!(since(u32::MAX, 1), -2);
    let wrap = 1_u64 << 32;
    for now in [wrap * 418 - 3, wrap * 418, wrap * 418 + 3, 1_798_329_600_123] {
        for off in [-2000, -4, 0, 4, 2000] {
            let then = now.checked_add_signed(off).unwrap();
            assert_eq!(whole_time(low(then), now), then);
        }
    }
}

#[test]
fn an_age_is_held_to_what_fits() {
    assert_eq!(age(1000, 900), 100);
    assert_eq!(age(900, 1000), -100);
    assert_eq!(age(50, u32::MAX - 49), 100);
    assert_eq!(age(100_000, 0), i16::MAX);
    assert_eq!(age(0, 100_000), i16::MIN);
}

#[test]
fn a_time_far_from_the_server_becomes_the_time_it_arrived() {
    let now = (1_u64 << 32) + 500; // just after a wrap
    for off in [-2000, -1, 0, 1, 2000] {
        let time = low(now.checked_add_signed(off).unwrap());
        assert_eq!(settle(time, now), time);
    }
    for off in [-2001, 2001, 86_400_000] {
        let time = low(now.checked_add_signed(off).unwrap());
        assert_eq!(settle(time, now), low(now));
    }
}

#[test]
fn metres_are_rounded_to_the_nearest() {
    assert_eq!([0, 127, 128, 256, -128, -129, -256].map(whole_metres), [0, 0, 1, 1, 0, -1, -1]);
    assert_eq!([8_388_607, -8_388_608].map(whole_metres), [i16::MAX, i16::MIN]);
}
