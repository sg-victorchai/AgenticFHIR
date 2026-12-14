export const getPatientDisplayName = (patient: any): string => {
  const name = patient?.name?.[0];
  if (!name) return '';
  if (name.text) return name.text;

  return [name.given?.join(' '), name.family].filter(Boolean).join(' ');
};
