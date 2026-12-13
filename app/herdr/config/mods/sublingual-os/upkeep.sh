#!/bin/bash
# Keep the app's surroundings right; run by the mod each time Herdr opens.
# Quick and silent when nothing needs doing.
#   1. Our icon on the app. A Herdr update replaces the app and drops it (the
#      custom icon is a hidden "Icon\r" file inside the app); put it back.
#   2. Herdr's command-line link (~/.local/bin/herdr-app) pointing at the app.
#      Herdr repairs that link only for an app named Herdr.app; ours is renamed.
#   3. Our shortcut in Herdr's keys.json: in our layout, ⌘T opens a session.
#      keys.json is Herdr's whole shortcut table (it writes the defaults on first
#      run), so we add our one section to it, never write the file ourselves.
set -u

APP="/Applications/Sublingual OS.app"
ICON="$(cd "$(dirname "$0")" && pwd)/AppIcon.icns"
LINK="$HOME/.local/bin/herdr-app"
KEYS="$HOME/.config/herdr-app/keys.json"
RUNNER="$(cd "$(dirname "$0")" && pwd)/session"
JQ=""
for candidate in /usr/bin/jq /opt/homebrew/bin/jq /usr/local/bin/jq; do
  [ -x "$candidate" ] && { JQ="$candidate"; break; }
done

[ -d "$APP" ] || exit 0

if [ -f "$ICON" ] && [ ! -e "$APP/Icon"$'\r' ]; then
  osascript -l JavaScript \
    -e 'function run(argv) { ObjC.import("AppKit");' \
    -e '  var image = $.NSImage.alloc.initWithContentsOfFile(argv[0]);' \
    -e '  return $.NSWorkspace.sharedWorkspace.setIconForFileOptions(image, argv[1], 0); }' \
    "$ICON" "$APP" >/dev/null && echo "icon restored"
fi

if [ "$(readlink "$LINK" 2>/dev/null)" != "$APP/Contents/MacOS/Herdr" ]; then
  mkdir -p "$(dirname "$LINK")" && ln -sfn "$APP/Contents/MacOS/Herdr" "$LINK" && echo "link repaired"
fi

if [ -n "$JQ" ] && [ -f "$KEYS" ] && ! "$JQ" -e '."layout:sublingual-os"' "$KEYS" >/dev/null 2>&1; then
  # shellcheck disable=SC2016  # $runner is jq's variable, not the shell's
  "$JQ" --arg runner "$RUNNER" '. + {"layout:sublingual-os": {"cmd-t": {"command": "tab.new", "args": {"argv": [$runner]}}}}' \
    "$KEYS" > "$KEYS.tmp" && mv "$KEYS.tmp" "$KEYS" && echo "shortcut added"
fi
exit 0
