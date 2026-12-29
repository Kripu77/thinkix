// A type alias, not an interface: Liveblocks metadata must be assignable to its index signature.
export type CommentPlace = {
  /** The last place anyone saw it, used once its element is gone. */
  x: number;
  y: number;
  elementId?: string;
  /** From the top left corner of the element's unrotated box. */
  offsetX?: number;
  offsetY?: number;
};
