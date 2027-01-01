const CHANGES = {
  fill: ['scribbled fill is now solid', 'scribbled fills are now solid'],
  arrowhead: ['arrowhead is now a plain one', 'arrowheads are now plain ones'],
  corner: ['rounded diamond now has sharp corners', 'rounded diamonds now have sharp corners'],
  soft: ['sharp diamond now has soft corners', 'sharp diamonds now have soft corners'],
  centred: ['text at the top or bottom of its shape is now in the middle', 'texts at the top or bottom of their shapes are now in the middle'],
  smaller: ['text is now smaller', 'texts are now smaller'],
  font: ['text is now in a plainer font', 'texts are now in a plainer font'],
  pen: ['pen stroke now has one width', 'pen strokes now have one width'],
  locked: ['locked item can now be moved', 'locked items can now be moved'],
  loose: ['line is no longer attached to a frame', 'lines are no longer attached to a frame'],
  clipped: ['item now shows past the edge of its frame', 'items now show past the edge of their frame'],
  date: ['sticky note lost its date', 'sticky notes lost their date'],
  embed: ['web page is now a link', 'web pages are now links'],
  link: ['link could not be kept', 'links could not be kept'],
  picture: ['picture could not be added', 'pictures could not be added'],
  square: ['picture now has square corners', 'pictures now have square corners'],
  solid: ['faded video is now solid', 'faded videos are now solid'],
  background: ['background colour was left out', 'background colours were left out'],
  broken: ['item could not be drawn, so it was left out', 'items could not be drawn, so they were left out'],
  unknown: ['item is a kind we do not know, so it was left out', 'items are a kind we do not know, so they were left out'],
};

type Change = keyof typeof CHANGES;

export class Changes {
  private readonly counts = new Map<Change, number>();

  add(change: Change, count = 1): void {
    if (count > 0) this.counts.set(change, (this.counts.get(change) ?? 0) + count);
  }

  list(): string[] {
    return [...this.counts].map(([change, count]) => `${count} ${CHANGES[change][count === 1 ? 0 : 1]}`);
  }
}
