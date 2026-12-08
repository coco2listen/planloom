#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")"
build="$PWD/build"
mkdir -p "$build"
staging=$(mktemp -d "$build/.notification.XXXXXXXX")
trap 'rm -rf -- "$staging"' EXIT

app='Planloom Notifications.app'
bundle="$staging/$app"
mkdir -p "$bundle/Contents/MacOS"
cp Info.plist "$bundle/Contents/"
xcrun swiftc -O main.swift -o "$bundle/Contents/MacOS/planloom-notification"
/usr/bin/codesign --sign - "$bundle"
rm -rf -- "${build:?}/$app"
mv "$bundle" "$build/$app"
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$build/$app"
