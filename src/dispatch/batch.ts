import type { ReviewComment } from "./types.js"

/**
 * Format all review comments into a single structured prompt for batch dispatch.
 *
 * The agent receives all comments at once and is asked to address them
 * in a single pass.
 */
export function formatBatchPrompt(
  comments: ReviewComment[],
  baseBranch: string,
): string {
  if (comments.length === 0) {
    return "No review comments to address."
  }

  const actionable = comments.filter((c) => c.type !== "praise")
  const praiseCount = comments.length - actionable.length

  const lines: string[] = [
    "# Code Review Findings",
    "",
    `The following review comments were left while reviewing the diff against \`${baseBranch}\`.`,
    `Total comments: ${comments.length} (${actionable.length} actionable${praiseCount > 0 ? `, ${praiseCount} praise` : ""})`,
    "",
    "Please address each actionable comment. For each one:",
    "1. Read the referenced file and lines",
    "2. Understand the issue or suggestion",
    "3. Implement the fix or improvement",
    "4. Briefly explain what you changed",
    "",
    "---",
    "",
  ]

  for (const c of comments) {
    const location = formatLocation(c)
    const typeTag = `[${c.type.toUpperCase()}]`
    lines.push(`### ${c.index}. ${typeTag} ${location}`)
    lines.push("")
    lines.push(c.body)
    lines.push("")
  }

  return lines.join("\n")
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
