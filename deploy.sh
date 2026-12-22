#!/bin/sh
# Copies the app to the web folder named in .deploy-target. It never deletes files there.
set -eu
cd "$(dirname "$0")"

if [ ! -f .deploy-target ]; then
  echo "Put the path of the web folder in .deploy-target first." >&2
  exit 1
fi

target=$(cat .deploy-target)
if [ ! -d "$target" ]; then
  echo "The web folder does not exist: $target" >&2
  exit 1
fi

cp app/* "$target/"
echo "Copied the app to $target"
