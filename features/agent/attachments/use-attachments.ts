import type { FileUIPart } from 'ai';
import { useState } from 'react';
import { MAX_FILES } from '@thinkix/ai/attachments';
import { readAttachment } from './read-attachment';

export interface AttachedFile {
  id: string;
  name: string;
  part?: FileUIPart;
}

export function useAttachments(showNotice: (notice: string | null) => void) {
  const [attached, setAttached] = useState<AttachedFile[]>([]);

  const remove = (id: string) => setAttached((current) => current.filter((file) => file.id !== id));

  const attach = async (files: File[]) => {
    const added = files.slice(0, MAX_FILES - attached.length).map((file) => ({ id: crypto.randomUUID(), file }));
    const leftOut = files.slice(added.length).map(({ name }) => `“${name}”`);
    const tooMany = leftOut.length > 0 && `You can send ${MAX_FILES} files at a time. Left out: ${leftOut.join(', ')}.`;
    showNotice(tooMany || null);
    setAttached((current) => [...current, ...added.map(({ id, file }) => ({ id, name: file.name }))]);

    const problems = await Promise.all(
      added.map(async ({ id, file }) => {
        try {
          const part = await readAttachment(file);
          setAttached((current) => current.map((entry) => (entry.id === id ? { ...entry, part } : entry)));
        } catch (error) {
          remove(id);
          return (error as Error).message;
        }
      }),
    );
    const notices = [tooMany, ...problems].filter(Boolean);
    if (notices.length > 0) showNotice(notices.join(' '));
  };

  return {
    attached,
    files: attached.flatMap(({ part }) => part ?? []),
    isReading: attached.some(({ part }) => !part),
    attach,
    remove,
    clear: () => setAttached([]),
    giveBack: (returned: AttachedFile[]) => setAttached((current) => [...returned, ...current]),
  };
}
