//! One page's connection, from the end of its handshake to its Close.
//!
//! Listening and speaking go on side by side. Neither is ever cancelled half-way through a message.

use crate::friends::Seat;
use crate::friends::wire::{Join, Turn};
use crate::limits::{Entry, Tokens};
use crate::nickname::nickname;
use crate::protocol::{Broken, Close, FromPage, ToPage, settle};
use crate::resort::{Event, Resort};
use crate::server::{Shared, unix};
use crate::world::Outbox;
use fastwebsockets::{Frame, OpCode, WebSocketError, WebSocketRead, WebSocketWrite};
use hyper::body::Bytes;
use std::convert::Infallible;
use std::future::pending;
use std::io::Cursor;
use std::net::IpAddr;
use std::pin::pin;
use std::sync::atomic::{AtomicUsize, Ordering::Relaxed};
use std::time::Duration;
use tokio::io::{AsyncRead, AsyncWrite, Chain, ReadHalf, WriteHalf};
use tokio::sync::{mpsc, oneshot};
use tokio::time::{Instant, timeout, timeout_at};

/// The longest message a page may send, in bytes.
const LONGEST: usize = 2048;
/// How many messages can wait for a page to read them. Fresh poses matter more than complete ones.
const QUEUE: usize = 4;
/// How long a page gets to answer a Close. One that reads slowly has a full socket to read first.
const GOODBYE: Duration = Duration::from_secs(2);
const SLOW_GOODBYE: Duration = Duration::from_secs(10);

/// What came after the handshake in the same packet, and then the stream, which is a socket or TLS on top of one.
pub type Read<S> = Chain<Cursor<Bytes>, ReadHalf<S>>;
pub type Halves<S> = (WebSocketRead<Read<S>>, WebSocketWrite<WriteHalf<S>>);

/// Why a connection ends.
#[derive(Clone, Copy)]
enum Why {
    Ours(Close),
    /// The page closed it, with this code.
    Page(u16),
    /// The socket is gone.
    Lost,
}

const BROKEN: Why = Why::Ours(Close::Broken);

/// What to say besides what the world has to say.
enum Answer {
    Pong(u32),
    /// The answer to a ping of WebSocket itself. Browsers never send one.
    Echo(Vec<u8>),
}

/// One of all the connections. Dropping it takes it off the count.
struct Counted<'a>(&'a AtomicUsize);

impl Drop for Counted<'_> {
    fn drop(&mut self) {
        self.0.fetch_sub(1, Relaxed);
    }
}

/// Look after one page until it is gone.
pub async fn serve<S: AsyncRead + AsyncWrite + Unpin>(
    (mut read, write): Halves<S>,
    address: IpAddr,
    resort: Option<&Resort>,
    shared: &Shared,
) {
    let before = shared.connections.fetch_add(1, Relaxed);
    let _counted = Counted(&shared.connections);
    let entry: Option<Entry> = shared.addresses.clone().enter(address);
    let full = entry.is_none() || before >= shared.settings.riders;

    // One more, because fastwebsockets refuses the length it is given.
    read.set_max_message_size(LONGEST + 1);
    read.set_auto_close(false);
    read.set_auto_pong(false);
    let (frames, queue) = mpsc::channel(QUEUE);
    let (close, slow) = oneshot::channel();
    let (answers, answered) = mpsc::channel(QUEUE);
    let (tell, told) = oneshot::channel();
    let (end, ended) = oneshot::channel();
    let began = Instant::now();
    let tokens = Tokens::new(shared.settings.messages, shared.settings.burst, 0);
    let listener = Listener { ws: read, pieces: None, tokens, began, answers, resort, shared };
    let mut talk = pin!(async {
        tokio::join!(
            listener.listen(full, Outbox { frames, close }, tell),
            speak(write, queue, answered, ended, resort, shared)
        )
    });
    let mut stop = shared.stop.clone();
    let why = tokio::select! {
        biased;
        why = told => why.unwrap_or(Why::Lost),
        Ok(close) = slow => Why::Ours(close),
        _ = stop.wait_for(|stop| *stop) => Why::Ours(Close::Restart),
        _ = &mut talk => Why::Lost,
    };
    let (code, patience) = match why {
        Why::Ours(Close::Slow) => (Close::Slow as u16, SLOW_GOODBYE),
        Why::Ours(close) => (close as u16, GOODBYE),
        Why::Page(code) => (code, GOODBYE),
        // This is the code that a page sees too when its socket goes away.
        Why::Lost => return shared.stats.closed(1006),
    };
    shared.stats.closed(code);
    let _ = end.send(code);
    let _ = timeout(patience, talk).await;
}

