#!/usr/bin/env bash
# Makes a fresh Ubuntu 24.04 machine serve the API, and brings it up to date when run again.
#   sudo bash setup.sh api-name.duckdns.org [branch]
# Expects /tmp/smriti.tgz from pack.py the first time; later runs keep the data that is there.
set -euo pipefail

HOST=${1:?the name the API is reached by}
BRANCH=${2:-master}
HOME_DIR=/srv/smriti
API=$HOME_DIR/api
BUNDLE=/tmp/smriti.tgz

export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -qy git python3-venv caddy

# A small machine: pip and a 40 MB PDF need a little more than 1 GB for a moment.
if [ ! -f /swapfile ]; then
  fallocate -l 1G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

id smriti >/dev/null 2>&1 || useradd --system --home-dir "$HOME_DIR" --shell /usr/sbin/nologin smriti
if [ ! -d "$HOME_DIR/.git" ]; then
  git clone -q --branch "$BRANCH" https://github.com/Vaibhav5771/SarvamAI.git "$HOME_DIR"
  chown -R smriti: "$HOME_DIR"
fi
runuser -u smriti -- git -C "$HOME_DIR" fetch -q origin "$BRANCH"
runuser -u smriti -- git -C "$HOME_DIR" checkout -q -B "$BRANCH" "origin/$BRANCH"

if [ -f "$BUNDLE" ]; then
  if [ -f "$API/data/app.db" ]; then
    echo "There are books and readers on this machine already: $BUNDLE was left alone." >&2
  else
    tar -xzf "$BUNDLE" -C "$API" --no-same-owner
    chown -R smriti: "$API/data" "$API/.env"
    chmod 600 "$API/.env"
    rm "$BUNDLE" # it holds the keys
  fi
fi
[ -f "$API/.env" ] || { echo "No $API/.env: send the bundle first." >&2; exit 1; }

runuser -u smriti -- python3 -m venv "$API/.venv"
runuser -u smriti -- "$API/.venv/bin/pip" install -q --no-cache-dir -r "$API/requirements.txt"

# One worker: the PDF lock and the line to Sarvam are kept in memory.
cat > /etc/systemd/system/smriti.service <<UNIT
[Unit]
Description=Smriti API
After=network-online.target
Wants=network-online.target

[Service]
User=smriti
WorkingDirectory=$API
ExecStart=$API/.venv/bin/uvicorn main:app --host 127.0.0.1 --port 8000
Restart=always
RestartSec=3
NoNewPrivileges=yes
ProtectSystem=full
PrivateTmp=yes

[Install]
WantedBy=multi-user.target
UNIT

# Caddy fetches and renews the certificate itself, and passes WebSockets on.
cat > /etc/caddy/Caddyfile <<CADDY
$HOST {
	request_body {
		max_size 42MB
	}
	reverse_proxy 127.0.0.1:8000
}
CADDY

systemctl daemon-reload
systemctl enable -q smriti
systemctl restart smriti
systemctl reload-or-restart caddy

for _ in $(seq 30); do
  curl -fsS http://127.0.0.1:8000/health 2>/dev/null && echo && exit 0
  sleep 2
done
journalctl -u smriti -n 40 --no-pager
exit 1
