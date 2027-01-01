import type { ConnectorId } from './catalog';

interface AppAddresses {
  site: RegExp;
  unsent?: string[];
}

export const ADDRESSES: Record<ConnectorId, AppAddresses> = {
  github: {
    site: /^https:\/\/github\.com\//,
    unsent: [
      'https://github.com/{owner}/{repo}/issues/{number}',
      'https://github.com/{owner}/{repo}/pull/{number}',
      'https://github.com/{owner}/{repo}/blob/HEAD/{path}',
    ],
  },
  linear: { site: /^https:\/\/linear\.app\//, unsent: ['https://linear.app/issue/{identifier}'] },
  notion: { site: /^https:\/\/app\.notion\.com\// },
  jira: { site: /^https:\/\/[\w-]+\.atlassian\.net\/(?!wiki\/)/, unsent: ['https://{site}.atlassian.net/browse/{key}'] },
  confluence: { site: /^https:\/\/[\w-]+\.atlassian\.net\/wiki\// },
  granola: { site: /^https:\/\/(?:app|notes)\.granola\.ai\// },
  posthog: { site: /^https:\/\/(?:us|eu)\.posthog\.com\// },
};

const APPS = Object.keys(ADDRESSES) as ConnectorId[];

export const findAppOf = (address: string) => APPS.find((id) => ADDRESSES[id].site.test(address));
