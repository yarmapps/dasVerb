#!/usr/bin/env bash
set -euo pipefail

# Auto-configure keg-only Homebrew OpenJDK 21 if JAVA_HOME is not set
if [ -z "${JAVA_HOME:-}" ] && [ -d "/opt/homebrew/opt/openjdk@21" ]; then
  export JAVA_HOME="/opt/homebrew/opt/openjdk@21"
fi

# Ensure Maestro CLI is on PATH
if ! command -v maestro >/dev/null 2>&1 && [ -d "$HOME/.maestro/bin" ]; then
  export PATH="$HOME/.maestro/bin:$PATH"
fi

METRO_PID=""
METRO_LOG="/tmp/dasverb-e2e-metro.log"

cleanup() {
  if [ -n "$METRO_PID" ]; then
    pkill -P "$METRO_PID" 2>/dev/null || true
    kill "$METRO_PID" 2>/dev/null || true
    wait "$METRO_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

is_metro_ready() {
  curl -sf "http://127.0.0.1:8081/status" 2>/dev/null | grep -q "packager-status:running"
}

if is_metro_ready; then
  echo "[e2e] Using existing Metro server on port 8081"
else
  echo "[e2e] Starting Expo Metro dev server on port 8081..."
  npx expo start --dev-client --port 8081 >"$METRO_LOG" 2>&1 &
  METRO_PID=$!

  for _ in $(seq 1 45); do
    if is_metro_ready; then
      echo "[e2e] Metro is ready."
      break
    fi
    if ! kill -0 "$METRO_PID" 2>/dev/null; then
      echo "[e2e] Metro exited unexpectedly. Log ($METRO_LOG):" >&2
      tail -n 30 "$METRO_LOG" >&2 || true
      exit 1
    fi
    sleep 1
  done

  if ! is_metro_ready; then
    echo "[e2e] Timed out waiting for Metro on port 8081. Log ($METRO_LOG):" >&2
    tail -n 30 "$METRO_LOG" >&2 || true
    exit 1
  fi
fi

# Forward port 8081 for any connected Android emulator/device
ADB_BIN="$(command -v adb 2>/dev/null || true)"
if [ -z "$ADB_BIN" ] && [ -x "$HOME/Library/Android/sdk/platform-tools/adb" ]; then
  ADB_BIN="$HOME/Library/Android/sdk/platform-tools/adb"
fi

if [ -n "$ADB_BIN" ]; then
  while IFS=$'\t' read -r serial state; do
    if [ "$state" = "device" ] && [ -n "$serial" ]; then
      "$ADB_BIN" -s "$serial" reverse tcp:8081 tcp:8081 >/dev/null 2>&1 || true
    fi
  done < <("$ADB_BIN" devices | tail -n +2)
fi

# Run specific .yaml flow(s) if provided, otherwise run the full .maestro/ suite
HAS_FLOW_ARG=false
for arg in "$@"; do
  case "$arg" in
    *.yaml|*.yml)
      HAS_FLOW_ARG=true
      break
      ;;
  esac
done

if [ "$HAS_FLOW_ARG" = true ]; then
  maestro test --config .maestro/config.yaml "$@"
else
  maestro test .maestro/ "$@"
fi
