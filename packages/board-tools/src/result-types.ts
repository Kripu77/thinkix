export interface RunToolOutput {
  type: 'run-result';
  text: string;
  exitCode: number;
  isHalfDone?: boolean;
  summary?: string;
  elementIds?: string[];
  images?: string[];
}