struct Listener<'a, S> {
    ws: WebSocketRead<Read<S>>,
    /// The start of a message that comes in pieces.
    pieces: Option<Vec<u8>>,
    tokens: Tokens,
    began: Instant,
    answers: mpsc::Sender<Answer>,
    resort: Option<&'a Resort>,
    shared: &'a Shared,
}

impl<S: AsyncRead + AsyncWrite + Unpin> Listener<'_, S> {
    /// Listen until the page has closed the connection or its socket is gone.
    async fn listen(mut self, full: bool, outbox: Outbox, tell: oneshot::Sender<Why>) {
        let Err(why) = self.ride(full, outbox).await;
        let _ = tell.send(why);
        // Closing a socket with something left to read would throw away the Close on its way out.
        while let Why::Ours(_) = why {
            match self.frame().await {
                Err(WebSocketError::UnexpectedEOF | WebSocketError::IoError(_)) => return,
                Ok(frame) if frame.opcode == OpCode::Close => return,
                Ok(_) => {}
                // Nothing after a broken frame can be read, and asking again would give the same error for ever.
                // The time for a goodbye runs out by itself.
                Err(_) => pending().await,
            }
        }
    }

    /// Everything from Hello until the rider leaves. If this is cancelled, the world has already let them go, or the
    /// server is stopping.
    async fn ride(&mut self, full: bool, outbox: Outbox) -> Result<Infallible, Why> {
        if full {
            return Err(Why::Ours(Close::Full));
        }
        let Some(resort) = self.resort else { return self.friends(outbox).await };
        let hello = timeout(self.shared.settings.hello_within, self.message()).await;
        let FromPage::Hello { colour, name } = hello.unwrap_or(Err(Why::Ours(Close::Quiet)))? else {
            return Err(BROKEN);
        };
        let name = if name.is_empty() { Ok(name) } else { nickname(&name) };
        let name = name.map_err(|_| Why::Ours(Close::Name))?.into();
        let (reply, id) = oneshot::channel();
        // Without an answer the resort's thread has ended, and the server with it.
        let _ = resort.events.send(Event::Join { name, colour, outbox, reply }).await;
        let id = id.await.map_err(|_| Why::Ours(Close::Restart))?.ok_or(Why::Ours(Close::Full))?;
        let end = self.follow(id, resort).await;
        let _ = resort.events.send(Event::Leave(id)).await;
        end
    }

    /// Pass on what the page of this rider sends.
    async fn follow(&mut self, id: u16, resort: &Resort) -> Result<Infallible, Why> {
        let bounds = resort.place.bounds;
        loop {
            let quiet = Instant::now() + self.shared.settings.quiet_after;
            let message = timeout_at(quiet, self.message()).await.unwrap_or(Err(Why::Ours(Close::Quiet)))?;
            let event = match message {
                FromPage::Hello { .. } => return Err(BROKEN),
                FromPage::Ping(number) => {
                    // A page that does not read its answers does not get more of them.
                    let _ = self.answers.try_send(Answer::Pong(number));
                    continue;
                }
                FromPage::Move(mut poses) => {
                    if !poses.iter().all(|pose| bounds.contains(pose.at)) {
                        continue;
                    }
                    let now = unix();
                    for pose in &mut poses {
                        pose.time = settle(pose.time, now);
                    }
                    Event::Move(id, poses)
                }
                FromPage::Chair { at, .. } if !bounds.contains(at) => continue,
                FromPage::Chair { lift, departed, at } => Event::Chair { id, lift, departed, at },
                FromPage::Dots(on) => Event::Dots(id, on),
            };
            resort.events.send(event).await.map_err(|_| Why::Ours(Close::Restart))?;
        }
    }

    async fn friends(&mut self, outbox: Outbox) -> Result<Infallible, Why> {
        let hello = timeout(self.shared.settings.hello_within, self.packet()).await;
        let join = Join::read(&hello.unwrap_or(Err(Why::Ours(Close::Quiet)))?).map_err(Why::Ours)?;
        let seat = self
            .shared
            .groups
            .lock()
            .unwrap()
            .join(join, outbox, unix(), self.shared.settings.riders)
            .map_err(Why::Ours)?;
        let end = self.follow_group(seat).await;
        self.shared.groups.lock().unwrap().leave(seat, unix(), end.is_ok());
        Err(end.err().unwrap_or(Why::Ours(Close::Normal)))
    }

    /// Only Leave gives up a place immediately. Closing a tab can be a short interruption.
    async fn follow_group(&mut self, seat: Seat) -> Result<(), Why> {
        let [rusutsu, hirafu] = self.shared.settings.resorts.each_ref().map(|p| p.bounds);
        loop {
            let packet = timeout(self.shared.settings.quiet_after, self.packet())
                .await
                .unwrap_or(Err(Why::Ours(Close::Quiet)))?;
            match packet.as_slice() {
                [0x19] => return Ok(()),
                [0x04, ..] => {
                    let Ok(FromPage::Ping(number)) = FromPage::decode(&packet) else { return Err(BROKEN) };
                    let _ = self.answers.try_send(Answer::Pong(number));
                }
                _ => {
                    let turn = Turn::read(&packet).map_err(Why::Ours)?;
                    self.shared.groups.lock().unwrap().play(seat, turn, unix(), rusutsu, hirafu);
                }
            }
        }
    }

    async fn message(&mut self) -> Result<FromPage, Why> {
        FromPage::decode(&self.packet().await?).map_err(|broken| match broken {
            Broken::Version => Why::Ours(Close::Version),
            Broken::Message => BROKEN,
        })
    }

    async fn frame(&mut self) -> Result<Frame<'_>, WebSocketError> {
        // With its own answers turned off, fastwebsockets has nothing to send from here.
        self.ws.read_frame(&mut |_| async { Ok::<_, WebSocketError>(()) }).await
    }

    /// The next whole message. fastwebsockets can join the pieces too, but without a limit to their sum.
    async fn packet(&mut self) -> Result<Vec<u8>, Why> {
        loop {
            let frame = self.frame().await.map_err(|error| match error {
                WebSocketError::UnexpectedEOF | WebSocketError::IoError(_) => Why::Lost,
                _ => BROKEN,
            })?;
            let (opcode, fin, payload) = (frame.opcode, frame.fin, Vec::from(frame.payload));
            // Pieces and pings count too, or there would be no limit to them.
            if !self.tokens.take(self.began.elapsed().as_millis() as u64) {
                return Err(BROKEN);
            }
            let whole = match (opcode, self.pieces.take()) {
                (OpCode::Close, _) => {
                    return Err(Why::Page(payload.first_chunk().map_or(1005, |code| u16::from_be_bytes(*code))));
                }
                (OpCode::Ping, pieces) => {
                    self.pieces = pieces;
                    let _ = self.answers.try_send(Answer::Echo(payload));
                    continue;
                }
                (OpCode::Pong, pieces) => {
                    self.pieces = pieces;
                    continue;
                }
                (OpCode::Binary, None) => payload,
                (OpCode::Continuation, Some(start)) if start.len() + payload.len() <= LONGEST => {
                    [start, payload].concat()
                }
                _ => return Err(BROKEN),
            };
            if fin {
                self.shared.stats.received(whole.len());
                return Ok(whole);
            }
            self.pieces = Some(whole);
        }
    }
}

