type ChainOperator = '|' | '&&' | '||' | ';';

interface ChainStep {
  command: string;
  operator: ChainOperator | null;
}

// An apostrophe inside a word ("don't") is text, not an opening quote.
const QUOTED = String.raw`"[^"\\]*(?:\\[\s\S][^"\\]*)*"?|(?<!\w)'[^'\\]*(?:\\[\s\S][^'\\]*)*'?`;
const CHAIN_TOKEN = new RegExp(String.raw`${QUOTED}|(\|\||&&|\||;)`, 'g');
const ARGUMENT = new RegExp(String.raw`(?:${QUOTED}|[^ \t])+`, 'g');
const QUOTED_ARGUMENT = /^([\w-]+=)?(["'])([\s\S]*)\2$/;

const ESCAPE_SEQUENCES: Record<string, string> = {
  n: '\n',
  r: '\r',
  t: '\t',
};

function unquote(argument: string): string {
  const match = QUOTED_ARGUMENT.exec(argument);
  if (!match) return argument;

  const [, key = '', , value] = match;
  return key + value.replace(/\\([\s\S])/g, (_, char: string) => ESCAPE_SEQUENCES[char] ?? char);
}

export function parseChain(input: string): ChainStep[] {
  const steps: ChainStep[] = [];
  let start = 0;

  const pushStep = (end: number, operator: ChainStep['operator']) => {
    const command = input.slice(start, end).trim();
    if (command) steps.push({ command, operator });
  };

  for (const match of input.matchAll(CHAIN_TOKEN)) {
    const operator = match[1] as ChainOperator | undefined;
    if (!operator) continue;
    pushStep(match.index, operator);
    start = match.index + operator.length;
  }
  pushStep(input.length, null);

  return steps;
}

export function parseCommand(command: string): { name: string; args: string[] } {
  const [name = '', ...args] = command.match(ARGUMENT) ?? [];
  return { name, args: args.map(unquote) };
}
