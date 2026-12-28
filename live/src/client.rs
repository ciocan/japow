//! A page's side of the connection, for the load test and the tests.

use fastwebsockets::handshake;
use fastwebsockets::{Frame, OpCode, WebSocketError, WebSocketRead, WebSocketWrite};
use http_body_util::{BodyExt, Empty, Full};
use hyper::body::Bytes;
use hyper::header::{CONNECTION, HOST, ORIGIN, UPGRADE};
use hyper::upgrade::Upgraded;
use hyper::{Request, Uri};
use hyper_util::rt::{TokioExecutor, TokioIo};
use std::net::SocketAddr;
use std::path::Path;
use std::sync::Arc;
use tokio::io::{AsyncRead, AsyncWrite, ReadHalf, WriteHalf};
use tokio::net::{TcpSocket, TcpStream, lookup_host};
use tokio_rustls::TlsConnector;
use tokio_rustls::rustls::crypto::aws_lc_rs::default_provider;
use tokio_rustls::rustls::pki_types::pem::PemObject;
use tokio_rustls::rustls::pki_types::{CertificateDer, ServerName};
use tokio_rustls::rustls::{ClientConfig, RootCertStore};

pub type Error = Box<dyn std::error::Error + Send + Sync>;

trait Stream: AsyncRead + AsyncWrite + Send + Unpin {}
impl<T: AsyncRead + AsyncWrite + Send + Unpin> Stream for T {}

type Socket = TokioIo<Upgraded>;

