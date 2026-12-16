export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes) return "0 KB";
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(2) + " MB";
}

// Converts the app's internal entry notation into readable plain text for
// copying/sharing: sqrt⟪9⟫ -> sqrt(9), ⟪1⟫/⟪2⟫ -> 1/2.
export function prettyExpression(raw: unknown): string {
  let text = String(raw == null ? "" : raw).trim();
  if (!text) return "";
  try {
    if (
      typeof entryNotation === "function" &&
      !(typeof isMathLive === "function" && isMathLive())
    ) {
      text = String(entryNotation(text));
    }
  } catch (_) {}
  return text
    .replace(/\b(sqrt|cbrt|abs|Abs)⟪□⟫/g, "$1(")
    // Natural fraction template ⟪1⟫/⟪2⟫ reads best as 1/2.
    .replace(
      /⟪(-?\d+(?:\.\d+)?)⟫\s*\/\s*⟪(-?\d+(?:\.\d+)?)⟫/g,
      "$1/$2"
    )
    .replace(/⟪/g, "(")
    .replace(/⟫/g, ")")
    .replace(/□/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
