import type { ReviewOutput } from "../dispatch/types.js"
import { parseTuicrOutput } from "./parser.js"

/**
 * Options for launching tuicr.
 */
export interface LaunchOptions {
  /** Working directory (repo root) */
  cwd: string
  /** Git revision range (e.g., "abc123..HEAD") */
  revisions?: string
  /** tuicr theme override */
  theme?: string
}

/**
 * Launch tuicr in the terminal and capture the structured review output.
 *
 * tuicr is launched with --stdout so the review output goes to stdout
 * instead of the clipboard. The plugin captures this output when tuicr exits.
 *
 * The process inherits stdin and stderr so the user can interact with the TUI
 * normally. Only stdout is captured.
 */
export async function launchTuicr(
  options: LaunchOptions,
): Promise<ReviewOutput | null> {
  const args: string[] = ["tuicr", "--stdout"]

  if (options.revisions) {
    args.push("-r", options.revisions)
  }

  if (options.theme) {
    args.push("--theme", options.theme)
  }

  const proc = Bun.spawn(args, {
    cwd: options.cwd,
    stdin: "inherit",
    stdout: "pipe",
    stderr: "inherit",
  })

  const stdout = await new Response(proc.stdout).text()
  const exitCode = await proc.exited

  // User quit without exporting (no :wq or :clip, just :q)
  if (exitCode !== 0 || !stdout.trim()) {
    return null
  }

  return parseTuicrOutput(stdout)
}
