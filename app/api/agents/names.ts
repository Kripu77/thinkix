import { z } from 'zod';

const nameSchema = z.string().transform((name) => name.replace(/[\s\0]+/g, ' ').trim().slice(0, 200));

export const formatTime = (time: Date) => `${time.toISOString().slice(0, 16).replace('T', ' ')} UTC`;

export const boardNameSchema = nameSchema.transform((name) => name || 'Untitled');
export const personNameSchema = nameSchema.transform((name) => name.slice(0, 60) || 'Someone');
