export const readBareAddress = (): URL | undefined => {
  const { origin } = new URL(process.env.BETTER_AUTH_URL!);
  return origin.includes('://www.') ? new URL(origin.replace('://www.', '://')) : undefined;
};

export function findAddress({ headers }: Request): string {
  const bare = readBareAddress()?.origin;
  return bare && headers.get('origin') === bare ? bare : process.env.BETTER_AUTH_URL!;
}

export function shareWithBareAddress() {
  const bare = readBareAddress();
  if (!bare) return {};
  return {
    trustedOrigins: [bare.origin],
    // A www-only cookie from before would hide a shared one of the same name.
    advanced: { cookiePrefix: 'thinkix', crossSubDomainCookies: { enabled: true, domain: bare.hostname } },
  };
}
