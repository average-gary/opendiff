/**
 * Structured representation of a single review comment from tuicr output.
 */
export interface ReviewComment {
  /** Comment index (1-based, from tuicr's numbered output) */
  index: number
  /** Comment type as categorized in tuicr */
  type: "issue" | "suggestion" | "note" | "praise"
  /** File path relative to repo root */
  file: string
  /** Start line number (undefined for file-level comments) */
  line?: number
  /** End line number (undefined for single-line or file-level comments) */
  lineEnd?: number
  /** The comment body text */
  body: string
}

/**
 * Parsed review output from a tuicr session.
 */
export interface ReviewOutput {
  /** All parsed comments */
  comments: ReviewComment[]
  /** Raw Markdown output from tuicr */
  raw: string
}

/**
 * How to dispatch review comments to the agent.
 */
export type DispatchMode = "batch" | "each"

/**
 * Branch info as collected from git.
 */
export interface BranchInfo {
  /** Full ref name (e.g., "origin/main", "feature/foo") */
  name: string
  /** Whether this is a remote-tracking branch */
  isRemote: boolean
  /** Remote name (e.g., "origin") or null for local branches */
  remote: string | null
  /** Short branch name without remote prefix */
  shortName: string
  /** Relative commit date (e.g., "2 hours ago") */
  relativeDate: string
}

/**
 * Configuration for the opendiff plugin.
 */
export interface OpendiffConfig {
  /** Default dispatch mode: "batch" or "each" */
  default_dispatch: DispatchMode
  /** tuicr theme to use */
  tuicr_theme?: string
}

/**
 * A persisted review session.
 */
export interface ReviewSession {
  /** Session ID (matches OpenCode session) */
  sessionId: string
  /** Base branch used for the diff */
  baseBranch: string
  /** Current branch at time of review */
  headBranch: string
  /** Review round number (1-based) */
  round: number
  /** Comments from all rounds */
  rounds: ReviewRound[]
  /** Timestamp of last update */
  updatedAt: string
}

/**
 * A single round of review within a session.
 */
export interface ReviewRound {
  /** Round number */
  round: number
  /** Comments from this round */
  comments: ReviewComment[]
  /** Timestamp */
  timestamp: string
}
