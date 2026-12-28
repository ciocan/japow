//! Run the live server until it is told to stop.

use japow_live::server::Server;
use japow_live::settings::Settings;
use std::process::ExitCode;
use tokio::signal::unix::{SignalKind, signal};

fn main() -> ExitCode {
    let settings = match Settings::read(|name| std::env::var(name).ok()) {
        Ok(settings) => settings,
        Err(error) => {
            eprintln!("{error}");
            return ExitCode::FAILURE;
        }
    };
    let runtime = tokio::runtime::Builder::new_multi_thread().worker_threads(settings.threads).enable_all().build();
    let result = runtime.and_then(|runtime| {
        let result = runtime.block_on(run(settings));
        // Whoever is still here had their time.
        runtime.shutdown_background();
        result
    });
    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("The server cannot run: {error}");
            ExitCode::FAILURE
        }
    }
}

async fn run(settings: Settings) -> std::io::Result<()> {
    let (mut term, mut int) = (signal(SignalKind::terminate())?, signal(SignalKind::interrupt())?);
    let mut hup = signal(SignalKind::hangup())?;
    let server = Server::start(settings).await?;
    println!("Listening on {}, with /health and /metrics on {}", server.address, server.watch);
    loop {
        tokio::select! {
            _ = term.recv() => break,
            _ = int.recv() => break,
            _ = hup.recv() => match server.read_certificate() {
                Ok(()) => println!("Read the certificate again"),
                Err(error) => eprintln!("{error}. The old certificate stays in use"),
            },
        }
    }
    println!("Stopping");
    server.stop().await;
    println!("Stopped");
    Ok(())
}
