/**
 * Run `git fetch --all` to update all remote-tracking refs.
 * Silently succeeds if no remotes are configured.
 */
export async function fetchAllRemotes(cwd: string): Promise<void> {
  try {
    const proc = Bun.spawn(["git", "fetch", "--all", "--prune"], {
      cwd,
      stdout: "pipe",
      stderr: "pipe",
    })
    await proc.exited
    // We don't throw on failure — if there are no remotes, that's fine.
    // The branch listing will just show local branches.
  } catch {
    // Silently ignore fetch failures (e.g., offline, no remotes)
  }
}