/// Send what waits for a page, and at the end a Close with the code that comes through `ended`.
async fn speak<S: AsyncRead + AsyncWrite + Unpin>(
    mut ws: WebSocketWrite<WriteHalf<S>>,
    mut queue: mpsc::Receiver<Vec<u8>>,
    mut answered: mpsc::Receiver<Answer>,
    mut ended: oneshot::Receiver<u16>,
    resort: Option<&Resort>,
    shared: &Shared,
) {
    // Its vectored write does not stop when a socket takes nothing more.
    ws.set_writev(false);
    let code = loop {
        let bytes = tokio::select! {
            biased;
            code = &mut ended => break code,
            Some(answer) = answered.recv() => match answer {
                Answer::Echo(payload) => {
                    if send(&mut ws, Frame::pong(payload.into())).await.is_err() {
                        return;
                    }
                    continue;
                }
                // The page sets its clock by this, so read ours at the last moment.
                Answer::Pong(number) => {
                    let riders = resort.map_or(0, |r| u16::try_from(r.riders.load(Relaxed)).unwrap_or(u16::MAX));
                    ToPage::Pong { number, unix: unix(), riders }.encode()
                }
            },
            Some(bytes) = queue.recv() => bytes,
        };
        let length = bytes.len();
        if send(&mut ws, Frame::binary(bytes.into())).await.is_err() {
            return;
        }
        shared.stats.sent(length);
    };
    // No code means that the page got no farther than being lost. 1005 and 1006 may not be sent.
    let close = match code {
        Ok(code @ (1000..=1003 | 1007..=1014 | 3000..=4999)) => Frame::close(code, b""),
        Ok(_) => Frame::close_raw(Vec::new().into()),
        Err(_) => return,
    };
    let _ = send(&mut ws, close).await;
}

/// TLS keeps what it is given until it is told to send it, so a message is only gone after a flush.
async fn send<W: AsyncWrite + Unpin>(ws: &mut WebSocketWrite<W>, frame: Frame<'_>) -> Result<(), WebSocketError> {
    ws.write_frame(frame).await?;
    ws.flush().await
}
