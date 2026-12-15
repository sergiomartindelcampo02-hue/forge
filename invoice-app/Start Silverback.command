#!/usr/bin/env bash
# Silverback invoices launcher for macOS / Linux: sets up once, then opens the app.
set -e
cd "$(dirname "$0")"
PY=$(command -v python3 || command -v python || true)
if [ -z "$PY" ]; then
  echo "Python 3 is not installed. Get it from https://www.python.org/downloads/ and run this again."
  read -r -p "Press Enter to close." _; exit 1
fi
if [ ! -x .venv/bin/python ]; then
  echo "First run: setting up Silverback invoices (takes about a minute)…"
  "$PY" -m venv .venv
  .venv/bin/python -m pip install --quiet --upgrade pip
  .venv/bin/python -m pip install --quiet -r requirements.txt
fi
exec .venv/bin/python server.py --open "$@"
