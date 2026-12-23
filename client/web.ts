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
