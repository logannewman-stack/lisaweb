#!/usr/bin/env bash
# Wait until Vercel reports a deployment for the head of a branch, then print its state and URL.
#   tools/vercel_wait.sh <branch> [timeout-seconds]
set -u
BRANCH="$1"; LIMIT="${2:-420}"; REPO=logannewman-stack/lisaweb
SHA=$(git ls-remote origin "refs/heads/$BRANCH" | cut -f1)
[ -z "$SHA" ] && { echo "$BRANCH: not on origin"; exit 1; }
START=$(date +%s); ST=""
while :; do
  DEP=$(curl -sS -m 20 "https://api.github.com/repos/$REPO/deployments?sha=$SHA&per_page=10" | python3.13 -I -c 'import json,sys; d=json.load(sys.stdin); d=[x for x in d if x.get("environment") in ("Preview","Production")]; print(d[0]["id"] if d else "")' 2>/dev/null)
  if [ -n "$DEP" ]; then
    ST=$(curl -sS -m 20 "https://api.github.com/repos/$REPO/deployments/$DEP/statuses" | python3.13 -I -c 'import json,sys; d=json.load(sys.stdin); print((d[0]["state"]+" "+(d[0].get("environment_url") or "")) if d else "")' 2>/dev/null)
    case "$ST" in success*|failure*|error*) echo "$BRANCH ${SHA:0:7} $ST"; exit 0;; esac
  fi
  [ $(( $(date +%s) - START )) -ge "$LIMIT" ] && { echo "$BRANCH ${SHA:0:7} timed out waiting (last: ${ST:-no deployment yet})"; exit 2; }
  sleep 15
done
