import type { useLazySearchByPatientQuery } from '../../services/fhir/client';
import { PAGE_SIZE } from './RecordsQuery';
import type { TabId, MedSubTab } from './RecordsQuery';

export function getRecordQuery(
  tab: TabId,
  subTab?: MedSubTab,
): {
  resourceType: string;
  extra?: Record<string, string>;
  customHeaders?: Record<string, string>;
} {
  const allRepositories = { 'x-api-repository': 'ALL' };
  switch (tab) {
    case 'encounter':
      return { resourceType: 'Encounter' };
    case 'condition':
      return { resourceType: 'Condition' };
    case 'observation':
      return { resourceType: 'Observation', customHeaders: allRepositories };
    case 'orders':
      return { resourceType: 'ServiceRequest' };
    case 'lab-results':
      return {
        resourceType: 'DiagnosticReport',
        extra: { category: 'LAB,PAT' },
        customHeaders: allRepositories,
      };
    case 'rad-report':
      return { resourceType: 'DiagnosticReport', extra: { category: 'RAD' } };
    case 'medication':
      return {
        resourceType:
          subTab === 'dispense'
            ? 'MedicationDispense'
            : subTab === 'statement'
              ? 'MedicationStatement'
              : 'MedicationRequest',
      };
    case 'procedure':
      return { resourceType: 'Procedure' };
    default:
      return { resourceType: 'CarePlan' };
  }
}

export async function locateRecordPage({
  patientId,
  tab,
  resourceId,
  subTab,
  search,
}: {
  patientId?: string;
  tab: TabId;
  resourceId: string;
  subTab?: MedSubTab;
  search: ReturnType<typeof useLazySearchByPatientQuery>[0];
}): Promise<number> {
  if (!patientId) return 1;
  const query = getRecordQuery(tab, subTab);
  const batchSize = 100;
  try {
    for (let offset = 0; offset < 2000; offset += batchSize) {
      const bundle = await search({
        resourceType: query.resourceType,
        patientId,
        extraParams: {
          _sort: '-_lastUpdated',
          _count: String(batchSize),
          _offset: String(offset),
          ...(query.extra ?? {}),
        },
        customHeaders: query.customHeaders,
      }).unwrap();
      const entries = bundle.entry ?? [];
      const index = entries.findIndex(
        (entry) => entry.resource?.id === resourceId,
      );
      if (index >= 0) return Math.floor((offset + index) / PAGE_SIZE) + 1;
      if (entries.length < batchSize) break;
    }
  } catch (error) {
    console.error('Unable to locate record page:', error);
  }
  return 1;
}
