export const formatFieldLabel = (field: string) =>
  field
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/^./, (character) => character.toUpperCase());

export const formatDate = (value?: string): string => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString(undefined, {
        dateStyle: 'medium',
        ...(value.includes('T') ? { timeStyle: 'short' as const } : {}),
      });
};

const getConceptText = (concept: any): string =>
  concept?.text ||
  concept?.coding?.find((coding: any) => coding.display)?.display ||
  concept?.coding?.[0]?.code ||
  '';

export const formatHumanValue = (value: unknown): string => {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value);
  }
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) {
    return value
      .map(formatHumanValue)
      .filter((item) => item !== '—')
      .join('; ');
  }

  const objectValue = value as Record<string, any>;
  const conceptText = getConceptText(objectValue);
  if (conceptText) return conceptText;
  if (objectValue.value !== undefined) {
    return `${objectValue.value}${objectValue.unit ? ` ${objectValue.unit}` : ''}`;
  }
  if (objectValue.display || objectValue.reference) {
    return objectValue.display || objectValue.reference;
  }
  if (objectValue.start || objectValue.end) {
    return [formatDate(objectValue.start), formatDate(objectValue.end)]
      .filter((item) => item !== '—')
      .join(' to ');
  }

  return Object.entries(objectValue)
    .filter(([field]) => !['id', 'extension'].includes(field))
    .map(
      ([field, nestedValue]) =>
        `${formatFieldLabel(field)}: ${formatHumanValue(nestedValue)}`,
    )
    .join(' · ');
};
