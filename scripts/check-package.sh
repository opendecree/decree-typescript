#!/usr/bin/env bash
# Installs the packed SDK into an empty project and imports it.
#
# In this repo devDependencies hide a missing runtime dependency. An empty
# project only gets what "dependencies" lists, as a user's project does.
#
# Run `npm run build` first.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

cd "$root"
# --ignore-scripts: packing must not start another build or test run.
tarball="$(npm pack --silent --ignore-scripts --pack-destination "$tmp")"

mkdir "$tmp/app"
cd "$tmp/app"
npm init -y >/dev/null
npm install --silent --no-audit --no-fund "$tmp/$tarball"

node --input-type=module -e '
import { ConfigClient } from "@opendecree/sdk";
if (typeof ConfigClient !== "function") {
  throw new Error("ConfigClient is not exported");
}
console.log("OK: @opendecree/sdk imports after a clean install");
'
