export const PRIVACY_TEXT = [
  {
    heading: 'The short version',
    paragraphs: [
      'You can use Thinkix without an account. Your boards and chats stay in your browser unless you share a board, sync your boards on Pro, connect an app or an agent, or ask the assistant for help.',
      'We don’t sell your data or show ads. Last updated 31 December 2026.',
    ],
  },
  {
    heading: 'What stays in your browser',
    paragraphs: [
      'Boards, private comments and past chats are saved in your browser. Clearing your browser’s data deletes them, and we can only bring back boards you have synced. You can download a copy from Plan and usage.',
    ],
  },
  {
    heading: 'When you sync your boards',
    paragraphs: [
      'On Pro you can turn on sync. Your boards, with their names and pictures, are then also stored in our database, so they open on every device you sign in to. Comments, chats and templates stay in your browser.',
      'When you delete a synced board while signed in, we delete our copy as soon as you are online. We keep only its number and the date, so your other devices delete it too. An agent’s last change to it goes within 24 hours.',
      'If Pro ends, sync stops. Our copies stay until you delete the boards or your account.',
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
    heading: 'When you add a link',
    paragraphs: [
      'Our server opens the page once to read its title and icon. That site sees our server, not you. We don’t keep the address or write it down. The title and icon are saved in your board.',
      'Your browser contacts the site only when you open the link.',
    ],
  },
  {
    heading: 'When you play a YouTube video',
    paragraphs: [
      'Our server asks YouTube for the video’s title and picture, so YouTube sees our server, not you.',
      'YouTube sees you only after you press play. Its player then runs on the board, gets your network address and may save things in your browser. YouTube’s terms (youtube.com/t/terms) and Google’s privacy policy apply.',
    ],
  },
  {
    heading: 'When you ask the assistant',
    paragraphs: [
      'Your message, the chat so far, the parts of your board it needs, and your local date and time zone go to Anthropic, which writes the reply. Anthropic doesn’t train its models on them. It deletes them within 30 days at the latest, unless the law or a breach of its rules means it must keep them longer.',
      'Files you attach are read in your browser. Their text and names, or a smaller copy of a picture, go to Anthropic with your message, on the same terms. They stay in the chat in your browser, and we don’t store them.',
      'The assistant can open pictures on your board. Any it opens go to Anthropic too, on the same terms.',
      'If the assistant searches the web, the search goes to Exa. Exa may use searches to train its own models, so don’t ask it to look up anything private.',
      'We hold a copy of each reply for about five minutes after it ends, so a reload doesn’t lose it. We don’t store what you wrote.',
      'On Pro, your account name and rough city go to Anthropic too, so replies can fit you. The city is worked out from your network address, and we don’t store it.',
      'If you dictate, your browser turns speech into text, and some browsers send the sound to their maker to do it. We never receive the sound.',
    ],
  },
  {
    heading: 'When you connect an app',
    paragraphs: [
      'You can connect GitHub, Linear, Notion, Jira, Confluence, Granola and PostHog. On the first three you choose whether the assistant may only read, or also write. On the others it only reads. On GitHub you also choose which repositories. You agree on the app’s own site, and we never see your password. The app gives us a key. We encrypt it and keep it in our database. We delete it when you disconnect, when you delete your account, or when you haven’t used the app for 14 days.',
      'When any of those happens, we also ask the app to end the login.',
      'If you choose “Always allow” for an action, the assistant does it without asking first, on shared boards too. We remember that choice until you turn it off or the key is deleted.',
      'The assistant uses the app only when your question needs it. What it reads passes through our server to your browser, and goes to Anthropic with the rest of the chat. We don’t store it. On a shared board, everyone there can see what the assistant draws from it.',
    ],
  },
  {
    heading: 'When you connect an agent',
    paragraphs: [
      'You can let an agent like Claude Code or Codex use your boards. It can read every board you share, now or later, with its comments and pictures, and the new boards it makes for you. While you have Pro, it can also read and change every private board you sync, but not the comments on them. It can’t read boards that are only in your browser, or boards other people shared with you. What it reads goes to that agent and the AI company behind it, under their terms.',
      'We store which agents you connected and when they last renewed their access. For each of those boards, we store its link, its name and the name you go by on it.',
      'We keep a copy of an agent’s last change to each board for 24 hours, so anyone on the board can undo it. On a private board, only you can. Comments it writes stay until someone deletes them. People on the board see your name beside the agent’s.',
      'You can disconnect an agent at any time. What the agent already read stays with it.',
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
    heading: 'When you sponsor Thinkix',
    paragraphs: [
      'GitHub takes the payment. It tells us who you are on GitHub, the amount, and when a sponsorship starts, changes or ends. We never see card numbers.',
      'We store your GitHub account number, whether the sponsorship is active, and its dates, but not the amount. We do this even if you have no Thinkix account.',
    ],
  },
  {
    heading: 'When you pay for Pro',
    paragraphs: [
      'Stripe takes the payment. We give it your email address and your Thinkix account number. It tells us what you chose, what you paid, and when Pro renews or ends.',
      'We store your Stripe customer and subscription numbers, the price you chose, whether Pro is active, and its dates. We never see your full card number, and we store no part of it.',
    ],
  },
  {
    heading: 'What we count',
    paragraphs: [
      'For your usage limit we record when each reply ran, its size and what it cost, but not what it said. Guests are counted with a random number in a cookie. Your network address is scrambled before we count with it, and that count is deleted within two days.',
      'PostHog tells us which tools people use, which pages are slow and what breaks. We don’t record your screen. Room links are removed first. It uses a cookie that lasts up to a year.',
    ],
  },
  {
    heading: 'Deleting your account',
    paragraphs: [
      'Choose Delete my account on Plan and usage. Your name, email address, picture and sign-ins are deleted straight away. Usage records from the free plan stay for our costs, with nothing that links them to you. Boards we store are deleted too. The copies in your browsers stay there.',
      'Agents you connected lose their access, and the list of boards they could use is deleted. Our copy of an agent’s last change goes within 24 hours.',
      'A sponsorship carries on until you end it on GitHub. Its record stays under your GitHub account number, and so does any usage on Pro that came with it.',
      'If you pay for Pro through Stripe, deleting your account cancels it. The payment record and your usage on Pro stay under your Stripe numbers, and Stripe keeps its own records.',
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
  { name: 'Anthropic', gets: 'Messages, attached files and board content you send to the assistant, and on Pro your name and rough city', policy: 'https://www.anthropic.com/legal/privacy' },
  { name: 'Exa', gets: 'Web searches the assistant makes', policy: 'https://exa.ai/privacy-policy' },
  { name: 'Liveblocks', gets: 'Shared boards, comments and the names on them', policy: 'https://liveblocks.io/privacy' },
  { name: 'Neon', gets: 'Accounts, synced boards, encrypted keys of connected apps, connected agents and the boards they can use, usage and plan records, kept in the United States', policy: 'https://www.databricks.com/legal/privacynotice' },
  { name: 'PostHog', gets: 'Which tools are used, page speed and errors', policy: 'https://posthog.com/privacy' },
  { name: 'Stripe', gets: 'Your email address and payments for Pro', policy: 'https://stripe.com/privacy' },
  { name: 'Upstash', gets: 'Short-lived replies, usage counts, and an agent’s last change to a board for 24 hours', policy: 'https://upstash.com/trust/privacy.pdf' },
  { name: 'Vercel', gets: 'Every request to the site, with its network address', policy: 'https://vercel.com/legal/privacy-notice' },
  { name: 'YouTube', gets: 'Your network address, browser and what you watch, only after you press play', policy: 'https://policies.google.com/privacy' },
];
