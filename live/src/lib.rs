//! The live server of Japow: everyone riding the same resort sees each other.
//!
//! `protocol` has the messages and `world` the mountain. Neither does any input or output. `server` takes the
//! connections, `page` looks after one of them, and `resort` runs the world's clock.

pub mod client;
pub mod friends;
pub mod limits;
pub mod nickname;
pub mod page;
pub mod protocol;
pub mod resort;
pub mod server;
pub mod settings;
pub mod stats;
pub mod tls;
pub mod world;
