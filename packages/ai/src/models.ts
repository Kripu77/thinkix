export const MODELS = [
  { id: 'claude-haiku-5-5', name: 'Haiku 5.5' },
  { id: 'claude-sonnet-5-6', name: 'Sonnet 5.6' },
  { id: 'claude-opus-5-6', name: 'Opus 5.6' },
] as const;

export type ModelId = (typeof MODELS)[number]['id'];

export const DEFAULT_MODEL: ModelId = 'claude-haiku-5-5';

export function isModelId(value: unknown): value is ModelId {
  return MODELS.some(({ id }) => id === value);
}
