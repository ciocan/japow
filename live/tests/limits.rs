//! How much one page and one address may ask for, and when the line counts as busy.

use japow_live::limits::{Addresses, Line, Tokens};
use japow_live::settings::Settings;
use std::net::IpAddr;
use std::sync::Arc;

fn ip(text: &str) -> IpAddr {
    text.parse().unwrap()
}

#[test]
fn a_page_may_send_20_a_second_after_a_burst_of_40() {
    let mut tokens = Tokens::new(20, 40, 0);
    assert!((0..40).all(|_| tokens.take(0)));
    assert!(!tokens.take(0));
    assert!(!tokens.take(49));
    assert!(tokens.take(50));
    // 20 a second for a minute is fine, and one more each second is not.
    let mut tokens = Tokens::new(20, 40, 0);
    assert!((0..1200).all(|i| tokens.take(i * 50)));
    let mut tokens = Tokens::new(20, 40, 0);
    let taken = (0..1260).filter(|i| tokens.take(i * 1000 / 21)).count();
    assert!((1235..1245).contains(&taken), "{taken}");
    // Time off does not save up more than the burst.
    let mut tokens = Tokens::new(20, 40, 0);
    assert_eq!((0..100).filter(|_| tokens.take(1_000_000)).count(), 40);
}

#[test]
fn connections_are_counted_by_ipv4_address_or_ipv6_64() {
    let addresses = Arc::new(Addresses::new(2, vec![ip("192.0.2.9")]));
    let enter = |text| addresses.clone().enter(ip(text));
    let (one, two) = (enter("192.0.2.1"), enter("192.0.2.1"));
    assert!(one.is_some() && two.is_some());
    assert!(enter("192.0.2.1").is_none());
    assert!(enter("::ffff:192.0.2.1").is_none()); // the same address, written as IPv6
    assert!(enter("192.0.2.2").is_some());
    drop(one);
    assert!(enter("192.0.2.1").is_some());

    let (_one, _two) = (enter("2001:db8:0:1::1"), enter("2001:db8:0:1:ffff::2"));
    assert!(enter("2001:db8:0:1::3").is_none());
    assert!(enter("2001:db8:0:2::1").is_some());

    let many: Vec<_> = (0..50).map(|_| enter("192.0.2.9")).collect();
    assert!(many.iter().all(Option::is_some));
    drop((many, two, _one, _two));
    assert_eq!(addresses.len(), 0); // nothing is remembered about those who left
}

#[test]
fn the_line_is_busy_above_700_and_calm_again_below_600() {
    let mut line = Line::new(700, 600);
    // A second of 1 Mbit/s with no messages is 125,000 bytes.
    let mut second = |mbit: u64| line.second(mbit * 125_000, 0, 1.);
    let seen = [500, 700, 701, 650, 600, 599, 650, 701].map(&mut second);
    assert_eq!(seen, [false, false, true, true, true, false, false, true]);
    // Headers count too: 116 bytes for each message.
    let mut line = Line::new(1, 1);
    assert!(!line.second(0, 1077, 1.));
    assert!(line.second(0, 1078, 1.));
}

#[test]
fn settings_have_defaults_and_can_be_changed() {
    let read = |vars: &'static [(&str, &str)]| {
        Settings::read(|name| vars.iter().find(|(n, _)| *n == name).map(|(_, value)| value.to_string()))
    };
    let normal = read(&[]).unwrap();
    assert_eq!(normal.listen, "127.0.0.1:9410".parse().unwrap());
    assert_eq!(normal.origins, ["https://japow.run", "http://localhost:4173"]);
    assert_eq!((normal.riders, normal.per_address), (5000, 20));
    let [rusutsu, hirafu] = &normal.resorts;
    assert_eq!((rusutsu.name, hirafu.name), ("rusutsu", "hirafu"));
    assert_eq!((rusutsu.bounds.min.x, rusutsu.bounds.max.z), (-3640 * 256, 1000 * 256));
    assert_eq!((hirafu.bounds.min.z, hirafu.bounds.max.y), (-1550 * 256, 3000 * 256));

    let changed = read(&[
        ("LIVE_LISTEN", "[::1]:80"),
        ("LIVE_ORIGINS", "https://a.example, https://b.example"),
        ("LIVE_BOUNDS_HIRAFU", "-1 2 -3 4 -5 6"),
        ("LIVE_UNLIMITED", "192.0.2.1,2001:db8::1"),
    ])
    .unwrap();
    assert_eq!(changed.origins, ["https://a.example", "https://b.example"]);
    assert_eq!((changed.resorts[1].bounds.min.x, changed.resorts[1].bounds.max.z), (-256, 6 * 256));
    assert_eq!(changed.unlimited.len(), 2);

    for (name, value) in [
        ("LIVE_RIDERS", "many"),
        ("LIVE_RIDERS", "70000"),
        ("LIVE_LISTEN", "nowhere"),
        ("LIVE_BOUNDS_RUSUTSU", "1 2 3"),
        ("LIVE_BOUNDS_RUSUTSU", "2 1 0 1 0 1"),
        ("LIVE_BOUNDS_RUSUTSU", "0 40000 0 1 0 1"),
        ("LIVE_CALM_MBIT", "800"),
        ("LIVE_CERT", "cert.pem"),
    ] {
        let error = Settings::read(|n| (n == name).then(|| value.to_string())).unwrap_err();
        assert!(error.contains(name), "{error}");
    }
}
