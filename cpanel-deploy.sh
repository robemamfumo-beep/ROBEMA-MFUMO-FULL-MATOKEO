#!/bin/sh
set -e

APP_DIR="$PWD"
APP_NAME="$(basename "$APP_DIR")"

echo "Deploying ROBEMA MFUMO in $APP_DIR..."

# Locate and activate cPanel CloudLinux Node.js virtual environment
ACTIVATE=""
for candidate in \
  "$HOME"/nodevenv/"$APP_NAME"/*/bin/activate \
  "$HOME"/nodevenv/*/"$APP_NAME"/*/bin/activate
do
  if [ -f "$candidate" ]; then
    ACTIVATE="$candidate"
  fi
done

if [ -n "$ACTIVATE" ]; then
  echo "Activating Node.js environment: $ACTIVATE"
  . "$ACTIVATE"
else
  echo "Warning: nodevenv activate script not found; using default node/npm in PATH"
fi

node -v
npm -v

mkdir -p tmp

# Install dependencies including devDependencies (esbuild) even with NODE_ENV=production
NODE_ENV=production npm install --include=dev --no-audit --no-fund

# Build React frontend (dist/) and bundled Node server (api/index.mjs)
NODE_ENV=production npm run build:cpanel

# Restart Phusion Passenger
touch tmp/restart.txt
echo "Deploy complete and restart triggered."
