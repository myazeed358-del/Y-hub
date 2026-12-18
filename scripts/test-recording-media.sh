#!/usr/bin/env bash
# Dedicated Linux media worker tests; never contacts production or downloads media.
set -euo pipefail
cd "$(dirname "$0")/.."
for binary in /usr/bin/ffmpeg /usr/bin/ffprobe /usr/bin/openssl; do
  if [[ ! -x "$binary" ]]; then
    echo "ERROR: recording media tests require $binary; tests were not skipped" >&2
    exit 1
  fi
done
PYTHONPATH=workers PYTHONDONTWRITEBYTECODE=1 "${YHUB_PYTHON:-python3}" -B \
  -m unittest discover -s workers/recording/tests -p 'test_*.py' -v
