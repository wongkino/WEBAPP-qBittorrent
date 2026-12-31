/** Clipboard text, or null when the browser blocks or lacks clipboard reading. */
export async function readClipboardText(): Promise<string | null> {
  try {
    return (await navigator.clipboard.readText()).trim();
  } catch {
    return null;
  }
}
