/**
 * Verify that tuicr is installed and accessible on the system PATH.
 * Returns the version string if found, or throws with install instructions.
 */
export async function checkTuicrInstalled(): Promise<string> {
  try {
    const proc = Bun.spawn(["tuicr", "--version"], {
      stdout: "pipe",
      stderr: "pipe",
    })
    const output = await new Response(proc.stdout).text()
    const exitCode = await proc.exited
    if (exitCode !== 0) {
      throw new Error("tuicr exited with non-zero status")
    }
    return output.trim()
  } catch {
    throw new Error(
      [
        "tuicr is not installed or not found on PATH.",
        "",
        "Install it with one of:",
        "  brew install agavra/tap/tuicr",
        "  cargo install tuicr",
        "",
        "Or download from: https://github.com/agavra/tuicr/releases",
      ].join("\n"),
    )
  }
}
