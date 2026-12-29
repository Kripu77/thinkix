export interface RunToolOutput {
  type: 'run-result';
  text: string;
  exitCode: number;
  /** One line for the person, in their words and without ids. */
  summary?: string;
  /** Everything a drawing put on the board. The model is not sent this. */
  elementIds?: string[];
}
