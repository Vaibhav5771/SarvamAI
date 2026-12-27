#!/usr/bin/env bash
# Brings the API to a commit of master, and back again if it doesn't come up. setup.sh keeps it as /usr/local/sbin/smriti-update;
# the pipeline's key may run this and nothing else.
#   smriti-update COMMIT
set -euo pipefail

WANT=${1:-}
HOME_DIR=/srv/smriti
API=$HOME_DIR/api

[[ $WANT =~ ^[0-9a-f]{40}$ ]] || { echo "Give the full id of a commit." >&2; exit 2; }
exec 9>/run/smriti-update.lock
flock -w 300 9

as_smriti() { runuser -u smriti -- "$@"; }
repo() { as_smriti git -C "$HOME_DIR" "$@"; }

repo fetch -q origin master
repo merge-base --is-ancestor "$WANT" origin/master || { echo "$WANT is not on master." >&2; exit 2; }
WAS=$(repo rev-parse HEAD)

go() {
  local from; from=$(repo rev-parse HEAD)
  repo checkout -q --detach "$1"
  if ! repo diff --quiet "$from" "$1" -- api/requirements.txt; then
    as_smriti "$API/.venv/bin/pip" install -q --no-cache-dir -r "$API/requirements.txt" || return 1
  fi
  systemctl restart smriti
  for _ in $(seq 45); do
    curl -fsS -m 5 http://127.0.0.1:8000/health >/dev/null 2>&1 && return 0
    sleep 2
  done
  return 1
}

if repo diff --quiet "$WAS" "$WANT" -- api; then
  repo checkout -q --detach "$WANT"
  echo "Nothing changed in the API: it was left running."
elif go "$WANT"; then
  echo "The API runs ${WANT:0:7}."
else
  journalctl -u smriti -n 30 --no-pager
  echo "${WANT:0:7} did not come up: going back to ${WAS:0:7}." >&2
  go "$WAS" || echo "And ${WAS:0:7} did not come up either." >&2
  exit 1
fi
