import { describe, expect, it } from 'vitest';
import { readAttachment } from '@/features/agent/attachments/read-attachment';
import { MAX_TEXT_BYTES } from '@thinkix/ai/attachments';

const decode = (url: string) => new TextDecoder().decode(Uint8Array.from(atob(url.split(',')[1]), (c) => c.charCodeAt(0)));

describe('readAttachment', () => {
  it.each([
    ['notes.md', ''],
    ['notes.md', 'text/markdown'],
    ['data.json', 'application/json'],
    ['Dockerfile', ''],
    ['clip.ts', 'video/mp2t'],
  ])('sends %s of type "%s" as plain text under its own name', async (name, type) => {
    const { url, ...file } = await readAttachment(new File(['\uFEFF# Café ☕'], name, { type }));
    expect(file).toEqual({ type: 'file', mediaType: 'text/plain', filename: name });
    expect(url).toMatch(/^data:text\/plain;base64,/);
    expect(decode(url)).toBe('# Café ☕');
  });

  it.each([
    ['letters that are not UTF-8', 'old.csv', new Uint8Array([0x43, 0x61, 0x66, 0xe9])],
    ['another kind of file', 'plan.xlsx', new Uint8Array([0x50, 0x4b, 3, 4, 0, 0])],
    ['nothing in it', 'empty.txt', ' \n'],
    ['too much text', 'log.txt', 'a'.repeat(MAX_TEXT_BYTES + 1)],
    ['a broken document', 'plan.docx', 'not a document'],
  ])('refuses a file with %s by its name', async (_reason, name, content) => {
    await expect(readAttachment(new File([content], name))).rejects.toThrow(`“${name}”`);
  });

  it('takes a file of exactly the longest length', async () => {
    const file = await readAttachment(new File(['a'.repeat(MAX_TEXT_BYTES)], 'log.txt'));
    expect(decode(file.url)).toHaveLength(MAX_TEXT_BYTES);
  });
});
