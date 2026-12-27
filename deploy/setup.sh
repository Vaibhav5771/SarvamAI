#!/usr/bin/env bash
# Makes a fresh Ubuntu 24.04 machine serve the API. Run it again when something in deploy/ has changed; new API code comes by itself.
#   sudo [DEPLOY_KEY='ssh-ed25519 ...'] [BUDGET_SUBSCRIPTION=projects/.../subscriptions/...] bash setup.sh HOST
# Expects /tmp/smriti.tgz from pack.py the first time; later runs keep the data that is there.
set -euo pipefail

HOST=${1:?the name the API is reached by}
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
  git clone -q https://github.com/Vaibhav5771/SarvamAI.git "$HOME_DIR"
  chown -R smriti: "$HOME_DIR"
fi
runuser -u smriti -- git -C "$HOME_DIR" fetch -q origin master
runuser -u smriti -- git -C "$HOME_DIR" checkout -q --detach origin/master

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

# What the pipeline may do here: run smriti-update, and nothing else.
install -m 755 "$HOME_DIR/deploy/update.sh" /usr/local/sbin/smriti-update
if [ -n "${DEPLOY_KEY:-}" ]; then
  id deployer >/dev/null 2>&1 || useradd --create-home --shell /bin/bash deployer
  install -d -m 700 -o deployer -g deployer /home/deployer/.ssh
  echo "restrict,command=\"sudo /usr/local/sbin/smriti-update \\\"\$SSH_ORIGINAL_COMMAND\\\"\" $DEPLOY_KEY" > /home/deployer/.ssh/authorized_keys
  chown deployer: /home/deployer/.ssh/authorized_keys
  chmod 600 /home/deployer/.ssh/authorized_keys
  echo 'deployer ALL=(root) NOPASSWD: /usr/local/sbin/smriti-update' > /etc/sudoers.d/deployer
  chmod 440 /etc/sudoers.d/deployer
  visudo -cq
fi

# Stops the machine before it costs more than a few rupees. The first look comes 15 minutes after a start, so there is time to change the limit.
install -m 755 "$HOME_DIR/deploy/guard.py" /usr/local/sbin/smriti-guard
if [ ! -f /etc/default/smriti-guard ] || [ -n "${BUDGET_SUBSCRIPTION:-}" ]; then
  printf 'LIMIT_INR=5\nBUDGET_SUBSCRIPTION=%s\n' "${BUDGET_SUBSCRIPTION:-}" > /etc/default/smriti-guard
fi
cat > /etc/systemd/system/smriti-guard.service <<UNIT
[Unit]
Description=Stop before Google Cloud costs money

[Service]
Type=oneshot
EnvironmentFile=/etc/default/smriti-guard
ExecStart=/usr/bin/python3 /usr/local/sbin/smriti-guard
UNIT
cat > /etc/systemd/system/smriti-guard.timer <<UNIT
[Timer]
OnBootSec=15min
OnUnitActiveSec=5min

[Install]
WantedBy=timers.target
UNIT

systemctl daemon-reload
systemctl enable -q --now smriti-guard.timer
systemctl enable -q smriti
systemctl restart smriti
systemctl reload-or-restart caddy

for _ in $(seq 30); do
  curl -fsS http://127.0.0.1:8000/health 2>/dev/null && echo && exit 0
  sleep 2
done
journalctl -u smriti -n 40 --no-pager
exit 1
