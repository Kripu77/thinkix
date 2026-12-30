export const PRIVACY_TEXT = [
  {
    heading: 'The short version',
    paragraphs: [
      'You can use Thinkix without an account. Your boards and chats stay in your browser unless you share a board or ask the assistant for help.',
      'We don’t sell your data or show ads. Last updated 30 December 2026.',
    ],
  },
  {
    heading: 'What stays in your browser',
    paragraphs: [
      'Boards, private comments and past chats are saved in your browser. Clearing your browser’s data deletes them, and we can’t bring them back. You can download a copy from Plan and usage.',
    ],
  },
  {
    heading: 'When you share a board',
    paragraphs: [
      'The board, its pictures and its comments are stored by Liveblocks so everyone can work on it. Anyone with the link can open and change it.',
      'People on the board see your name. If you are signed in, that is the name on your account until you choose a nickname.',
      'When you stop sharing, you leave the shared copy but don’t delete it. Thinkix can’t delete it for you yet.',
    ],
  },
  {
    heading: 'When you ask the assistant',
    paragraphs: [
      'Your message, the chat so far, the parts of your board it needs, and your local date and time zone go to Anthropic, which writes the reply. Anthropic doesn’t train its models on them. It deletes them within 30 days at the latest, unless the law or a breach of its rules means it must keep them longer.',
      'The assistant can open pictures on your board. Any it opens go to Anthropic too, on the same terms.',
      'If the assistant searches the web, the search goes to Exa. Exa may use searches to train its own models, so don’t ask it to look up anything private.',
      'We hold a copy of each reply for about five minutes after it ends, so a reload doesn’t lose it. We don’t store what you wrote.',
      'If you dictate, your browser turns speech into text, and some browsers send the sound to their maker to do it. We never receive the sound.',
    ],
  },
  {
    heading: 'When you sign in',
    paragraphs: [
      'We get your name, email address, picture and account number from GitHub or Google. We never see your password, and we don’t keep their access keys.',
      'For each sign-in we store your network address and browser type. Signing out deletes them.',
    ],
  },
  {
    heading: 'What we count',
    paragraphs: [
      'For your usage limit we record when each reply ran, its size and what it cost, but not what it said. Guests are counted with a random number in a cookie. Your network address is scrambled before we count with it, and that count is deleted within two days.',
      'PostHog tells us which tools people use, which pages are slow and what breaks. It also records replays of how people move around Thinkix, with text and pictures hidden. Room links are removed first. It uses a cookie that lasts up to a year.',
    ],
  },
  {
    heading: 'Deleting your account',
    paragraphs: [
      'Choose Delete my account on Plan and usage. Your name, email address, picture and sign-ins are deleted straight away. Usage records stay for our costs, with nothing that links them to you. Your boards stay in your browser.',
    ],
  },
  {
    heading: 'Questions',
    paragraphs: [
      'Thinkix is run by Kripu Khadka. For anything private, including your account or your data, email khadkakripu4@gmail.com. For bugs and ideas, open an issue at github.com/Kripu77/thinkix/issues. Issues are public.',
    ],
  },
];

export const SUBPROCESSORS = [
  { name: 'Anthropic', gets: 'Messages and board content you send to the assistant', policy: 'https://www.anthropic.com/legal/privacy' },
  { name: 'Exa', gets: 'Web searches the assistant makes', policy: 'https://exa.ai/privacy-policy' },
  { name: 'Liveblocks', gets: 'Shared boards, comments and the names on them', policy: 'https://liveblocks.io/privacy' },
  { name: 'Neon', gets: 'Accounts and usage records, kept in the United States', policy: 'https://www.databricks.com/legal/privacynotice' },
  { name: 'PostHog', gets: 'Which tools are used, page speed, errors, and replays with text and pictures hidden', policy: 'https://posthog.com/privacy' },
  { name: 'Upstash', gets: 'Short-lived replies and usage counts', policy: 'https://upstash.com/trust/privacy.pdf' },
  { name: 'Vercel', gets: 'Every request to the site, with its network address', policy: 'https://vercel.com/legal/privacy-notice' },
];
