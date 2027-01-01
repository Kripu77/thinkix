import { z } from 'zod';

export const MAX_REQUEST_BYTES = 4_450_000;
export const MAX_FILES = 5;
export const MAX_TEXT_BYTES = 100_000;

const toBase64Length = (bytes: number) => Math.ceil(bytes / 3) * 4;

function describeFile<const Type extends string>(mediaType: Type, maxBytes: number) {
  const start = `data:${mediaType};base64,`;
  return z.strictObject({
    type: z.literal('file'),
    mediaType: z.literal(mediaType),
    filename: z.string().min(1).max(255),
    url: z.string().startsWith(start).max(start.length + toBase64Length(maxBytes)),
  });
}

export const pictureSchema = z.union([
  describeFile('image/webp', MAX_REQUEST_BYTES),
  describeFile('image/jpeg', MAX_REQUEST_BYTES),
]);

export const attachmentSchema = z.union([describeFile('text/plain', MAX_TEXT_BYTES), pictureSchema]);

export type Attachment = z.infer<typeof attachmentSchema>;
