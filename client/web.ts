interface AnimatableElement {
  animate?: (
    frames: { transform: string }[],
    options: { duration: number; iterations: number },
  ) => { cancel(): void };
}

/** Repeats a transform with the browser's own animation, which costs no script time per frame. */
export function loopTransform(node: unknown, from: string, to: string, duration: number): () => void {
  const animation = (node as AnimatableElement | null)?.animate?.(
    [{ transform: from }, { transform: to }],
    { duration, iterations: Infinity },
  );
  return () => animation?.cancel();
}

const HIGHLIGHT_MS = 1600;

interface PageElement {
  closest(selector: string): PageElement | null;
  querySelectorAll(selector: string): ArrayLike<PageElement>;
  getAttribute(name: string): string | null;
  scrollIntoView(options: { block: "start"; behavior: "auto" | "smooth" }): void;
  animate?: (frames: { backgroundColor: string }[], duration: number) => unknown;
}

/**
 * Scrolls the chat that contains `node` to the start of its last reply. Paseo has no API for this, so
 * it reads the host's own markup and returns false when that markup is not there.
 */
export function showLastReply(node: unknown, color: string, still: boolean): boolean {
  const chat = (node as PageElement | null)?.closest('[data-testid="agent-chat-scroll"]');
  const last = chat && Array.from(chat.querySelectorAll('[data-testid="assistant-message"]')).at(-1);
  if (!chat || !last) return false;
  // A long reply is split over several rows with the same message ID.
  const id = last.closest("[data-message-id]")?.getAttribute("data-message-id");
  const rows = Array.from(chat.querySelectorAll("[data-message-id]")).filter(
    (row) => id && row.getAttribute("data-message-id") === id,
  );
  const targets = rows.length > 0 ? rows : [last];
  targets[0]?.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" });
  for (const target of targets) {
    target.animate?.([{ backgroundColor: color }, { backgroundColor: "transparent" }], HIGHLIGHT_MS);
  }
  return true;
}
