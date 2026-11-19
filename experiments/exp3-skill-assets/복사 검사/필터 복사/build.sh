#!/bin/sh
set -eu
exec node "$(dirname "$0")/../../scripts/assets.js" build "$@"
