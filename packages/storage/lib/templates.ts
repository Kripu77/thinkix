'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { db, type TemplateDto } from './db';
import { makeRoomFor } from './make-room';

export type OwnTemplate = TemplateDto;

export const useOwnTemplates = (): OwnTemplate[] | undefined =>
  useLiveQuery(() => db.templates.orderBy('updatedAt').reverse().toArray());

export const saveOwnTemplate = (name: string, elements: unknown[]) =>
  makeRoomFor(() => db.templates.put({ id: crypto.randomUUID(), name, elements, updatedAt: Date.now() }));

export const deleteOwnTemplate = (id: string) => db.templates.delete(id);

export const restoreOwnTemplate = (template: OwnTemplate) => makeRoomFor(() => db.templates.put(template));
