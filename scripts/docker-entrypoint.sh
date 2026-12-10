#!/usr/bin/env bash
set -euo pipefail

mkdir -p "$(dirname "${SCAN_DB_PATH:-/data/scans.db}")"

# Point Lighthouse / chrome-launcher at Playwright Chromium inside the image.
if [[ -z "${CHROME_PATH:-}" ]]; then
  CHROME_CANDIDATE="$(
    find /ms-playwright -type f \( \
      -path '*/chrome-linux/chrome' -o \
      -path '*/chrome-linux/headless_shell' -o \
      -path '*/chrome-headless-shell-linux*/chrome-headless-shell' \
    \) 2>/dev/null | head -n 1 || true
  )"
  if [[ -n "${CHROME_CANDIDATE}" ]]; then
    export CHROME_PATH="${CHROME_CANDIDATE}"
  fi
fi

# Railway public URL for share links when SHARE_BASE_URL is not set manually.
if [[ -z "${SHARE_BASE_URL:-}" && -n "${RAILWAY_PUBLIC_DOMAIN:-}" ]]; then
  export SHARE_BASE_URL="https://${RAILWAY_PUBLIC_DOMAIN}"
fi

echo "Starting accessibility audit API on port ${PORT:-4010}"
if [[ -n "${CHROME_PATH:-}" ]]; then
  echo "CHROME_PATH=${CHROME_PATH}"
fi
if [[ -n "${SHARE_BASE_URL:-}" ]]; then
  echo "SHARE_BASE_URL=${SHARE_BASE_URL}"
fi

exec "$@"
