// A failed first try is not kept, so the next call tries again.
export function once<Value>(create: () => Value): () => Value {
  const made: Value[] = [];
  return () => {
    if (made.length === 0) made.push(create());
    return made[0];
  };
}
