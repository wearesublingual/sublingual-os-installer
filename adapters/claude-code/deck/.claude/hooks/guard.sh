#!/bin/bash
# Sublingual OS guard: a PreToolUse hook for Read, Edit, Write and Bash.
#
# Runs before the agent acts. Blocks what a Sublingual OS deck never does,
# and tells the agent why, so it can correct itself:
#   - removing files with rm (the Mac's Trash instead)
#   - rewriting the deck's history (force push, --no-verify, pull, amend,
#     rebase, reset)
#   - throwing away unsaved work (checkout --, restore ., clean, branch -D)
#   - forcing ignored files in (add -f): binaries never enter a deck's history
#   - reading or editing where keys and passwords live
#
# Exit 0: go ahead (Claude Code's permission rules still apply).
# Exit 2: blocked; the message on stderr goes to the agent.
# The deny rules in settings.json stay as the backstop. This is guidance and
# a safety net, not a wall: the sandbox is the wall.

set -u
set -f   # no filename expansion when splitting commands into words

HOME="${HOME:-$(cd ~ && pwd)}"

block() { printf 'Blocked by the Sublingual OS guard: %s\n' "$*" >&2; exit 2; }

input="$(cat)"
tool="$(printf '%s' "$input" | jq -r '.tool_name // ""' 2>/dev/null)"

# ── Files: where keys and passwords live ────────────────────────────────────

SECRET_DIRS="$HOME/.ssh $HOME/.aws $HOME/.gnupg $HOME/.config/gcloud"

check_path() {
    local p="$1" d base
    p="${p/#\~/$HOME}"
    case "$p" in
        /*) ;;
        *) p="$(printf '%s' "$input" | jq -r '.cwd // ""')/$p" ;;
    esac
    for d in $SECRET_DIRS; do
        case "$p" in
            "$d"|"$d"/*) block "$1 is where keys and passwords live; it stays closed." ;;
        esac
    done
    base="${p##*/}"
    case "$base" in
        .env|.env.*) block "$1 holds secrets (.env); it stays closed." ;;
    esac
}

# ── Commands ────────────────────────────────────────────────────────────────

# One part of a command line (between ; && || and |), quotes blanked out.
check_segment() {
    local seg="$1" word sub rest
    # shellcheck disable=SC2086  # splitting into words is the point
    set -- $seg
    # Skip leading wrappers: sudo, env VAR=value, xargs, command, nohup, time.
    while [ $# -gt 0 ]; do
        case "$1" in
            sudo|env|xargs|command|nohup|time|exec) shift ;;
            *=*) shift ;;
            *) break ;;
        esac
    done
    [ $# -gt 0 ] || return 0
    word="${1##*/}"; shift

    if [ "$word" = "rm" ]; then
        block "removals go to the Trash here: use trash <file> instead of rm."
    fi

    # Secret places named in any command (cat ~/.ssh/..., cp .env ...).
    for rest in "$@"; do
        case "$rest" in
            *.ssh/*|*.ssh|*.aws/*|*.gnupg/*|*.config/gcloud/*)
                block "$rest is where keys and passwords live; it stays closed." ;;
        esac
        case "${rest##*/}" in
            .env|.env.*) block "$rest holds secrets (.env); it stays closed." ;;
        esac
    done

    [ "$word" = "git" ] || return 0
    # Find git's subcommand, skipping its own options (-C dir, -c key=value).
    while [ $# -gt 0 ]; do
        case "$1" in
            -C|-c|--git-dir|--work-tree|--namespace) shift; [ $# -gt 0 ] && shift ;;
            -*) shift ;;
            *) break ;;
        esac
    done
    [ $# -gt 0 ] || return 0
    sub="$1"; shift
    local history="this deck's history is never rewritten; add a new commit instead."
    local unsaved="that would throw away unsaved work; ask the operator first."
    local ignored="files the deck's .gitignore leaves out (binaries) never enter its history; ingest the file as markdown instead, or ask the operator."
    case "$sub" in
        pull)   block "the deck is never pulled into; if a push is refused, tell the operator." ;;
        rebase) block "$history" ;;
        reset)  block "$history" ;;
        clean)  block "$unsaved" ;;
    esac
    for rest in "$@"; do
        case "$sub:$rest" in
            push:--force|push:-f|push:--force-with-lease|push:--force-with-lease=*|push:--no-verify|push:+*)
                block "$history" ;;
            commit:--amend) block "$history" ;;
            checkout:--) block "$unsaved" ;;
            restore:.) block "$unsaved" ;;
            branch:-D) block "$unsaved" ;;
            add:--force|stage:--force|add:-f*|stage:-f*|add:-[!-]*f*|stage:-[!-]*f*) block "$ignored" ;;
        esac
    done
    return 0
}

check_command() {
    local cmd line
    # Blank out quoted text so a commit message ("reset the plan") is not
    # read as a command; then put each part of the line on its own line.
    cmd="$(printf '%s' "$1" | sed -E "s/'[^']*'/ Q /g; s/\"[^\"]*\"/ Q /g" | awk '{ gsub(/&&|\|\||;|\||\$\(|`/, "\n"); print }')"
    while IFS= read -r line; do
        check_segment "$line"
    done <<EOF
$cmd
EOF
}

case "$tool" in
    Read|Edit|Write)
        path="$(printf '%s' "$input" | jq -r '.tool_input.file_path // ""')"
        [ -n "$path" ] && check_path "$path"
        ;;
    Bash)
        command_text="$(printf '%s' "$input" | jq -r '.tool_input.command // ""')"
        [ -n "$command_text" ] && check_command "$command_text"
        ;;
esac

exit 0
