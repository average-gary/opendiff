# opendiff

Terminal-based diff review for [OpenCode](https://opencode.ai) with inline comments and AI-powered fix dispatch.

Stop context-switching to GitHub for every code review. Review diffs in your terminal with [tuicr](https://github.com/agavra/tuicr), leave inline comments with vim keybindings, and dispatch fixes to the AI agent — all without leaving OpenCode.

## How it works

```
/diff-review
    → fetches all remotes
    → lists every branch (local + remote), sorted by most recent commit
    → you pick the base branch to diff against
    → tuicr opens with a GitHub-style diff view in your terminal
    → you review code, leave inline comments (line-level or range)
    → you export your review
    → opendiff parses your findings into structured data
    → you choose: batch (fix everything at once) or each (per-comment subagent tasks)
    → the agent acts on your review
```

## Install

### Prerequisites

You need [tuicr](https://github.com/agavra/tuicr) installed:

```bash
# macOS/Linux
brew install agavra/tap/tuicr

# or via cargo
cargo install tuicr

# or via mise
mise use github:agavra/tuicr
```

### Add the plugin

In your `opencode.json`:

```json
{
  "plugin": ["opendiff"]
}
```

Restart OpenCode. The plugin auto-installs from npm.

## Usage

### Interactive branch picker (default)

```
/diff-review
```

This will:
1. Run `git fetch --all` to update remote refs
2. Show all branches (local + every remote) sorted by most recent commit
3. You pick the base branch by number or name
4. tuicr launches with the computed diff range

### Diff against a specific branch

```
/diff-review --base origin/main
```

### Review uncommitted changes only

```
/diff-review --uncommitted
```

### With a tuicr theme

```
/diff-review --base origin/main --theme catppuccin-mocha
```

## Review workflow

Once tuicr opens, you get a full GitHub-style diff viewer in your terminal:

- **Navigate** with `j/k`, `Ctrl-d/u`, `g/G`
- **Jump between files** with `{/}`, between hunks with `[/]`
- **Leave comments** with `c` (line) or `C` (file-level)
- **Select ranges** with `v`/`V` then `c` to comment on multiple lines
- **Categorize** comments as ISSUE, SUGGESTION, NOTE, or PRAISE
- **Mark files reviewed** with `r`
- **Export** with `:wq` or `y` (copies to clipboard / stdout)

When you exit, opendiff catches the structured output and presents a summary:

```
## Review Complete

**5** comments (4 actionable)

1. **[ISSUE]** `src/auth.ts:42` — Magic number should be a named constant
2. **[SUGGESTION]** `src/auth.ts:50-55` — Extract this block into a helper function
3. **[NOTE]** `src/utils.ts` — Consider adding unit tests for edge cases
4. **[ISSUE]** `src/db.ts:18` — Missing error handling on query failure
5. **[PRAISE]** `src/api.ts:100-120` — Clean separation of concerns here

How would you like to proceed?
- batch: Address all comments in a single pass
- each: Create independent tasks for each comment
```

## Dispatch modes

### Batch

All comments go to the agent as a single structured prompt. The agent reads each file/line reference, understands the finding, and fixes everything in one pass.

### Per-comment (each)

Each actionable comment becomes an independent subagent task with:
- The exact file and line range
- The comment type (ISSUE/SUGGESTION/NOTE)
- Type-specific instructions (e.g., "This is a bug — identify root cause and fix")
- Full context for the agent to act on

PRAISE comments are skipped (no action needed).

## Tools

The plugin registers these tools that the agent can call:

| Tool | Description |
|------|-------------|
| `diff_review` | Full workflow: fetch remotes, list branches, launch tuicr, parse output |
| `select_branch` | Resolve branch selection after `diff_review` presents the list |
| `dispatch_review` | Dispatch findings in `batch` or `each` mode |
| `list_branches` | List all branches without starting a review |

## Agent mode

Tab into the **diff-reviewer** agent for a guided review experience. The agent knows how to:
- Launch and manage review sessions
- Present findings with context
- Dispatch fixes and suggest follow-up rounds
- Track multi-round review progress

## Session persistence

Review state is saved to `.opencode/reviews/<session>/`:

```
.opencode/reviews/
  abc123/
    state.json          # Full session state across rounds
    round-001.json      # Round 1 findings
    round-001.md        # Round 1 markdown summary
    round-002.json      # Round 2 findings (after fixes)
    ...
```

Running `/diff-review` again in the same session continues the review. Previous findings carry over so you can track what's been addressed.

## Flags

| Flag | Description |
|------|-------------|
| `--base <branch>` | Skip the branch picker, diff against this branch |
| `--uncommitted` | Review only uncommitted working tree changes |
| `--dispatch batch\|each` | Set dispatch mode upfront |
| `--theme <theme>` | tuicr theme (`dark`, `light`, `catppuccin-mocha`, `gruvbox-dark`, etc.) |

## Development

```bash
bun install
bun run build        # Build plugin
bun run typecheck    # Type-check
bun run dev          # Watch mode
```

## Credits

- [tuicr](https://github.com/agavra/tuicr) — the TUI diff viewer that makes this possible
- [OpenCode](https://opencode.ai) — the AI coding agent platform
- [opencode-diffs](https://github.com/oorestisime/opencode-diffs) — inspiration for the browser-based review approach
- [opencode-review-helper](https://github.com/shamashel/opencode-review-helper) — inspiration for review ordering and impact analysis

## License

MIT
