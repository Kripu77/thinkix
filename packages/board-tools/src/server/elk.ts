import ELK from 'elkjs/lib/elk.bundled.js';
import type { RunElk } from '../drawing/graph-layout';

const elk = new ELK();

export const runElk: RunElk = (graph) => elk.layout(graph);
