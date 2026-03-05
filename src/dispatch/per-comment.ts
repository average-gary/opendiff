import type { ReviewComment } from "./types.js"

/**
 * A single subagent task derived from one review comment.
 */
export interface SubagentTask {
  /** Task identifier (e.g., "review-1") */
  id: string
  /** The review comment this task addresses */
  comment: ReviewComment
  /** Formatted prompt for the subagent */
  prompt: string
}

/**
 * Convert each review comment into an independent subagent task.
 *
 * Each task is self-contained with all the context the agent needs
 * to address that specific finding.
 */
export function createSubagentTasks(
  comments: ReviewComment[],
  baseBranch: string,
): SubagentTask[] {
  return comments
    .filter((c) => c.type !== "praise")
    .map((c) => ({
      id: `review-${c.index}`,
      comment: c,
      prompt: formatSingleCommentPrompt(c, baseBranch),
    }))
}

/**
 * Format a single review comment into a targeted subagent prompt.
 */
function formatSingleCommentPrompt(
  comment: ReviewComment,
  baseBranch: string,
): string {
  const location = formatLocation(comment)
  const typeInstruction = getTypeInstruction(comment.type)

  const lines: string[] = [
    `# Review Comment: ${comment.type.toUpperCase()}`,
    "",
    `**Location:** ${location}`,
    `**Diff base:** \`${baseBranch}\``,
    "",
    `## Finding`,
    "",
    comment.body,
    "",
    `## Instructions`,
    "",
    typeInstruction,
    "",
  ]

  if (comment.line) {
    lines.push(
      `Start by reading \`${comment.file}\` around line ${comment.line}${comment.lineEnd ? `-${comment.lineEnd}` : ""} to understand the context, then implement the fix.`,
    )
  } else {
    lines.push(
      `Start by reading \`${comment.file}\` to understand the context, then implement the fix.`,
    )
  }

  return lines.join("\n")
}

/**
 * Get type-specific instructions for the agent.
 */
function getTypeInstruction(type: ReviewComment["type"]): string {
  switch (type) {
    case "issue":
      return "This is a **bug or problem** that needs to be fixed. Identify the root cause and implement a correct fix."
    case "suggestion":
      return "This is an **improvement suggestion**. Evaluate whether it makes sense in context and implement it if appropriate."
    case "note":
      return "This is an **observation**. Review the concern and make changes if warranted, or explain why the current approach is correct."
    case "praise":
      return "This is positive feedback. No changes needed."
  }
}

/**
 * Format a comment's file/line location for display.
 */
function formatLocation(c: ReviewComment): string {
  if (c.line && c.lineEnd) {
    return `\`${c.file}:${c.line}-${c.lineEnd}\``
  }
  if (c.line) {
    return `\`${c.file}:${c.line}\``
  }
  return `\`${c.file}\``
}
