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
#   - updating Sublingual OS (sos, or the installer by its path): the agent
#     never changes its own guardrails; the operator starts every update
#
# Exit 0: go ahead (Claude Code's permission rules still apply).
# Exit 2: blocked; the message on stderr goes to the agent.
# The walls are the sandbox (shell commands: macOS refuses what's outside the
# deck) and Claude Code's read and write blocks (Claude's own tools). This
# guard explains refusals and backs up the never list, with the deny rules in
# settings.json. The operator's own commands (a line starting with !) pass
# every layer, this guard included.

set -u
set -f   # no filename expansion when splitting commands into words

HOME="${HOME:-$(cd ~ && pwd)}"

block() { printf 'Blocked by the Sublingual OS guard: %s\n' "$*" >&2; exit 2; }

UPDATES="updates are the operator's, never the agent's: ask them to type ! sos update in this session (or ~/.local/bin/sos update in Terminal)."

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

    # Updating Sublingual OS is the operator's (it rewrites these guardrails):
    # sos itself, or the installer named by its path to any program (bash …).
    [ "$word" = "sos" ] && block "$UPDATES"
    for rest in "$@"; do
        case "$rest" in */.sos/sos/sos|*/.sos/sos/install.sh) block "$UPDATES" ;; esac
    done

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

# The key folders and .env in one part of the raw command, quotes taken off
# rather than blanked: cat "$HOME/.ssh/id_rsa" is still a read of a key. A
# commit or tag message may mention them, so those parts are skipped. The same
# for the installer named by a quoted path (bash "$HOME/decks/.sos/sos/sos").
check_secrets_raw() {
    local seg rest
    seg="$(printf '%s' "$1" | tr -d "\"'")"
    # shellcheck disable=SC2086  # splitting into words is the point
    set -- $seg
    while [ $# -gt 0 ]; do
        case "$1" in
            sudo|env|xargs|command|nohup|time|exec|*=*) shift ;;
            *) break ;;
        esac
    done
    if [ "${1:-}" = git ]; then
        shift
        while [ $# -gt 0 ]; do
            case "$1" in
                -C|-c|--git-dir|--work-tree|--namespace) shift; [ $# -gt 0 ] && shift ;;
                -*) shift ;;
                *) break ;;
            esac
        done
        case "${1:-}" in commit|tag) return 0 ;; esac
    fi
    [ "${1##*/}" = sos ] && block "$UPDATES"
    # echo and printf print their words; they don't open them, so prose that
    # mentions .env or ~/.ssh passes. Only where they write is checked: the
    # word after > or >> (echo x > "$HOME/.ssh/config" stays refused).
    case "${1:-}" in
        echo|printf|*/echo|*/printf)
            local next=no target
            for rest in "$@"; do
                if [ "$next" = yes ]; then raw_word "$rest"; next=no; continue; fi
                case "$rest" in
                    *'>'*) target="${rest#*>}"; target="${target#>}"
                           if [ -n "$target" ]; then raw_word "$target"; else next=yes; fi ;;
                esac
            done
            return 0 ;;
    esac
    for rest in "$@"; do raw_word "$rest"; done
}

# raw_word WORD: the raw pass's check of one word: the installer (an update),
# the key folders, .env.
raw_word() {
    case "$1" in */.sos/sos/sos|*/.sos/sos/install.sh) block "$UPDATES" ;; esac
    case "$1" in
        *.ssh|*.ssh/*|*.aws|*.aws/*|*.gnupg|*.gnupg/*|*.config/gcloud/*)
            block "$1 is where keys and passwords live; it stays closed." ;;
    esac
    case "${1##*/}" in
        .env|.env.*) block "$1 holds secrets (.env); it stays closed." ;;
    esac
}

# Splits a command line into its parts (between ; && || | $( and `), one per line.
split_parts() { awk '{ gsub(/&&|\|\||;|\||\$\(|`/, "\n"); print }'; }

check_command() {
    local cmd line
    # Blank out quoted text so a commit message ("reset the plan") is not
    # read as a command; then put each part of the line on its own line.
    cmd="$(printf '%s' "$1" | sed -E "s/'[^']*'/ Q /g; s/\"[^\"]*\"/ Q /g" | split_parts)"
    while IFS= read -r line; do
        check_segment "$line"
    done <<EOF
$cmd
EOF
    # Second pass, over the raw text with quotes taken off: a quoted path (cat
    # "$HOME/.ssh/id_rsa", bash "$HOME/decks/.sos/sos/sos") is still a key read
    # or an update.
    cmd="$(printf '%s' "$1" | split_parts)"
    while IFS= read -r line; do
        check_secrets_raw "$line"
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
