#!/bin/zsh -f

setopt errexit nounset pipefail

root=${0:A:h:h:h}
cd "$root"

source scripts/toolchain.sh
version=${1:-$(planloom_project_version)}
if [[ ! "$version" =~ '^[0-9]+\.[0-9]+\.[0-9]+([.-][a-zA-Z0-9.-]+)?$' ]]; then
  print -u2 -- '请指定有效的发行版本。'
  exit 1
fi
output="$root/dist/Planloom-$version"
if [[ -e "$output" ]]; then
  print -u2 -r -- "发行目录已存在：$output"
  exit 1
fi

planloom_prepare_toolchain

mkdir -p "$root/dist"
temporary=$(mktemp -d "$root/dist/.release-XXXXXXXX")
trap 'rm -rf -- "$temporary"' EXIT
npm run build --workspace web
"$PLANLOOM_MAVEN" -f server/pom.xml "-Drevision=$version" "-Dplanloom.build.directory=$temporary/server-target" -DskipTests package

staging="$temporary/Planloom-$version"
mkdir -p "$staging/local" "$temporary/dependencies/web" "$temporary/dependencies/local"
npm exec --workspace local -- tsc -p tsconfig.json --outDir "$staging/local/dist"
chmod +x "$staging/local/dist/planloom-integrations.js"

# 按锁文件安装发行运行时需要的生产依赖。
cp package.json package-lock.json "$temporary/dependencies/"
cp web/package.json "$temporary/dependencies/web/"
cp local/package.json "$temporary/dependencies/local/"
npm ci --prefix "$temporary/dependencies" --omit=dev --ignore-scripts --workspace @planloom/local
rm -f "$temporary/dependencies/node_modules/@planloom/local"
mv "$temporary/dependencies/node_modules" "$staging/local/"
cp "$temporary/server-target/planloom-$version.jar" "$staging/server.jar"
cp local/package.json "$staging/local/"
cp -R local/bin "$staging/local/"

# 将通知身份随发行包安装，运行时无需 Xcode 或其他通知工具。
notification="$staging/local/Planloom Notifications.app"
mkdir -p "$notification/Contents/MacOS"
cp local/release/notification/Info.plist "$notification/Contents/"
for architecture in arm64 x86_64; do
  xcrun swiftc -O -target "$architecture-apple-macos13.0" local/release/notification/main.swift \
    -o "$temporary/planloom-notification-$architecture"
done
xcrun lipo -create "$temporary/planloom-notification-arm64" "$temporary/planloom-notification-x86_64" \
  -output "$notification/Contents/MacOS/planloom-notification"
/usr/bin/codesign --sign - "$notification"
cp -R skills "$staging/"
node --input-type=module - "$staging" "$version" <<'NODE'
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [staging, version] = process.argv.slice(2);
const packagePath = join(staging, 'local/package.json');
const metadata = JSON.parse(readFileSync(packagePath, 'utf8'));
writeFileSync(packagePath, JSON.stringify({ ...metadata, version }, null, 2) + '\n');
const { integrationManifest, integrationRelease } = await import(pathToFileURL(join(staging, 'local/dist/integration-release.js')).href);
writeFileSync(join(staging, integrationManifest), JSON.stringify(integrationRelease(staging)) + '\n');
NODE
cp '安装 Planloom.command' '安装 AI 集成.command' "$staging/"
cp README.md "$staging/"
cp local/release/RELEASE-NOTES.md "$staging/"
mv "$staging" "$output"
print -r -- "$output"
