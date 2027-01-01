import { attachmentSchema, MAX_TEXT_BYTES, type Attachment } from '@thinkix/ai/attachments';
import { readFileAsURL } from '@/features/board/plugins/add-image-interactions';
import { shrinkImage } from '../tools/read-image';

const SCAN = 'This PDF is a scan, so there’s no text to read. Try a screenshot of the page.';

const describeUnknown = (name: string) =>
  `Thinkix can’t read “${name}”. It takes pictures, PDF, Word (.docx) and text saved as UTF-8.`;
const describeBroken = (name: string) => `Thinkix can’t open “${name}”. It may be damaged or locked.`;
const refuseLength = (name: string) =>
  new Error(`“${name}” has more than ${MAX_TEXT_BYTES / 1000} KB of text. Try a shorter part of it.`);

const isPicture = ({ type }: File) => type.startsWith('image/');
const isPdf = ({ name }: File) => /\.pdf$/i.test(name);
const isWord = ({ name }: File) => /\.docx$/i.test(name);

async function readPdf(file: File): Promise<string> {
  const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).href;
  const loading = getDocument({ data: await file.arrayBuffer() });
  try {
    const pdf = await loading.promise;
    const readPage = async (number: number) => {
      const { items } = await (await pdf.getPage(number)).getTextContent();
      return items.map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : '') : '')).join('');
    };
    const pages = await Promise.all(Array.from({ length: pdf.numPages }, (_, index) => readPage(index + 1)));
    if (!pages.some((page) => page.trim())) return '';
    return pages.map((page, index) => `Page ${index + 1}\n${page}`).join('\n\n');
  } finally {
    await loading.destroy();
  }
}

async function readWord(file: File): Promise<string> {
  const { default: mammoth } = await import('mammoth');
  const convertImage = mammoth.images.imgElement(async () => ({ src: '' }));
  const { value } = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() }, { convertImage });
  return value;
}

async function readText(file: File): Promise<string> {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
  if (text.includes('\0')) throw new Error('This is not text');
  return text;
}

async function readContent(file: File): Promise<Blob | string> {
  if (isPicture(file)) return shrinkImage(await readFileAsURL(file), 'white');
  if (isPdf(file)) return readPdf(file);
  if (isWord(file)) return readWord(file);
  return readText(file);
}

export async function readAttachment(file: File): Promise<Attachment> {
  const { name } = file;
  const isPlain = !isPicture(file) && !isPdf(file) && !isWord(file);
  if (isPlain && file.size > MAX_TEXT_BYTES) throw refuseLength(name);

  const content = await readContent(file).catch((cause) => {
    throw new Error(isPlain ? describeUnknown(name) : describeBroken(name), { cause });
  });
  if (typeof content === 'string' && !content.trim()) throw new Error(isPdf(file) ? SCAN : `“${name}” is empty.`);

  const blob = typeof content === 'string' ? new Blob([content], { type: 'text/plain' }) : content;
  if (blob.type === 'text/plain' && blob.size > MAX_TEXT_BYTES) throw refuseLength(name);
  return attachmentSchema.parse({ type: 'file', mediaType: blob.type, filename: name, url: await readFileAsURL(blob) });
}
