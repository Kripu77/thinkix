import { answer, requireUserId } from './answer';
import { listConnectedApps } from './connected-apps';

export const GET = (request: Request) => answer(async () => ({ apps: await listConnectedApps(await requireUserId(request)) }));
