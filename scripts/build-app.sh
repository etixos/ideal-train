#!/bin/bash
# Builds "Diamond Stop Back Office.app" in build/. Run on a Mac with Xcode or the Swift toolchain installed.
set -euo pipefail
cd "$(dirname "$0")/.."

NAME="Diamond Stop Back Office"
WEB="build/Web"
rm -rf "$WEB" && mkdir -p "$WEB/fonts"
cp Resources/fonts/*.woff2 "$WEB/fonts/"
# The real Carbon components, charts and icons, bundled into one script (rebuilt with: cd kit && npm install && npm run build).
cp prototype/carbon-kit.js "$WEB/carbon-kit.js"

# The prototype page is written as a page body. Wrap it into a full page and use the bundled fonts, so the app works offline.
{
  cat <<'HEAD'
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
@font-face{font-family:'IBM Plex Sans';font-weight:400;font-style:normal;src:url('fonts/IBMPlexSans-Regular.woff2') format('woff2')}
@font-face{font-family:'IBM Plex Sans';font-weight:600;font-style:normal;src:url('fonts/IBMPlexSans-SemiBold.woff2') format('woff2')}
body{margin:0}
[hidden]{display:none!important}
</style>
</head>
<body>
HEAD
  grep -v 'fonts.googleapis.com' prototype/back-office.html
  printf '</body>\n</html>\n'
} > "$WEB/index.html"

swift build -c release
BIN="$(swift build -c release --show-bin-path)"

APP="build/$NAME.app"
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp "$BIN/BackOffice" "$APP/Contents/MacOS/BackOffice"
cp -R "$WEB" "$APP/Contents/Resources/Web"
cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>$NAME</string>
<key>CFBundleDisplayName</key><string>$NAME</string>
<key>CFBundleIdentifier</key><string>com.diamondstop.BackOffice.Prototype</string>
<key>CFBundleExecutable</key><string>BackOffice</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>0.1</string>
<key>CFBundleVersion</key><string>1</string>
<key>LSMinimumSystemVersion</key><string>14.0</string>
<key>NSHighResolutionCapable</key><true/>
<key>NSPrincipalClass</key><string>NSApplication</string>
</dict></plist>
PLIST
codesign --force --sign - "$APP" >/dev/null 2>&1 || true
echo "Built $APP"
