import { fetchAllRemotes } from "../branches/fetch.js"
import { formatBranchList, getCurrentBranch, listAllBranches } from "../branches/list.js"
import { computeRevisionRange, resolveBranchSelection } from "../branches/select.js"
import { formatBatchPrompt } from "../dispatch/batch.js"
import { createSubagentTasks } from "../dispatch/per-comment.js"
import type { BranchInfo, DispatchMode, ReviewOutput } from "../dispatch/types.js"
import { createOrAdvanceSession } from "../persistence/session.js"
import { checkTuicrInstalled } from "../tuicr/check.js"
import { launchTuicr } from "../tuicr/launcher.js"

/**
 * Parsed flags from the /diff-review command.
 */
export interface DiffReviewFlags {
  /** Explicit base branch (skips interactive picker) */
  base?: string
  /** Only review uncommitted changes */
  uncommitted?: boolean
  /** Dispatch mode override */
  dispatch?: DispatchMode
  /** Filter to specific files */
  files?: string[]
  /** tuicr theme */
  theme?: string
}

/**
 * Parse /diff-review command arguments into flags.
 *
 * Supported flags:
 *   --base <branch>       Base branch to diff against
 *   --uncommitted         Only uncommitted changes
 *   --dispatch batch|each Dispatch mode
 *   --files <a,b,c>       Filter files
 *   --theme <theme>       tuicr theme
 */
export function parseFlags(args: string): DiffReviewFlags {
  const flags: DiffReviewFlags = {}
  const parts = args.trim().split(/\s+/)

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i]
    switch (part) {
      case "--base":
        flags.base = parts[++i]
        break
      case "--uncommitted":
        flags.uncommitted = true
        break
      case "--dispatch":
        flags.dispatch = parts[++i] as DispatchMode
        break
      case "--files":
        flags.files = parts[++i]?.split(",")
        break
      case "--theme":
        flags.theme = parts[++i]
        break
    }
  }

  return flags
}

/**
 * Result of the diff-review command execution.
 */
export interface DiffReviewResult {
  /** Status of the command */
  status: "needs_branch_selection" | "review_complete" | "review_cancelled" | "error"
  /** Message to display to the user */
  message: string
  /** Branch list for selection (when status is needs_branch_selection) */
  branches?: BranchInfo[]
  /** Current branch name */
  currentBranch?: string
  /** Parsed review output (when status is review_complete) */
  review?: ReviewOutput
  /** Base branch used */
  baseBranch?: string
  /** Batch prompt ready to dispatch */
  batchPrompt?: string
  /** Per-comment subagent tasks */
  subagentTasks?: ReturnType<typeof createSubagentTasks>
}

/**
 * Execute the /diff-review command.
 *
 * Phase 1: If no --base flag, collect branches and return them for selection.
 * Phase 2: After branch selection, launch tuicr and process results.
 */
export async function executeDiffReview(
  cwd: string,
  sessionId: string,
  flags: DiffReviewFlags,
): Promise<DiffReviewResult> {
  // Step 0: Check tuicr is installed
  try {
    await checkTuicrInstalled()
  } catch (err: any) {
    return {
      status: "error",
      message: err.message,
    }
  }

  const currentBranch = await getCurrentBranch(cwd)

  // If --uncommitted, skip branch selection entirely
  if (flags.uncommitted) {
    return await launchAndProcess(cwd, sessionId, currentBranch, undefined, flags)
  }

  // If --base is provided, skip branch selection
  if (flags.base) {
    return await launchAndProcess(cwd, sessionId, currentBranch, flags.base, flags)
  }

  // No base specified — need branch selection
  // Step 1: Fetch all remotes
  await fetchAllRemotes(cwd)

  // Step 2: List all branches
  const branches = await listAllBranches(cwd)
  const branchListDisplay = formatBranchList(branches, currentBranch)

  return {
    status: "needs_branch_selection",
    message: branchListDisplay,
    branches,
    currentBranch,
  }
}

/**
 * Continue the diff-review after branch selection.
 */
export async function continueDiffReview(
  cwd: string,
  sessionId: string,
  baseBranch: string,
  flags: DiffReviewFlags,
): Promise<DiffReviewResult> {
  const currentBranch = await getCurrentBranch(cwd)
  return await launchAndProcess(cwd, sessionId, currentBranch, baseBranch, flags)
}

/**
 * Internal: launch tuicr and process the review output.
 */
async function launchAndProcess(
  cwd: string,
  sessionId: string,
  currentBranch: string,
  baseBranch: string | undefined,
  flags: DiffReviewFlags,
): Promise<DiffReviewResult> {
  // Compute revision range
  let revisions: string | undefined
  if (baseBranch) {
    revisions = await computeRevisionRange(baseBranch, cwd)
  }

  // Launch tuicr
  const review = await launchTuicr({
    cwd,
    revisions,
    theme: flags.theme,
  })

  if (!review || review.comments.length === 0) {
    return {
      status: "review_cancelled",
      message: review
        ? "Review completed with no comments. No action needed."
        : "Review cancelled — tuicr exited without exporting.",
    }
  }

  // Persist session
  const effectiveBase = baseBranch || "working-tree"
  createOrAdvanceSession(
    cwd,
    sessionId,
    effectiveBase,
    currentBranch,
    review.comments,
  )

  // Prepare dispatch artifacts
  const batchPrompt = formatBatchPrompt(review.comments, effectiveBase)
  const subagentTasks = createSubagentTasks(review.comments, effectiveBase)

  // Build summary
  const actionable = review.comments.filter((c) => c.type !== "praise")
  const summary = [
    `## Review Complete`,
    "",
    `**${review.comments.length}** comments (${actionable.length} actionable)`,
    "",
    ...review.comments.map((c) => {
      const loc = c.line
        ? c.lineEnd
          ? `${c.file}:${c.line}-${c.lineEnd}`
          : `${c.file}:${c.line}`
        : c.file
      return `${c.index}. **[${c.type.toUpperCase()}]** \`${loc}\` — ${c.body}`
    }),
    "",
    "---",
    "",
    `How would you like to proceed?`,
    `- **batch**: Address all comments in a single pass`,
    `- **each**: Create independent tasks for each comment`,
    `- Or describe what you'd like to do with these findings.`,
  ].join("\n")

  return {
    status: "review_complete",
    message: summary,
    review,
    baseBranch: effectiveBase,
    batchPrompt,
    subagentTasks,
  }
}