/// How to connect.
#[derive(Clone, Default)]
pub struct Dial {
    pub origin: String,
    pub headers: Vec<(&'static str, String)>,
    /// How much the system may hold for a page that does not read, in bytes.
    pub receive_buffer: Option<u32>,
    pub tls: Option<Arc<ClientConfig>>,
}

pub struct Reader(WebSocketRead<ReadHalf<Socket>>);
pub struct Writer(WebSocketWrite<WriteHalf<Socket>>);

/// TLS with the roots that browsers know, and one more from a file for a server with its own.
pub fn tls(root: Option<&Path>) -> Result<Arc<ClientConfig>, Error> {
    let mut roots = RootCertStore { roots: webpki_roots::TLS_SERVER_ROOTS.to_vec() };
    if let Some(file) = root {
        roots.add(CertificateDer::from_pem_file(file)?)?;
    }
    let config =
        ClientConfig::builder_with_provider(Arc::new(default_provider())).with_safe_default_protocol_versions()?;
    Ok(Arc::new(config.with_root_certificates(roots).with_no_client_auth()))
}

fn request(url: &Uri, dial: &Dial, upgrade: bool) -> Result<Request<Empty<Bytes>>, Error> {
    let host = url.authority().ok_or("the address has no host")?.as_str();
    let mut request = Request::get(url.path()).header(HOST, host);
    if upgrade {
        request = request
            .header(UPGRADE, "websocket")
            .header(CONNECTION, "Upgrade")
            .header("Sec-WebSocket-Key", handshake::generate_key())
            .header("Sec-WebSocket-Version", "13");
    }
    if !dial.origin.is_empty() {
        request = request.header(ORIGIN, &dial.origin);
    }
    for (name, value) in &dial.headers {
        request = request.header(*name, value);
    }
    Ok(request.body(Empty::new())?)
}

async fn open(url: &Uri, dial: &Dial) -> Result<Box<dyn Stream>, Error> {
    let host = url.host().ok_or("the address has no host")?.trim_matches(['[', ']']);
    let secure = url.scheme_str() == Some("wss");
    let port = url.port_u16().unwrap_or(if secure { 443 } else { 80 });
    let address = lookup_host((host, port)).await?.next().ok_or("the host has no address")?;
    let socket = if address.is_ipv4() { TcpSocket::new_v4()? } else { TcpSocket::new_v6()? };
    if let Some(size) = dial.receive_buffer {
        socket.set_recv_buffer_size(size)?;
    }
    let stream = socket.connect(address).await?;
    stream.set_nodelay(true)?;
    if !secure {
        return Ok(Box::new(stream));
    }
    let config = dial.tls.clone().ok_or("wss needs the settings for TLS")?;
    let name = ServerName::try_from(host.to_owned())?;
    Ok(Box::new(TlsConnector::from(config).connect(name, stream).await?))
}

/// Connect to a `ws://` or `wss://` address.
pub async fn connect(url: &str, dial: &Dial) -> Result<(Reader, Writer), Error> {
    let url: Uri = url.parse()?;
    let stream = open(&url, dial).await?;
    let (mut ws, _) = handshake::client(&TokioExecutor::new(), request(&url, dial, true)?, stream).await?;
    ws.set_auto_close(false);
    ws.set_auto_pong(false);
    ws.set_writev(false);
    let (read, write) = ws.split(tokio::io::split);
    Ok((Reader(read), Writer(write)))
}

/// The status of the answer to a handshake, or to a plain request.
pub async fn status(url: &str, dial: &Dial, upgrade: bool) -> Result<u16, Error> {
    let url: Uri = url.parse()?;
    let stream = open(&url, dial).await?;
    let (mut sender, connection) = hyper::client::conn::http1::handshake(TokioIo::new(stream)).await?;
    tokio::spawn(connection.with_upgrades());
    Ok(sender.send_request(request(&url, dial, upgrade)?).await?.status().as_u16())
}

/// Read a page of the second port.
pub async fn get(address: SocketAddr, path: &str) -> Result<(u16, String), Error> {
    let stream = TcpStream::connect(address).await?;
    let (mut sender, connection) = hyper::client::conn::http1::handshake(TokioIo::new(stream)).await?;
    tokio::spawn(connection);
    let request = Request::get(path).header(HOST, "localhost").body(Full::<Bytes>::default())?;
    let response = sender.send_request(request).await?;
    let status = response.status().as_u16();
    Ok((status, String::from_utf8(response.into_body().collect().await?.to_bytes().to_vec())?))
}

impl Reader {
    /// The next message, or the code that the connection was closed with. 1006 is a socket that went away.
    pub async fn next(&mut self) -> Result<Vec<u8>, u16> {
        loop {
            let frame =
                self.0.read_frame(&mut |_| async { Ok::<_, WebSocketError>(()) }).await.map_err(|_| 1006_u16)?;
            match frame.opcode {
                OpCode::Binary if frame.fin => return Ok(frame.payload.into()),
                OpCode::Close => {
                    return Err(frame.payload.first_chunk().map_or(1005, |code| u16::from_be_bytes(*code)));
                }
                OpCode::Ping | OpCode::Pong => {}
                // The server sends neither text nor pieces.
                _ => return Err(1002),
            }
        }
    }
}

impl Writer {
    async fn write(&mut self, frame: Frame<'_>) -> Result<(), WebSocketError> {
        self.0.write_frame(frame).await?;
        // TLS keeps what it is given until it is told to send it.
        self.0.flush().await
    }

    pub async fn send(&mut self, bytes: Vec<u8>) -> Result<(), WebSocketError> {
        self.write(Frame::binary(bytes.into())).await
    }

    pub async fn send_text(&mut self, text: &str) -> Result<(), WebSocketError> {
        self.write(Frame::text(text.as_bytes().to_vec().into())).await
    }

    /// One message in several pieces.
    pub async fn send_pieces(&mut self, pieces: &[&[u8]]) -> Result<(), WebSocketError> {
        for (i, piece) in pieces.iter().enumerate() {
            let opcode = if i == 0 { OpCode::Binary } else { OpCode::Continuation };
            self.write(Frame::new(i + 1 == pieces.len(), opcode, None, piece.to_vec().into())).await?;
        }
        Ok(())
    }

    pub async fn close(&mut self, code: u16) -> Result<(), WebSocketError> {
        self.write(Frame::close(code, b"")).await
    }
}
