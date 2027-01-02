use super::*;
use crate::protocol::{BODY, Pos};
use tokio::sync::{mpsc, oneshot};

const NOW: u64 = 1_798_416_000_123;
type Inbox = mpsc::Receiver<Vec<u8>>;

fn join(group: Key, id: u8) -> Join {
    Join { group, ticket: [id; 16], name: "Fuji".into(), colour: 3, build: [7; 6], line: 1 }
}

fn socket() -> (Outbox, Inbox) {
    let (frames, inbox) = mpsc::channel(24);
    let (close, _) = oneshot::channel();
    (Outbox { frames, close }, inbox)
}

fn enter(groups: &mut Groups, key: Key, id: u8) -> (Seat, Inbox) {
    let (out, mut input) = socket();
    let seat = groups.join(join(key, id), out, NOW, 50).unwrap();
    assert!(matches!(ToPage::decode(&input.try_recv().unwrap()), Ok(ToPage::Welcome { .. })));
    (seat, input)
}

fn play(groups: &mut Groups, seat: Seat, number: u32, at: u64, action: Action) {
    let [a, b] = crate::settings::Settings::read(|_| None).unwrap().resorts.map(|r| r.bounds);
    groups.play(seat, Turn { number, action }, at, a, b);
}

fn start(groups: &mut Groups, host: Seat, friend: Seat) {
    play(groups, host, 1, NOW, Action::Ready(true));
    play(groups, friend, 1, NOW, Action::Ready(true));
    play(groups, host, 1, NOW, Action::Start);
    assert_eq!(groups.rooms[&host.group].group.phase, Phase::Riding);
}

#[test]
fn the_binary_messages_have_strict_limits() {
    let bytes = join(NEW, 1).encode();
    assert_eq!(Join::read(&bytes).unwrap().ticket, [1; 16]);
    for n in 0..bytes.len() {
        assert_eq!(Join::read(&bytes[..n]).err(), Some(Close::Broken))
    }
    let mut broken = bytes.clone();
    broken[41] += 1;
    assert_eq!(Join::read(&broken).err(), Some(Close::Version));
    let mut too_far = bytes;
    too_far[1] = LINES;
    assert_eq!(Join::read(&too_far).err(), Some(Close::Broken));
    assert_eq!(Join::read(&join(NEW, 0).encode()).err(), Some(Close::Broken));
    let mut bad = join(NEW, 2);
    bad.name = "an\nunwanted name".into();
    assert_eq!(Join::read(&bad.encode()).err(), Some(Close::Name));
    for action in [
        Action::Ready(true),
        Action::Ready(false),
        Action::Pick(31),
        Action::Start,
        Action::Progress { metres: 580, score: 10548 },
        Action::Finish(40807),
        Action::Out,
        Action::Vote(1),
        Action::Vote(2),
        Action::Move(vec![pose(3)]),
    ] {
        let turn = Turn { number: 34567, action };
        let mut bytes = turn.encode();
        assert_eq!(Turn::read(&bytes), Ok(turn));
        for n in 0..bytes.len() {
            assert_eq!(Turn::read(&bytes[..n]), Err(Close::Broken))
        }
        bytes.push(0);
        assert_eq!(Turn::read(&bytes), Err(Close::Broken));
    }
    for (tag, value) in [(0x11, 2), (0x12, LINES), (0x17, 0), (0x17, 3), (0x18, 1), (0x19, 0)] {
        assert_eq!(Turn::read(&[tag, 1, 0, 0, 0, value]), Err(Close::Broken))
    }
}

#[test]
fn six_different_jackets_and_a_reserved_place() {
    let mut g = Groups::default();
    let (a, _a) = enter(&mut g, NEW, 1);
    let key = a.group;
    let rest = (2..=6).map(|id| enter(&mut g, key, id)).collect::<Vec<_>>();
    let room = &g.rooms[&key];
    assert_ne!(key, NEW);
    assert_eq!(room.people.iter().map(|p| p.rider.colour).collect::<Vec<_>>(), [3, 4, 5, 6, 7, 8]);
    assert_eq!(g.join(join(key, 7), socket().0, NOW, 50).err(), Some(Close::Six));
    assert_eq!(g.join(join(key, 2), socket().0, NOW, 50).err(), Some(Close::Already));
    assert_eq!(g.join(join(NEW, 3), socket().0, NOW, 1).err(), Some(Close::Full));
    let mut other = join(key, 2);
    other.build[2] += 1;
    assert_eq!(g.join(other, socket().0, NOW, 50).err(), Some(Close::Version));
    play(&mut g, a, 1, NOW, Action::Ready(true));
    g.tick(NOW);
    g.leave(a, NOW, false);
    assert_eq!(g.rooms[&key].group.host, 2);
    assert!(g.rooms[&key].dirty);
    assert_eq!(g.join(join(key, 7), socket().0, NOW + REJOIN - 1, 50).err(), Some(Close::Six));
    let (out, mut inbox) = socket();
    let back = g.join(join(key, 1), out, NOW + REJOIN - 1, 50).unwrap();
    assert!(matches!(ToPage::decode(&inbox.try_recv().unwrap()), Ok(ToPage::Welcome { id: 1, .. })));
    assert_eq!(g.rooms[&key].people[0].rider.status, Status::Waiting);
    assert_eq!(g.rooms[&key].group.host, 2);
    g.leave(back, NOW + REJOIN, true);
    assert_eq!(g.rooms[&key].online(), 5);
    for (seat, _inbox) in rest {
        g.leave(seat, NOW + REJOIN, false);
    }
    assert_eq!(g.join(join(key, 8), socket().0, NOW + REJOIN * 2, 50).err(), Some(Close::Expired));
    g.tick(NOW + REJOIN * 2);
    assert!(g.rooms.is_empty());
}

