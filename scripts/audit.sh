#!/usr/bin/env bash
# audit.sh — mechanical checks on the things that silently break the loop.
#
# These are not style checks. Each one guards a property the whole harness
# rests on, and each fails in a way that stays invisible until much later:
#
#   1. Offline violations   — work on the dev machine, dead on the air-gapped VM
#   2. Unseeded randomness  — a failing playtest can never be reproduced
#   3. Missing test hooks   — `npm run shot` breaks, the critic goes blind
#   4. Impure game logic    — three.js in src/game/ and vitest can't run in Node
#
# Cheap, deterministic, and no subagent required. Wired into `npm run verify`.

set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

FAIL=0
pass() { printf '  \033[32mok\033[0m   %s\n' "$1"; }
fail() { printf '  \033[31mFAIL\033[0m %s\n' "$1"; FAIL=1; }

SRC_TS=$(find src -name '*.ts' 2>/dev/null || true)
[ -z "$SRC_TS" ] && { echo "no src/*.ts yet — nothing to audit"; exit 0; }

echo "audit:"

# --- 1. offline -------------------------------------------------------------
HITS=$(grep -nE "from ['\"]https?://|import\(['\"]https?://|fonts\.googleapis|cdn\.|unpkg\.com|jsdelivr" $SRC_TS index.html 2>/dev/null || true)
if [ -n "$HITS" ]; then
  fail "external references — there is no network on the target machine:"
  sed 's/^/       /' <<<"$HITS"
else
  pass "no CDN / external imports"
fi

FETCHES=$(grep -nE "fetch\(['\"]https?://" $SRC_TS 2>/dev/null || true)
if [ -n "$FETCHES" ]; then
  fail "fetch() to an external URL:"; sed 's/^/       /' <<<"$FETCHES"
else
  pass "no external fetch()"
fi

# --- 2. determinism ---------------------------------------------------------
RAND=$(grep -n "Math\.random()" $SRC_TS 2>/dev/null | grep -v '^src/game/random.ts:' || true)
if [ -n "$RAND" ]; then
  fail "bare Math.random() — route through src/game/random.ts or playtests can't be replayed:"
  sed 's/^/       /' <<<"$RAND"
else
  pass "all randomness seeded"
fi

# --- 3. test hooks ----------------------------------------------------------
MISSING=()
for h in __gameReady __gameState __GAME_STATE__ Constants seed countCanvasColours setPausedForScreenshot; do
  grep -q "window\.$h" $SRC_TS 2>/dev/null || MISSING+=("$h")
done
if [ "${#MISSING[@]}" -gt 0 ]; then
  fail "test hooks missing: ${MISSING[*]} — npm run shot and npm run check depend on these"
else
  pass "all test hooks present"
fi

# --- 4. game logic stays testable in Node (advisory) ------------------------
# Deliberately NOT a failure. `import * as THREE` runs fine in Node; only the
# DOM-touching classes throw, and a Vector3 in game logic is nobody's emergency.
# This just flags the thing that actually breaks vitest.
BREAKS=$(grep -rnE --include="*.ts" "(WebGLRenderer|CanvasTexture|document\.|window\.)" src/game 2>/dev/null \
  | grep -vE ':[0-9]+:\s*(//|\*|/\*)' || true)
if [ -n "$BREAKS" ]; then
  printf '  \033[33mwarn\033[0m %s\n' "src/game/ touches the DOM/renderer — vitest can't run these rules in Node:"
  sed 's/^/       /' <<<"$BREAKS"
else
  pass "src/game/ runs in Node"
fi

echo
[ "$FAIL" -eq 0 ] && echo "audit clean" || echo "audit FAILED"
exit $FAIL
