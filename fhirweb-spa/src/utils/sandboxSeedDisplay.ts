export const generatedSeedName = (
  loaded: Record<string, number> | undefined,
  index: number,
) => {
  const counts = Object.entries(loaded || {})
    .map(([type, count]) => `${type}: ${count}`)
    .join(', ');
  return `Seed ${index + 1}${counts ? ` · ${counts}` : ''}`;
};
