import type { BranchInfo } from "../dispatch/types.js"

/**
 * Resolve a user's branch selection input to a BranchInfo.
 *
 * Accepts:
 *   - A number (1-based index into the branch list)
 *   - A branch name (exact or partial match)
 *
 * Returns the matched BranchInfo or null if no match.
 */
export function resolveBranchSelection(
  input: string,
  branches: BranchInfo[],
): BranchInfo | null {
  const trimmed = input.trim()
  if (!trimmed) return null

  // Try numeric index first
  const num = parseInt(trimmed, 10)
  if (!isNaN(num) && num >= 1 && num <= branches.length) {
    return branches[num - 1]
  }

  // Try exact match on full name
  const exactMatch = branches.find(
    (b) => b.name === trimmed || b.shortName === trimmed,
  )
  if (exactMatch) return exactMatch

  // Try partial / prefix match
  const partialMatches = branches.filter(
    (b) =>
      b.name.includes(trimmed) || b.shortName.includes(trimmed),
  )
  if (partialMatches.length === 1) {
    return partialMatches[0]
  }

  return null
}

/**
 * Compute the git revision range for diffing the current branch against a base.
 * Uses three-dot notation (merge-base diff), which is what PRs typically show.
 */
export async function computeRevisionRange(
  baseBranch: string,
  cwd: string,
): Promise<string> {
  // Find the merge base
  const proc = Bun.spawn(["git", "merge-base", baseBranch, "HEAD"], {
    cwd,
    stdout: "pipe",
    stderr: "pipe",
  })

  const output = await new Response(proc.stdout).text()
  const exitCode = await proc.exited

  if (exitCode !== 0) {
    // Fallback: use the branch directly with two-dot notation
    return `${baseBranch}..HEAD`
  }

  const mergeBase = output.trim()
  return `${mergeBase}..HEAD`
}
