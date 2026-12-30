// The server refuses the request if anything unsigned comes with it.
export function readAgentRequest(search: string): string | undefined {
  const params = new URLSearchParams(search);
  if (!params.has('sig')) return undefined;
  const signed = new Set(['sig', 'ba_param', ...params.getAll('ba_param')]);
  return new URLSearchParams([...params].filter(([name]) => signed.has(name))).toString();
}
