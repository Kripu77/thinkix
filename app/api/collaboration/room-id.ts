import { z } from 'zod';

export const roomIdSchema = z.string().regex(/^[\w-]{1,128}$/);
