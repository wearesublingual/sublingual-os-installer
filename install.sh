#!/bin/bash
# Sublingual OS Installer: the bootstrap. Read it before you run it.
#
#   /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/wearesublingual/sublingual-os-installer/v0.1.4/install.sh)"
#
# What it does: downloads the installer at the same release tag (one archive,
# with curl and tar, which every Mac has), unpacks it into ~/decks/.sos/sos/
# (an older copy goes to the temporary folder), and runs `sos install`.
# Everything else is in `sos`; every word on screen is in `copy.txt`.
#
# For testing:
#   SOS_LOCAL=/path/to/installer   run from that folder, no download (the bench)
#   SOS_ARCHIVE_URL=…              download from somewhere else (a test archive)

set -u
set -o pipefail

SOS_TAG="v0.1.4"
SOS_REPO="wearesublingual/sublingual-os-installer"

# The bootstrap's only words: it speaks before the copy file has arrived. Under
# sos update (SOS_OUTCOME set), the reason also goes where the update's last
# line reads it.
say_fail() {
    printf '\n  Sublingual OS could not start: %s\n  Check the internet connection, then run the same line again.\n\n' "$1" >&2
    [ -n "${SOS_OUTCOME:-}" ] && printf 'Sublingual OS could not start: %s.\n' "$1" > "$SOS_OUTCOME"
    exit 1
}

main() {
    local dest="$HOME/decks/.sos/sos" url tmp

    if [ -n "${SOS_LOCAL:-}" ]; then
        exec /bin/bash "$SOS_LOCAL/sos" install "$@"
    fi

    url="${SOS_ARCHIVE_URL:-https://github.com/$SOS_REPO/archive/refs/tags/$SOS_TAG.tar.gz}"
    tmp="$(mktemp -d "${TMPDIR:-/tmp}/sos-bootstrap.XXXXXX")" || say_fail "no temporary folder"

    # A release that isn't there (not found, or nothing came) says so; any other
    # failure is the download.
    local rc=0
    curl --proto '=https,file' --tlsv1.2 -fsL --retry 3 --speed-limit 1024 --speed-time 60 "$url" -o "$tmp/sos.tar.gz" 2>/dev/null || rc=$?
    case "$rc" in
        0) ;;
        22|37) say_fail "the release wasn't there" ;;
        *) say_fail "the download didn't finish" ;;
    esac
    [ -s "$tmp/sos.tar.gz" ] || say_fail "the release wasn't there"
    mkdir -p "$tmp/new" || say_fail "no temporary folder"
    tar -xzf "$tmp/sos.tar.gz" -C "$tmp/new" --strip-components 1 2>/dev/null \
        || say_fail "the download was incomplete"
    [ -f "$tmp/new/sos" ] || say_fail "the download wasn't the installer"

    mkdir -p "$(dirname "$dest")" || say_fail "couldn't create $(dirname "$dest")"
    # The older copy is our own program, not the operator's: it goes to the
    # temporary folder (macOS clears it), so a rerun leaves the same result.
    if [ -d "$dest" ]; then
        mv "$dest" "$tmp/previous" || say_fail "couldn't move the older copy aside"
    fi
    mv "$tmp/new" "$dest" || say_fail "couldn't put the installer in place"

    exec /bin/bash "$dest/sos" install "$@"
}

# The whole script is read before this line runs, so a half download can't run.
main "$@"
