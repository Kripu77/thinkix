export interface RunToolOutput {
  type: 'run-result';
  text: string;
  exitCode: number;
  /** One line for the person, in their words and without ids. */
  summary?: string;
}
