#!/bin/sh
# Certbot runs this as root after each new certificate. The server gets a copy that only it can read, and starts to use
# it without losing anybody.
set -eu
install -d -m 750 -g japow-live /etc/japow-live
install -m 640 -g japow-live "$RENEWED_LINEAGE/fullchain.pem" /etc/japow-live/cert.pem
install -m 640 -g japow-live "$RENEWED_LINEAGE/privkey.pem" /etc/japow-live/key.pem
# Certbot's log names who asked for something on port 80 meanwhile.
rm -f /run/letsencrypt/letsencrypt.log*
if systemctl is-active --quiet japow-live; then
  systemctl reload japow-live
fi
