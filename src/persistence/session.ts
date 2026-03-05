import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs"
import { join } from "path"
import type { ReviewComment, ReviewRound, ReviewSession } from "../dispatch/types.js"

const REVIEWS_DIR = ".opencode/reviews"

/**
 * Get the reviews directory path for a given project root.
 */
function getReviewsDir(projectRoot: string): string {
  return join(projectRoot, REVIEWS_DIR)
}

/**
 * Get the session file path.
 */
function getSessionPath(projectRoot: string, sessionId: string): string {
  return join(getReviewsDir(projectRoot), sessionId, "state.json")
}

/**
 * Load an existing review session, or return null if none exists.
 */
export function loadSession(
  projectRoot: string,
  sessionId: string,
): ReviewSession | null {
  const sessionPath = getSessionPath(projectRoot, sessionId)
  if (!existsSync(sessionPath)) {
    return null
  }

  try {
    const raw = readFileSync(sessionPath, "utf-8")
    return JSON.parse(raw) as ReviewSession
  } catch {
    return null
  }
}

/**
 * Save a review session to disk.
 */
export function saveSession(
  projectRoot: string,
  session: ReviewSession,
): void {
  const sessionDir = join(getReviewsDir(projectRoot), session.sessionId)
  mkdirSync(sessionDir, { recursive: true })

  const sessionPath = join(sessionDir, "state.json")
  writeFileSync(sessionPath, JSON.stringify(session, null, 2), "utf-8")

  // Also save individual round file
  const currentRound = session.rounds[session.rounds.length - 1]
  if (currentRound) {
    const roundPath = join(
      sessionDir,
      `round-${String(currentRound.round).padStart(3, "0")}.json`,
    )
    writeFileSync(roundPath, JSON.stringify(currentRound, null, 2), "utf-8")

    // Save markdown summary for the round
    const mdPath = join(
      sessionDir,
      `round-${String(currentRound.round).padStart(3, "0")}.md`,
    )
    writeFileSync(mdPath, formatRoundMarkdown(currentRound, session), "utf-8")
  }
}

/**
 * Create a new review session or advance to the next round.
 */
export function createOrAdvanceSession(
  projectRoot: string,
  sessionId: string,
  baseBranch: string,
  headBranch: string,
  comments: ReviewComment[],
): ReviewSession {
  const existing = loadSession(projectRoot, sessionId)

  if (existing) {
    // Advance to next round
    const nextRound = existing.round + 1
    const round: ReviewRound = {
      round: nextRound,
      comments,
      timestamp: new Date().toISOString(),
    }
    existing.rounds.push(round)
    existing.round = nextRound
    existing.updatedAt = new Date().toISOString()
    saveSession(projectRoot, existing)
    return existing
  }

  // Create new session
  const round: ReviewRound = {
    round: 1,
    comments,
    timestamp: new Date().toISOString(),
  }

  const session: ReviewSession = {
    sessionId,
    baseBranch,
    headBranch,
    round: 1,
    rounds: [round],
    updatedAt: new Date().toISOString(),
  }

  saveSession(projectRoot, session)
  return session
}

/**
 * Format a round's comments as Markdown summary.
 */
function formatRoundMarkdown(
  round: ReviewRound,
  session: ReviewSession,
): string {
  const lines: string[] = [
    `# Review Round ${round.round}`,
    "",
    `- **Session:** ${session.sessionId}`,
    `- **Base:** ${session.baseBranch}`,
    `- **Head:** ${session.headBranch}`,
    `- **Time:** ${round.timestamp}`,
    `- **Comments:** ${round.comments.length}`,
    "",
    "---",
    "",
  ]

  for (const c of round.comments) {
    const loc = c.line
      ? c.lineEnd
        ? `${c.file}:${c.line}-${c.lineEnd}`
        : `${c.file}:${c.line}`
      : c.file

    lines.push(`${c.index}. **[${c.type.toUpperCase()}]** \`${loc}\` - ${c.body}`)
  }

  return lines.join("\n")
}
