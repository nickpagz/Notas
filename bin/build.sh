#!/usr/bin/env bash
# Build an installable zip of the theme: dist/notas-{version}.zip
# The version comes from style.css; .distignore lists what stays out.
set -euo pipefail

cd "$(dirname "$0")/.."

version=$(sed -n 's/^Version:[[:space:]]*//p' style.css | tr -d '\r[:space:]')
if [ -z "$version" ]; then
	echo "No Version in style.css" >&2
	exit 1
fi

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

rsync -a --exclude-from=.distignore ./ "$work/notas/"

mkdir -p dist
zip_path="$PWD/dist/notas-$version.zip"
rm -f "$zip_path"
(cd "$work" && zip -rqX "$zip_path" notas)

echo "$zip_path"
