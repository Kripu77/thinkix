import { isSignInReady } from '../auth/auth';
import { isRedisConfigured } from '../redis';

export const isMcpReady = () => isSignInReady() && isRedisConfigured() && Boolean(process.env.LIVEBLOCKS_SECRET_KEY);
