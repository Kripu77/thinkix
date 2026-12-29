const NO_COLORS = new Set(['', 'transparent', 'rgba(0, 0, 0, 0)']);

export const isNoColor = (color: string | null | undefined): boolean => NO_COLORS.has(color ?? '');
