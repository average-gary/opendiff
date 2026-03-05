import type { BranchInfo } from "../dispatch/types.js"

/**
 * Collect all branches (local + remote) sorted by most recent commit date.
 * Returns a flat list with remote prefix and relative date.
 */
export async function listAllBranches(cwd: string): Promise<BranchInfo[]> {
  const proc = Bun.spawn(
    [
      "git",
      "branch",
      "-a",
      "--sort=-committerdate",
      "--format=%(refname:short)\t%(committerdate:relative)",
    ],
    {
      cwd,
      stdout: "pipe",
      stderr: "pipe",
    },
  )

  const output = await new Response(proc.stdout).text()
  const exitCode = await proc.exited

  if (exitCode !== 0) {
    throw new Error("Failed to list git branches")
  }

  const currentBranch = await getCurrentBranch(cwd)

  const branches: BranchInfo[] = []
  for (const line of output.trim().split("\n")) {
    if (!line.trim()) continue

    const [name, ...dateParts] = line.split("\t")
    const relativeDate = dateParts.join("\t").trim() || "unknown"
    const trimmedName = name.trim()

    // Skip HEAD pointer entries like "origin/HEAD"
    if (trimmedName.includes("/HEAD")) continue

    // Skip current branch (we're diffing against it, not reviewing it)
    if (trimmedName === currentBranch) continue

    // Determine if remote
    const isRemote = trimmedName.includes("/")
    let remote: string | null = null
    let shortName = trimmedName

    if (isRemote) {
      const slashIdx = trimmedName.indexOf("/")
      remote = trimmedName.substring(0, slashIdx)
      shortName = trimmedName.substring(slashIdx + 1)
    }

    branches.push({
      name: trimmedName,
      isRemote,
      remote,
      shortName,
      relativeDate,
    })
  }

  return branches
}

/**
 * Get the current branch name.
 */
export async function getCurrentBranch(cwd: string): Promise<string> {
  const proc = Bun.spawn(["git", "rev-parse", "--abbrev-ref", "HEAD"], {
    cwd,
    stdout: "pipe",
    stderr: "pipe",
  })

  const output = await new Response(proc.stdout).text()
  const exitCode = await proc.exited

  if (exitCode !== 0) {
    return "HEAD" // Detached HEAD
  }

  return output.trim()
}

/**
 * Format the branch list as a numbered display string for the OpenCode TUI.
 */
export function formatBranchList(
  branches: BranchInfo[],
  currentBranch: string,
): string {
  if (branches.length === 0) {
    return "No branches found. Only uncommitted changes can be reviewed."
  }

  const lines: string[] = [
    `Current branch: ${currentBranch}`,
    `Select a base branch to diff against:`,
    "",
  ]

  for (let i = 0; i < branches.length; i++) {
    const b = branches[i]
    const num = String(i + 1).padStart(3, " ")
    const tag = b.isRemote ? `[${b.remote}]` : "[local]"
    lines.push(`  ${num}. ${b.name}  ${tag}  (${b.relativeDate})`)
  }

  lines.push("")
  lines.push("Enter the number or branch name, or use --base <branch> to skip this step.")

  return lines.join("\n")
}
