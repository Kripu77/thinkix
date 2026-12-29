import ELK, { type ElkNode } from 'elkjs/lib/elk-api';

let elk: InstanceType<typeof ELK> | undefined;

export function runElk(graph: ElkNode): Promise<ElkNode> {
  elk ??= new ELK({
    workerFactory: () => new Worker(new URL('elkjs/lib/elk-worker.min.js', import.meta.url)),
  });
  return elk.layout(graph);
}
