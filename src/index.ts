import type { Plugin } from "@opencode-ai/plugin"
import { tool } from "@opencode-ai/plugin"

import { fetchAllRemotes } from "./branches/fetch.js"
import { formatBranchList, getCurrentBranch, listAllBranches } from "./branches/list.js"
import { computeRevisionRange, resolveBranchSelection } from "./branches/select.js"
import {
  continueDiffReview,
  executeDiffReview,
  parseFlags,
} from "./commands/diff-review.js"
import { formatBatchPrompt } from "./dispatch/batch.js"
import { createSubagentTasks } from "./dispatch/per-comment.js"
import type { BranchInfo, DispatchMode } from "./dispatch/types.js"
import { DIFF_REVIEWER_SYSTEM_PROMPT } from "./agents/diff-reviewer.js"
import { checkTuicrInstalled } from "./tuicr/check.js"
import { launchTuicr } from "./tuicr/launcher.js"
import { parseTuicrOutput } from "./tuicr/parser.js"
import { createOrAdvanceSession, loadSession } from "./persistence/session.js"

/**
 * opendiff — OpenCode plugin for terminal-based diff review with inline
 * comments and subagent dispatch.
 *
 * Integrates tuicr (https://github.com/agavra/tuicr) for a GitHub-style
 * diff review experience directly in the terminal. Review comments are
 * parsed and can be dispatched to the agent in batch or per-comment mode.
 *
 * Usage:
 *   Add "opendiff" to the "plugin" array in your opencode.json.
 *
 * Commands:
 *   /diff-review              — Interactive branch picker, then launch tuicr
 *   /diff-review --base main  — Diff against a specific branch
 *   /diff-review --uncommitted — Review only uncommitted changes
 */
export const Opendiff: Plugin = async ({ project, client, $, directory, worktree }) => {
  // State: track pending branch selection across the conversational flow
  let pendingBranches: BranchInfo[] | null = null
  let pendingFlags: ReturnType<typeof parseFlags> = {}
  let lastReviewBaseBranch: string | null = null
  let lastReviewBatchPrompt: string | null = null
  let lastReviewSubagentTasks: ReturnType<typeof createSubagentTasks> | null = null

  const cwd = worktree || directory

  return {
    agent: {
      "diff-reviewer": {
        systemPrompt: DIFF_REVIEWER_SYSTEM_PROMPT,
      },
    },

    tool: {
      /**
       * diff_review: Launch the full diff review workflow.
       *
       * Handles: fetch remotes → list branches → user selects base →
       * launch tuicr → capture output → present findings.
       */
      diff_review: tool({
        description: [
          "Start a diff review session. Fetches all remotes, lists branches",
          "sorted by recent activity, and launches tuicr for terminal-based",
          "code review with inline comments.",
          "",
          "Flags:",
          "  --base <branch>   Diff against a specific branch (skips picker)",
          "  --uncommitted     Review only uncommitted changes",
          "  --dispatch batch|each   Set dispatch mode",
          "  --theme <theme>   tuicr color theme",
        ].join("\n"),
        args: {
          flags: tool.schema
            .string()
            .optional()
            .describe(
              'Command flags, e.g. "--base origin/main" or "--uncommitted"',
            ),
        },
        async execute(args, context) {
          const flags = parseFlags(args.flags || "")
          pendingFlags = flags

          const result = await executeDiffReview(
            cwd,
            context.sessionID,
            flags,
          )

          if (result.status === "needs_branch_selection") {
            pendingBranches = result.branches || null
            return result.message
          }

          if (result.status === "review_complete") {
            lastReviewBaseBranch = result.baseBranch || null
            lastReviewBatchPrompt = result.batchPrompt || null
            lastReviewSubagentTasks = result.subagentTasks || null
            pendingBranches = null
            return result.message
          }

          // error or cancelled
          pendingBranches = null
          return result.message
        },
      }),

      /**
       * select_branch: Complete branch selection after diff_review lists branches.
       */
      select_branch: tool({
        description: [
          "Select a base branch from the list presented by diff_review.",
          "Pass the number or branch name the user chose.",
          "This continues the diff review workflow by launching tuicr.",
        ].join("\n"),
        args: {
          selection: tool.schema
            .string()
            .describe("Branch number or name from the list"),
        },
        async execute(args, context) {
          if (!pendingBranches) {
            return "No pending branch selection. Run diff_review first."
          }

          const match = resolveBranchSelection(args.selection, pendingBranches)
          if (!match) {
            return [
              `Could not resolve "${args.selection}" to a branch.`,
              "Try a number from the list or an exact branch name.",
            ].join("\n")
          }

          const selectedBranch = match.name
          pendingBranches = null

          const result = await continueDiffReview(
            cwd,
            context.sessionID,
            selectedBranch,
            pendingFlags,
          )

          if (result.status === "review_complete") {
            lastReviewBaseBranch = result.baseBranch || null
            lastReviewBatchPrompt = result.batchPrompt || null
            lastReviewSubagentTasks = result.subagentTasks || null
            return result.message
          }

          return result.message
        },
      }),

      /**
       * dispatch_review: Act on review findings.
       *
       * Batch mode: returns all comments as a single structured prompt.
       * Per-comment mode: returns individual subagent task prompts.
       */
      dispatch_review: tool({
        description: [
          "Dispatch review findings for the agent to act on.",
          "Use after a diff_review session that produced comments.",
          "",
          'Mode "batch": returns a single prompt with all comments.',
          'Mode "each": returns individual task prompts per comment.',
        ].join("\n"),
        args: {
          mode: tool.schema
            .enum(["batch", "each"])
            .describe('Dispatch mode: "batch" for all-at-once, "each" for per-comment tasks'),
        },
        async execute(args) {
          if (args.mode === "batch") {
            if (!lastReviewBatchPrompt) {
              return "No review findings to dispatch. Run diff_review first."
            }
            return lastReviewBatchPrompt
          }

          // "each" mode
          if (!lastReviewSubagentTasks || lastReviewSubagentTasks.length === 0) {
            return "No actionable review findings to dispatch. Run diff_review first."
          }

          const taskSummary = lastReviewSubagentTasks
            .map((t) => {
              return [
                `--- Task ${t.id} ---`,
                t.prompt,
                "",
              ].join("\n")
            })
            .join("\n")

          return [
            `${lastReviewSubagentTasks.length} subagent tasks ready:`,
            "",
            taskSummary,
            "Process each task above independently.",
          ].join("\n")
        },
      }),

      /**
       * list_branches: Utility tool to list all available branches.
       * Useful when the agent needs to know what branches exist
       * without launching a full review.
       */
      list_branches: tool({
        description:
          "Fetch all remotes and list all branches (local + remote) sorted by most recent commit. Useful for seeing what's available to diff against.",
        args: {},
        async execute() {
          await fetchAllRemotes(cwd)
          const branches = await listAllBranches(cwd)
          const currentBranch = await getCurrentBranch(cwd)
          return formatBranchList(branches, currentBranch)
        },
      }),
    },
  }
}
