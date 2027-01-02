import ELK, { type ElkNode } from 'elkjs/lib/elk-api';

let layouter: ReturnType<typeof startLayouter> | undefined;

function startLayouter() {
  const worker = new Worker(new URL('elkjs/lib/elk-worker.min.js', import.meta.url));
  const failure = new Promise<never>((_, reject) => {
    worker.addEventListener('error', () => {
      worker.terminate();
      layouter = undefined;
      reject(new Error('The layout did not load'));
    });
  });
  return { elk: new ELK({ workerFactory: () => worker }), failure };
}

export function runElk(graph: ElkNode): Promise<ElkNode> {
  layouter ??= startLayouter();
  return Promise.race([layouter.elk.layout(graph), layouter.failure]);
}
