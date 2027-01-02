# The live server

It lets everyone riding the same resort in [Japow](https://japow.run) see each other. Each page runs its own physics and sends finished poses. The server passes them to the riders nearby, and knows nothing about snow.

It is one Rust program that holds every rider in memory. Nothing is saved. A rider disappears from a public resort when the connection drops. A private group on `/ws/fox` holds a place for 30 seconds. It keeps up to six friends together, away from public riders. The group goes away when everyone leaves. [PROTOCOL.md](PROTOCOL.md) has every message, with examples.

## Run it

You need stable Rust, 1.95 or later.

```sh
cargo run --release                   # ws://127.0.0.1:9410/ws/rusutsu, /ws/hirafu and /ws/fox
cargo test                            # about 10 s
cargo fmt --check
cargo clippy --all-targets -- -D warnings
```

The examples in PROTOCOL.md come from `tests/examples.rs`. After a change, `UPDATE=1 cargo test --test examples` writes them again, and `bun fmt` lays them out.

Settings are environment variables. None of them is needed.

| Name                  | Default                                   | What                                                                                                    |
| --------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `LIVE_LISTEN`         | `127.0.0.1:9410`                          | Where pages connect                                                                                     |
| `LIVE_CERT`           |                                           | The file with the certificate and its chain. Without it there is no TLS                                 |
| `LIVE_KEY`            |                                           | The file with its key                                                                                   |
| `LIVE_WATCH_PORT`     | `9411`                                    | The port of `/health` and `/metrics`, always on 127.0.0.1                                               |
| `LIVE_ORIGINS`        | `https://japow.run,http://localhost:4173` | The sites that may connect                                                                              |
| `LIVE_RIDERS`         | `5000`                                    | The most connections at once                                                                            |
| `LIVE_BOUNDS_RUSUTSU` | `-3640 1300 -500 3000 -5260 1000`         | The edges of the map in metres: lowest and highest x, y and z                                           |
| `LIVE_BOUNDS_HIRAFU`  | `-2240 2060 -500 3000 -1550 1270`         | The same for Hirafu                                                                                     |
| `LIVE_PER_ADDRESS`    | `20`                                      | Connections from one IPv4 address or IPv6 /64, and as many again that have not finished their handshake |
| `LIVE_UNLIMITED`      |                                           | Addresses without that limit, for the load test                                                         |
| `LIVE_PROXIES`        | `127.0.0.1,::1`                           | Who may say in `X-Forwarded-For` where a page comes from, if there is a proxy                           |
| `LIVE_MESSAGES`       | `20`                                      | Messages a second from one page                                                                         |
| `LIVE_BURST`          | `40`                                      | How many of them can come at once                                                                       |
| `LIVE_BUSY_MBIT`      | `700`                                     | Above this, pages get fewer poses                                                                       |
| `LIVE_CALM_MBIT`      | `600`                                     | Below this, they get all of them again                                                                  |
| `LIVE_THREADS`        | the cores, at most 8                      | Threads for the connections, and as many for the Frames                                                 |

## How it works

- `src/protocol.rs` turns messages into bytes and back. It does no input or output.
- `src/world.rs` is one resort: who is where, who sees whom, the chairs and the IDs. It takes the time as an argument, so tests run a minute in a moment.
- `src/resort.rs` runs a world on a thread of its own, with a tick every 100 ms. Connections reach it through one queue.
- `src/page.rs` looks after one connection, and `src/server.rs` takes them in.
- `src/tls.rs` holds the certificate. After a `SIGHUP` the server reads the files again, and everybody stays connected.
- `src/nickname.rs` is a port of `src/engine/nickname.ts` and has to give the same answers. Change both together.
- `src/client.rs` and `src/bin/load.rs` are the load test.

A page's notes about whom it draws only change when a Frame is really on its way. If a page's queue has no free place, its Frame is skipped and nothing is noted, so the next Frame has everything that was missed.

The line fills up long before the processor does. One pose is 94 bytes, and a page with 30 riders near it gets about 135 kbit/s. Do that sum again before you add a byte.

`fastwebsockets` has three things to look out for. Reading cannot be cancelled half-way, so listening and speaking are two futures that both run to the end. Joining a message that comes in pieces has no limit there, so `page.rs` does it. After a broken frame it gives the same error for ever, so nothing may be read after one.

No IP address and no name is ever logged or saved. Addresses are only in memory, to count connections.

## Load test

`load` plays many riders and reports what each of them got. Start the server with its address let through, and give the second port to get the server's numbers too:

```sh
LIVE_UNLIMITED=127.0.0.1 cargo run --release
cargo run --release --bin load -- --riders 1000 --chairs 0.3 --watch 127.0.0.1:9411
cargo run --release --bin load -- --help
```

### Results of 28 December 2026

The server and `load` ran on the same machine, a Scaleway server with an AMD EPYC 7272 (12 cores, 24 threads), 125 GB of memory and Linux 7.0. About 50 other programs kept it 60 to 80% busy meanwhile, so an idle machine would do better. Each test ran for one minute after everybody had joined. The last one ran for two, and for six to see the memory, with 72,486 joins.

| Test                                  | Target                                  | Measured                                        |        |
| ------------------------------------- | --------------------------------------- | ----------------------------------------------- | ------ |
| 1,000 all over Rusutsu, 30% on chairs | 99% of gaps between Frames under 150 ms | 95.1%, see below                                | missed |
|                                       | under 1 core                            | 0.32 cores                                      | met    |
| 1,000 in one circle of 150 m          | a page sees at most 36 riders           | 36                                              | met    |
|                                       | a page gets at most 150 kbit/s          | 144.9 kbit/s                                    | met    |
| 5,000, with 1,000 of them in a circle | 99% of ticks under 50 ms                | 99% within 30 ms                                | met    |
|                                       | 99% of gaps under 200 ms                | more than 99.9%                                 | met    |
|                                       | under 750 Mbit/s                        | 595 Mbit/s                                      | met    |
| 200 of 1,000 stop reading             | closed with `4005`                      | all 200                                         | met    |
|                                       | nobody else notices                     | 99.95% of gaps under 200 ms, nobody else closed | met    |
| 1,000 leave and join all the time     | memory is level after the first minute  | 56 to 58 MB from then on                        | met    |

**The gaps that missed.** A page sends two poses every 200 ms, and the server sends no Frame when there is nothing to say. With one or two riders near, there is nothing to say on every other tick, so the gap is 200 ms by design. No Frame came late: 99% of the gaps were less than 15 ms longer than the ticks explain. With 10 riders near, 99.9% of the gaps were under 150 ms.

What each page got, as the median and the 99th percentile:

| Test                 | kbit/s        | Between Frames, ms | Pose to arrival, ms | Tick to arrival, ms | Riders drawn |
| -------------------- | ------------- | ------------------ | ------------------- | ------------------- | ------------ |
| 1,000 all over       | 50.2 / 82.0   | 100 / 205          | 105 / 190           | 8 / 24              | 10 / 34      |
| 1,000 in a circle    | 143.7 / 144.5 | 100 / 119          | 111 / 191           | 11 / 35             | 32 / 35      |
| 5,000                | 120.3 / 122.5 | 100 / 126          | 118 / 230           | 19 / 54             | 32 / 35      |
| 200 stop reading     | 143.4 / 144.4 | 100 / 122          | 109 / 190           | 12 / 45             | 32 / 35      |
| 1,000 leave and join |               | 100 / 205          | 107 / 203           | 7 / 21              | 12 / 33      |

What the server needed:

| Test                 | Cores | Mbit/s out | Ticks, half and 99% within | Memory, MB |
| -------------------- | ----- | ---------- | -------------------------- | ---------- |
| 1,000 all over       | 0.32  | 49         | 5 and 10 ms                | 38         |
| 1,000 in a circle    | 0.39  | 144        | 5 and 20 ms                | 47         |
| 5,000                | 1.68  | 595        | 20 and 30 ms               | 175        |
| 200 stop reading     | 0.32  | 121        | 5 and 20 ms                | 47         |
| 1,000 leave and join | 0.44  | 63         | 5 and 10 ms                | 55         |

**What the tests do not prove.** The 5,000 in this table never left the machine. Those from the second machine, below, did, but over a fast network between two servers. No test had pages with a long delay, lost packets or a slow phone.

**The busy line.** With 5,000 riders the server goes above 700 Mbit/s, sends less, falls to 470, and goes back up a second later, over and over. `LIVE_CALM_MBIT=450` stops that and holds it at 477 Mbit/s, but the far riders then come less often. Both met the targets.

**Why there is no Caddy in front.** The first plan had Caddy do the TLS. The same tests through Caddy 2.11.9 showed two problems. It took about twice the server's processor time, 0.64 cores where the server took 0.31. And it hid pages that stop reading. Its socket buffers grow, so it went on taking Frames for them, and after 20 s they got 20 s of old poses at once. Not one of the 200 was closed with `4005`. So the server speaks TLS itself.

**With TLS in the server.** The table above is without TLS. With it:

| Test                            | Cores | Ticks, half and 99% within | Gaps between Frames     | Mbit/s out | Memory, MB |
| ------------------------------- | ----- | -------------------------- | ----------------------- | ---------- | ---------- |
| 1,000 all over                  | 0.31  | 5 and 20 ms                | 95.2% under 150 ms      | 49         | 50         |
| 5,000 from a second machine     | 1.72  | 20 and 75 ms               | 99.98% under 200 ms     | 629        | 225        |
| The same, with `CPUWeight=1000` | 1.82  | 20 and 20 ms               | all but a few under 200 | 621        | 216        |

With 200 of 1,000 that stop reading, all 200 were closed with `4005` here too, for 0.33 cores.

With 1,000 that leave and join all the time, memory took three minutes to settle and not one. It was 67 MB after the first minute, and stayed between 70 and 73 MB from the third to the tenth, with 119,505 joins.

The 5,000 came over the private network from a machine like this one, and their Mbit/s are what left the network card. In the first run 98.2% of the ticks were under 50 ms, so it just missed the 99%. The ticks were waiting for a processor, because the other programs wanted all of them. The service now goes first with `CPUWeight=1000`, and then no tick took longer than 30 ms.

## Deploy

```sh
./deploy.sh
```

It checks, tests and builds, puts the program in `/opt/japow-live`, and restarts the service. If `/health` does not answer within 10 s, it puts the old program back and says so. Everyone is disconnected with `1012` for a moment, and their pages come back by themselves.

The service runs as the user `japow-live`, who cannot log in and cannot write to the disk. Settings go in `/etc/japow-live.env`, one `NAME=value` on each line. Then `sudo systemctl restart japow-live`.

### Certificate

Certbot gets the certificate from Let's Encrypt over port 80 and renews it by itself. After each new one it runs `deploy/certificate-hook.sh`, which gives the server a copy and tells it to read it. This is needed once on a new machine, after the first `./deploy.sh`, with `live.japow.run` pointing to the machine without Cloudflare's proxy:

```sh
sudo apt install certbot
echo 'logs-dir = /run/letsencrypt' | sudo tee -a /etc/letsencrypt/cli.ini
sudo install -m 755 deploy/certificate-hook.sh /opt/japow-live/certificate-hook
sudo certbot certonly --standalone --http-01-address <public address> -d live.japow.run \
  --deploy-hook /opt/japow-live/certificate-hook
```

The second line keeps certbot's log in memory, because it can have addresses of visitors. Then `/etc/japow-live.env` needs:

```ini
LIVE_LISTEN=<public address>:443
LIVE_CERT=/etc/japow-live/cert.pem
LIVE_KEY=/etc/japow-live/key.pem
```

`sudo certbot certificates` shows until when it is valid, and `sudo certbot renew --dry-run --no-random-sleep-on-renew` tries a renewal. Nobody gets a mail when a renewal fails, so look now and then.

### Firewall

`deploy/firewall.nft` leaves SSH, 80, 443, Tailscale and Uncloud open on the public card, and does not touch the other cards. `japow-firewall.service` loads it at every start. After a change, let a timer take it off again in case you lock yourself out:

```sh
sudo systemd-run --on-active=300 --unit=undo nft delete table inet public_only
sudo install -m 644 deploy/firewall.nft /etc/japow-firewall.nft
sudo install -m 644 deploy/japow-firewall.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable japow-firewall
sudo systemctl restart japow-firewall       # now try a new SSH connection
sudo systemctl stop undo.timer              # only if that worked
```

`sudo systemctl disable --now japow-firewall` turns it off.

## Watch it

```sh
systemctl status japow-live
journalctl -u japow-live                    # starts, stops and errors only
curl -s http://127.0.0.1:9411/health        # ok, or 503 if a resort has stopped
curl -s http://127.0.0.1:9411/metrics       # for Prometheus
```

`/metrics` has the riders on each resort, messages and bytes in and out, how long ticks take, Frames skipped because a page reads too slowly, and connections closed by code. `japow_busy` is 1 while the line is too full for every pose.

## Stop it

```sh
sudo systemctl stop japow-live              # closes everyone with 1012, within 5 s
sudo systemctl disable japow-live           # and do not start it with the machine
```
