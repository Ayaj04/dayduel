export function focusedInputScrollDelta(
  viewportY: number,
  viewportHeight: number,
  inputY: number,
  inputHeight: number,
  gap = 16,
) {
  if (viewportHeight <= 0 || inputHeight <= 0) return 0;
  const visibleHeight = viewportHeight - gap * 2;
  const topDelta = inputY - viewportY - gap;
  if (inputHeight > visibleHeight) return topDelta;
  const bottomDelta = inputY + inputHeight + gap - (viewportY + viewportHeight);
  if (bottomDelta > 0) return bottomDelta;
  if (topDelta < 0) return topDelta;
  return 0;
}
