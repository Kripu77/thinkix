import type { ConnectorTool } from '../features/connectors/catalog';

export interface ToolDefinition {
  name: string;
  inputSchema: { properties?: Record<string, unknown>; required?: unknown };
}

const MORE = '…';

function checkChoices(name: string, shown: string[], property: unknown): string[] {
  const { enum: options, type = '' } = property as { enum?: string[]; type?: string };
  const real = options ?? (type === 'number' ? [type] : []);
  const listed = shown.filter((choice) => choice !== MORE);
  const wrong = listed.filter((choice) => !real.includes(choice)).map((choice) => `${name} can't be ${choice}`);
  const hasMore = real.length > listed.length;
  return hasMore === shown.includes(MORE) ? wrong : [...wrong, `${name} is wrong about having more choices`];
}

function checkTool({ name, input }: ConnectorTool, definitions: ToolDefinition[]): string[] {
  const schema = definitions.find((definition) => definition.name === name)?.inputSchema;
  if (!schema) return [`${name} is not offered`];
  const { properties = {} } = schema;
  const required = (schema.required ?? []) as string[];
  const parts = input ? input.split(', ') : [];
  const shown = parts.filter((part) => part !== MORE).map((part) => {
    const [label, choices] = part.split('=');
    return { name: label.replace('?', ''), isOptional: label.endsWith('?'), choices: choices?.split('|') };
  });

  const problems = shown.flatMap(({ name: field, isOptional, choices }) => {
    if (!properties[field]) return [`has no ${field}`];
    const marks = isOptional === required.includes(field) ? [`${field} has the wrong mark`] : [];
    return choices ? [...marks, ...checkChoices(field, choices, properties[field])] : marks;
  });
  const missing = required.filter((field) => !shown.some((part) => part.name === field)).map((field) => `needs ${field}`);
  const hasMore = Object.keys(properties).length > shown.length;
  const more = hasMore === parts.includes(MORE) ? [] : ['is wrong about having more inputs'];
  return [...problems, ...missing, ...more].map((problem) => `${name} ${problem}`);
}

export const checkInputs = (tools: ConnectorTool[], definitions: ToolDefinition[]): string[] =>
  tools.flatMap((tool) => checkTool(tool, definitions));
