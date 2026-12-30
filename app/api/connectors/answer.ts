import { answerSignedIn } from '../signed-in';

export type ConnectorContext = { params: Promise<{ id: string }> };

export const answer = answerSignedIn('connectors', 60);
