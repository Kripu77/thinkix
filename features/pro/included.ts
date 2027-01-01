import { MONTHLY_MESSAGES } from '@/features/usage/monthly-messages';

const count = (messages: number) => messages.toLocaleString('en-AU');

export const FREE_FEATURES = [
  'Every drawing tool, frames and present mode',
  'Live editing and comments with a link',
  `About ${count(MONTHLY_MESSAGES.guest)} messages a month to the assistant, or ${count(MONTHLY_MESSAGES.free)} with an account`,
  'All Thinkix templates',
  'Boards and chats kept in your browser',
  'Export to PNG, SVG and .thinkix',
];

export const NEW_ON_PRO = [
  `About ${count(MONTHLY_MESSAGES.pro)} messages a month to the assistant`,
  'An assistant that knows your name and city',
];

export const PRO_FEATURES = ['Everything in Free', ...NEW_ON_PRO];

export const AGENTS_ON_FREE = 'Your own agents, on boards you share';
export const AGENTS_ON_PRO = 'Your own agents, on your private synced boards too';

export const TEAM_FEATURES = ['Everything in Pro', 'One usage limit shared by the team'];