#[test]
fn an_old_connection_cannot_take_a_reconnected_rider_off_the_mountain() {
    let mut g = Groups::default();
    let (a, old) = enter(&mut g, NEW, 1);
    drop(old);
    let (b, _new) = enter(&mut g, a.group, 1);
    g.leave(a, NOW, true);
    play(&mut g, a, 1, NOW, Action::Ready(true));
    assert_eq!(g.rooms[&b.group].online(), 1);
    assert_eq!(g.rooms[&b.group].people[0].rider.status, Status::Waiting)
}

#[test]
fn only_the_host_can_pick_and_everybody_has_to_be_ready_for_this_line() {
    let mut g = Groups::default();
    let (a, _a) = enter(&mut g, NEW, 1);
    play(&mut g, a, 1, NOW, Action::Ready(true));
    play(&mut g, a, 1, NOW, Action::Start);
    let (b, _b) = enter(&mut g, a.group, 2);
    play(&mut g, a, 1, NOW, Action::Start);
    play(&mut g, b, 1, NOW, Action::Pick(22));
    play(&mut g, b, 1, NOW, Action::Ready(true));
    play(&mut g, b, 1, NOW, Action::Start);
    let group = &g.rooms[&a.group].group;
    assert_eq!((group.phase, group.line, group.number), (Phase::Waiting, 1, 1));
    play(&mut g, a, 1, NOW, Action::Pick(19));
    play(&mut g, b, 1, NOW, Action::Ready(true));
    play(&mut g, a, 2, NOW, Action::Ready(true));
    play(&mut g, a, 2, NOW, Action::Start);
    assert_eq!(g.rooms[&a.group].group.phase, Phase::Waiting);
    play(&mut g, b, 2, NOW, Action::Ready(true));
    play(&mut g, a, 2, NOW, Action::Start);
    let (c, _c) = enter(&mut g, a.group, 3);
    play(&mut g, c, 2, NOW + COUNT + GAP, Action::Finish(50000));
    let room = &g.rooms[&a.group];
    assert_eq!((room.group.phase, room.group.start, room.group.line), (Phase::Riding, NOW + COUNT, 19));
    assert_eq!((room.people[0].rider.order, room.people[1].rider.order), (1, 0));
    assert_eq!(room.people[2].rider.status, Status::Next);
}

fn pose(x: i32) -> Pose {
    Pose { time: low(NOW + COUNT + GAP), flags: 0, at: Pos { x: x * 256, ..Pos::default() }, body: [13; BODY] }
}

#[test]
fn no_self_no_strangers_no_pose_from_another_resort_or_from_before_the_start() {
    let mut g = Groups::default();
    let (a, mut a_in) = enter(&mut g, NEW, 1);
    let (b, mut b_in) = enter(&mut g, a.group, 2);
    let (_c, mut c_in) = enter(&mut g, NEW, 3);
    start(&mut g, a, b);
    let go = NOW + COUNT + GAP;
    play(&mut g, a, 1, go - 1, Action::Move(vec![pose(800)]));
    play(&mut g, a, 1, go, Action::Move(vec![pose(1924)]));
    play(&mut g, a, 1, go, Action::Move(vec![pose(-40)]));
    g.tick(go);
    for inbox in [&mut a_in, &mut b_in, &mut c_in] {
        assert_eq!(inbox.try_recv().unwrap()[0], 0x90)
    }
    let view = |inbox: &mut Inbox| {
        let ToPage::Frame(f) = ToPage::decode(&inbox.try_recv().unwrap()).unwrap() else { panic!("no frame") };
        f
    };
    let us = view(&mut a_in);
    let them = view(&mut b_in);
    assert_eq!(us.new[0].id, 2);
    assert!(us.moves.is_empty());
    assert_eq!(them.new[0].id, 1);
    assert_eq!(them.moves.len(), 1);
    assert_eq!(them.moves[0].at, pose(-40).at);
    assert!(c_in.try_recv().is_err());
    g.leave(a, go + 1, false);
    g.tick(go + 100);
    assert_eq!(b_in.try_recv().unwrap()[0], 0x90);
    assert_eq!(view(&mut b_in).gone, [1]);
}

