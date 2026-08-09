#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CANDIDATE="${1:-}"
if [[ -z "$CANDIDATE" || ! -f "$CANDIDATE" ]]; then
  echo "usage: bash scripts/verify-sdk-candidate.sh /absolute/path/clawpipe-ai-x.y.z.tgz" >&2
  exit 1
fi
CANDIDATE="$(cd "$(dirname "$CANDIDATE")" && pwd)/$(basename "$CANDIDATE")"
TMP="$(mktemp -d)"
cleanup() { rm -rf "$TMP"; }
trap cleanup EXIT

git -C "$ROOT" archive HEAD | tar -x -C "$TMP"
cd "$TMP"
npm ci --no-audit --no-fund >/dev/null
npm install --no-save --no-audit --no-fund "$CANDIDATE" >/dev/null

CANDIDATE_VERSION="$(tar -xOf "$CANDIDATE" package/package.json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).version))')"
INSTALLED_VERSION="$(node -p "require('clawpipe-ai/package.json').version")"
[[ "$INSTALLED_VERSION" == "$CANDIDATE_VERSION" ]] || {
  echo "sdk-candidate: installed $INSTALLED_VERSION, expected $CANDIDATE_VERSION" >&2
  exit 1
}
node -e "const m=require('clawpipe-ai');const r=new m.Booster().tryResolveWithRule('Calculate 6 * 7');if(!r||r.output!=='42'||!r.rule)process.exit(1)"
npm test
npm run lint
npm run preflight
echo "sdk-candidate: benchmark passes with clawpipe-ai@$CANDIDATE_VERSION"
