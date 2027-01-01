const QUALITY = 0.8;

export async function encodePhoto(canvas: HTMLCanvasElement): Promise<Blob> {
  const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, QUALITY));
  const webp = await encode('image/webp');
  // Safari cannot write WebP and gives a PNG, which is far bigger for a photo.
  const blob = webp?.type === 'image/webp' ? webp : await encode('image/jpeg');
  if (!blob) throw new Error('The image could not be converted');
  return blob;
}
