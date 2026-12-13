import type { ServiceChangeSet } from '../../services/serviceChangeSetService';

export const humanizeResourceName = (name: string) =>
  name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ');
export const storageBindingResource = (
  item: NonNullable<ServiceChangeSet['items']>[number],
) =>
  item.type === 'STORAGE_BINDING' && item.action !== 'DELETE'
    ? item.key.match(/^(?:tenant:[^:]+|platform):([A-Za-z][A-Za-z0-9]*)$/)?.[1]
    : undefined;
export const stageDefinitions = [
  { stage: 1, name: 'Model' },
  { stage: 2, name: 'APIs' },
  { stage: 3, name: 'Data sources' },
  { stage: 4, name: 'Business logic' },
  { stage: 5, name: 'Events' },
  { stage: 6, name: 'Test data' },
  { stage: 7, name: 'Test' },
  { stage: 8, name: 'Review & promote' },
];
export const stageStatusLabel = (status?: string) => {
  if (!status) return 'Progress unavailable';
  return (
    {
      DONE: 'Complete',
      IN_PROGRESS: 'In progress',
      NOT_STARTED: 'Not started',
      SKIPPED: 'Skipped',
    }[status] || humanizeResourceName(status.toLowerCase())
  );
};
export type StageStatus = 'DONE' | 'SKIPPED' | 'IN_PROGRESS';
