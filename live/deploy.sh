#!/usr/bin/env bash
# Build, test, install and restart the live server. If it is not well within 10 s, put the old one back.
set -euo pipefail
cd "$(dirname "$0")"

folder=/opt/japow-live
unit=/etc/systemd/system/japow-live.service
health=http://127.0.0.1:${LIVE_WATCH_PORT:-9411}/health

well() {
  for _ in $(seq 50); do
    [ "$(curl -s -m 1 "$health")" = ok ] && return 0
    sleep 0.2
  done
  return 1
}

cargo fmt --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
cargo build --locked --release

if ! id japow-live >/dev/null 2>&1; then
  sudo useradd --system --user-group --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin japow-live
fi
sudo install -d -m 755 "$folder"
# Keep the old one, under a name that a second failure in a row does not overwrite.
if [ -e "$folder/japow-live" ]; then
  sudo cp -p "$folder/japow-live" "$folder/japow-live.old"
  sudo cp -p "$unit" "$folder/japow-live.service.old"
fi
# A program that runs cannot be written to, so put the new one next to it and swap the names.
sudo install -m 755 target/release/japow-live "$folder/japow-live.new"
sudo mv "$folder/japow-live.new" "$folder/japow-live"
sudo install -m 644 deploy/japow-live.service "$unit"
sudo systemctl daemon-reload
sudo systemctl enable --quiet japow-live
sudo systemctl restart japow-live || true

if well; then
  echo "The new one runs."
  exit 0
fi
echo "The new one is not well. Its last words:" >&2
sudo journalctl -u japow-live -n 20 --no-pager -o cat >&2
if [ ! -e "$folder/japow-live.old" ]; then
  sudo systemctl disable --now --quiet japow-live
  echo "There is no old one to put back, so it is off." >&2
  exit 1
fi
sudo mv "$folder/japow-live.old" "$folder/japow-live"
sudo mv "$folder/japow-live.service.old" "$unit"
sudo systemctl daemon-reload
sudo systemctl restart japow-live
if well; then
  echo "The old one is back." >&2
else
  echo "The old one is not well either." >&2
fi
exit 1
