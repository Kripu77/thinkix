const REDRAW_PAUSE_MS = 150;
const DRAWING_CHANGES = { attributes: true, characterData: true, childList: true, subtree: true };

export function watchDrawings(drawings: Element[], redraw: () => void) {
  const timer: { id?: ReturnType<typeof setTimeout> } = {};
  const redrawAfterPause = () => {
    clearTimeout(timer.id);
    timer.id = setTimeout(redraw, REDRAW_PAUSE_MS);
  };
  // Text and themes are drawn a moment after their data changes.
  const observer = new MutationObserver(redrawAfterPause);
  drawings.forEach((drawing) => observer.observe(drawing, DRAWING_CHANGES));
  const stop = () => {
    clearTimeout(timer.id);
    observer.disconnect();
  };
  return { redrawAfterPause, stop };
}
