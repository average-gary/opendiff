import type { ReviewComment, ReviewOutput } from "../dispatch/types.js"

/**
 * Parse tuicr's structured Markdown review output into ReviewComment objects.
 *
 * tuicr outputs in this format:
 *   I reviewed your code and have the following comments. Please address them.
 *
 *   Comment types: ISSUE (problems to fix), SUGGESTION (improvements), NOTE (observations), PRAISE (positive feedback)
 *
 *   1. **[ISSUE]** `src/auth.rs:42` - Magic number should be a named constant
 *   2. **[SUGGESTION]** `src/auth.rs:50-55` - This block could be refactored
 *   3. **[NOTE]** `src/auth.rs` - Consider adding unit tests
 */
export function parseTuicrOutput(raw: string): ReviewOutput {
  const comments: ReviewComment[] = []

  // Match numbered comment lines:
  //   N. **[TYPE]** `file:line` - body
  //   N. **[TYPE]** `file:line-lineEnd` - body
  //   N. **[TYPE]** `file` - body (file-level comment)
  const commentRegex =
    /^(\d+)\.\s+\*\*\[(\w+)\]\*\*\s+`([^`]+)`\s*[-–—]\s*(.+)$/gm

  let match: RegExpExecArray | null
  while ((match = commentRegex.exec(raw)) !== null) {
    const index = parseInt(match[1], 10)
    const rawType = match[2].toLowerCase()
    const fileSpec = match[3]
    const body = match[4].trim()

    // Parse type
    const type = parseCommentType(rawType)

    // Parse file:line or file:line-lineEnd
    const { file, line, lineEnd } = parseFileSpec(fileSpec)

    comments.push({ index, type, file, line, lineEnd, body })
  }

  return { comments, raw }
}

/**
 * Normalize the comment type string from tuicr output.
 */
function parseCommentType(
  raw: string,
): ReviewComment["type"] {
  switch (raw) {
    case "issue":
      return "issue"
    case "suggestion":
      return "suggestion"
    case "note":
      return "note"
    case "praise":
      return "praise"
    default:
      return "note"
  }
}

/**
 * Parse a file specification from tuicr output.
 *
 * Formats:
 *   "src/foo.ts"          → file only
 *   "src/foo.ts:42"       → file + line
 *   "src/foo.ts:42-55"    → file + line range
 */
function parseFileSpec(spec: string): {
  file: string
  line?: number
  lineEnd?: number
} {
  // Match file:line-lineEnd
  const rangeMatch = spec.match(/^(.+):(\d+)-(\d+)$/)
  if (rangeMatch) {
    return {
      file: rangeMatch[1],
      line: parseInt(rangeMatch[2], 10),
      lineEnd: parseInt(rangeMatch[3], 10),
    }
  }

  // Match file:line
  const lineMatch = spec.match(/^(.+):(\d+)$/)
  if (lineMatch) {
    return {
      file: lineMatch[1],
      line: parseInt(lineMatch[2], 10),
    }
  }

  // File only
  return { file: spec }
}
