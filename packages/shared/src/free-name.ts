export function findFreeName(base: string, taken: ReadonlySet<string>, toKey = (name: string) => name): string {
  const isFree = (name: string) => !taken.has(toKey(name));
  if (isFree(base)) return base;
  // The base is taken too, so one of these is always free.
  const copies = Array.from(taken, (_, index) => `${base} ${index + 2}`);
  return copies.find(isFree)!;
}
