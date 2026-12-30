export interface RunToolOutput {
  type: 'run-result';
  text: string;
  exitCode: number;
  summary?: string;
  elementIds?: string[];
  images?: string[];
}
