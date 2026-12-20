#!/usr/bin/env bash
# PreToolUse hook for read-only subagents (reviewer, verifier-style jobs).
# Allows a Bash command only if every part of it is a known read-only command.
# Exit 2 blocks the call and tells the agent why. Anything it can't judge is refused.
input=$(cat)
printf '%s' "$input" | python3 -c '
import json, re, shlex, sys

cmd = json.load(sys.stdin).get("tool_input", {}).get("command", "")

def block(why):
    print(f"Blocked (read-only): {why}. Report the finding as unconfirmed and say what would confirm it.", file=sys.stderr)
    sys.exit(2)

if not cmd.strip():
    sys.exit(0)
if "$(" in cmd or "`" in cmd:
    block("command substitution is not allowed")
# Only these redirections are allowed.
stripped = re.sub(r"2>/dev/null|2>&1|>/dev/null", "", cmd)
if ">" in stripped:
    block("writing to a file is not allowed")
if re.search(r"(^|[\s/])\.env(\.|\s|$)", cmd) and ".env.example" not in cmd:
    block(".env is never read")

SAFE = {"ls", "cat", "head", "tail", "wc", "grep", "rg", "find", "sort", "uniq",
        "cut", "diff", "file", "stat", "pwd", "echo", "tree", "jq", "awk", "sed"}
GIT_SAFE = {"diff", "log", "show", "status", "branch", "merge-base", "rev-parse",
            "ls-files", "grep", "blame", "shortlog", "describe", "tag"}

for part in re.split(r"\|\||&&|\||;", cmd):
    part = part.strip()
    if not part:
        continue
    try:
        words = shlex.split(part)
    except ValueError:
        block("could not parse the command")
    prog = words[0]
    if prog == "git":
        sub = next((w for w in words[1:] if not w.startswith("-")), "")
        if sub not in GIT_SAFE:
            block(f"git {sub} can change the repo")
        if sub in {"branch", "tag"} and any(w in {"-d", "-D", "-m", "-M", "--delete", "-f"} for w in words):
            block(f"git {sub} with that option changes the repo")
    elif prog == "find":
        if any(w in {"-delete", "-exec", "-execdir", "-ok", "-fprint", "-fls"} for w in words):
            block("find may only list files")
    elif prog == "sed":
        if any(w.startswith("-i") or w == "--in-place" for w in words):
            block("sed may not edit in place")
    elif prog == "awk":
        if "system(" in part or "print >" in part:
            block("awk may only read")
    elif prog not in SAFE:
        block(f"{prog} is not on the read-only list")
sys.exit(0)
'