#[test]
fn one_minute_to_finish_then_the_votes_decide_the_next_line() {
    let mut g = Groups::default();
    let (a, _a) = enter(&mut g, NEW, 1);
    let (b, _b) = enter(&mut g, a.group, 2);
    start(&mut g, a, b);
    let seed = g.rooms[&a.group].group.draw;
    let go = NOW + COUNT + GAP;
    play(&mut g, a, 1, go - 1, Action::Finish(876));
    assert_eq!(g.rooms[&a.group].people[0].rider.status, Status::Riding);
    play(&mut g, b, 1, go, Action::Progress { metres: 953, score: 2000 });
    play(&mut g, a, 1, go, Action::Finish(3200));
    play(&mut g, a, 1, go + 10, Action::Finish(9999));
    g.tick(go + FINISH - 1);
    let r = &g.rooms[&a.group];
    assert_eq!(r.group.phase, Phase::Riding);
    assert_eq!(r.people[0].rider.score, 3200);
    assert_eq!(r.people[1].rider.metres, 953);
    let now = go + FINISH;
    g.tick(now);
    assert_eq!(g.rooms[&a.group].group.phase, Phase::Results);
    assert_eq!(g.rooms[&a.group].people[1].rider.status, Status::Out);
    play(&mut g, b, 1, now, Action::Vote(1));
    g.tick(now + VOTE - 1);
    assert_eq!(g.rooms[&a.group].group.phase, Phase::Results);
    g.tick(now + VOTE);
    let r = &g.rooms[&a.group];
    assert_eq!((r.group.line, r.group.draw, r.group.number), (1, seed, 2));
    play(&mut g, a, 2, now + VOTE, Action::Ready(true));
    play(&mut g, b, 2, now + VOTE, Action::Ready(true));
    play(&mut g, a, 2, now + VOTE, Action::Start);
    let r = &g.rooms[&a.group];
    assert_eq!((r.people[0].rider.order, r.people[1].rider.order), (1, 0));
    play(&mut g, a, 2, now + VOTE + COUNT + GAP, Action::Out);
    play(&mut g, b, 2, now + VOTE + COUNT + GAP, Action::Finish(6043));
    g.tick(now + VOTE + COUNT + GAP);
    play(&mut g, a, 2, now + VOTE + COUNT + GAP, Action::Vote(1));
    play(&mut g, b, 2, now + VOTE + COUNT + GAP, Action::Vote(2));
    g.tick(now + VOTE + COUNT + GAP + 1);
    assert_ne!(g.rooms[&a.group].group.line, 1);
}

#[test]
fn if_nobody_finishes_the_group_can_still_ride_again() {
    let mut g = Groups::default();
    let (a, _a) = enter(&mut g, NEW, 1);
    let (b, _b) = enter(&mut g, a.group, 2);
    start(&mut g, a, b);
    g.tick(NOW + COUNT + RIDE);
    let r = &g.rooms[&a.group];
    assert_eq!(r.group.phase, Phase::Results);
    assert!(r.people.iter().all(|p| p.rider.status == Status::Out));
}

#[test]
fn a_phone_that_stops_reading_does_not_block_the_group() {
    let mut g = Groups::default();
    let (a, mut a_in) = enter(&mut g, NEW, 1);
    let (frames, _inbox) = mpsc::channel(1);
    let (close, mut reason) = oneshot::channel();
    let b = g.join(join(a.group, 2), Outbox { frames, close }, NOW, 50).unwrap();
    start(&mut g, a, b);
    g.tick(NOW);
    g.tick(NOW + TOO_SLOW - 1);
    assert_eq!(g.rooms[&a.group].online(), 2);
    g.tick(NOW + TOO_SLOW);
    assert_eq!(reason.try_recv(), Ok(Close::Slow));
    assert_eq!(g.rooms[&a.group].online(), 1);
    assert_eq!(a_in.try_recv().unwrap()[0], 0x90);
}

#[test]
fn another_run_sends_the_friends_again() {
    let mut g = Groups::default();
    let (a, mut a_in) = enter(&mut g, NEW, 1);
    let (b, _b) = enter(&mut g, a.group, 2);
    start(&mut g, a, b);
    g.tick(NOW);
    let go = NOW + COUNT + GAP;
    for seat in [a, b] {
        play(&mut g, seat, 1, go, Action::Finish(4000))
    }
    g.tick(go);
    for seat in [a, b] {
        play(&mut g, seat, 1, go + 500, Action::Vote(1))
    }
    g.tick(go + 500);
    for seat in [a, b] {
        play(&mut g, seat, 2, go + 600, Action::Ready(true))
    }
    play(&mut g, a, 2, go + 600, Action::Start);
    g.tick(go + 600);
    let mut count = 0;
    while let Ok(packet) = a_in.try_recv() {
        if let Ok(ToPage::Frame(f)) = ToPage::decode(&packet) {
            count += f.new.len()
        }
    }
    assert_eq!(count, 2);
}
