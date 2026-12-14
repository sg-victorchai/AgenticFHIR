export type TabId =
  | 'encounter'
  | 'condition'
  | 'observation'
  | 'orders'
  | 'lab-results'
  | 'rad-report'
  | 'medication'
  | 'procedure'
  | 'careplan';

export type MedSubTab = 'request' | 'dispense' | 'statement';

export const TABS: { id: TabId; label: string }[] = [
  { id: 'encounter', label: 'Encounter' },
  { id: 'condition', label: 'Condition' },
  { id: 'observation', label: 'Observation' },
  { id: 'orders', label: 'Lab & Rad Order' },
  { id: 'lab-results', label: 'Lab & Path Report' },
  { id: 'rad-report', label: 'Rad Report' },
  { id: 'medication', label: 'Medication' },
  { id: 'procedure', label: 'Procedure' },
  { id: 'careplan', label: 'Care Plan' },
];

// ─── Sort & Filter ────────────────────────────────────────────────────────────

export interface FilterField {
  key: string;
  label: string;
  param: string;
  type: 'date' | 'status' | 'text';
  options?: string[];
}

export const ENC_FILTERS: FilterField[] = [
  { key: 'date', label: 'Date', param: 'date', type: 'date' },
  { key: 'type', label: 'Type', param: 'type:text', type: 'text' },
  {
    key: 'status',
    label: 'Status',
    param: 'status',
    type: 'status',
    options: [
      'planned',
      'in-progress',
      'on-hold',
      'discharged',
      'completed',
      'cancelled',
      'entered-in-error',
      'unknown',
    ],
  },
];

export const COND_FILTERS: FilterField[] = [
  { key: 'date', label: 'Onset', param: 'onset-date', type: 'date' },
  { key: 'code', label: 'Condition', param: 'code:text', type: 'text' },
  {
    key: 'clinicalStatus',
    label: 'Clinical Status',
    param: 'clinical-status',
    type: 'status',
    options: [
      'active',
      'recurrence',
      'relapse',
      'inactive',
      'remission',
      'resolved',
    ],
  },
];

export const OBS_FILTERS: FilterField[] = [
  { key: 'date', label: 'Date', param: 'date', type: 'date' },
  { key: 'code', label: 'Code', param: 'code:text', type: 'text' },
  { key: 'category', label: 'Category', param: 'category:text', type: 'text' },
  {
    key: 'status',
    label: 'Status',
    param: 'status',
    type: 'status',
    options: [
      'registered',
      'preliminary',
      'final',
      'amended',
      'corrected',
      'cancelled',
      'entered-in-error',
      'unknown',
    ],
  },
];

export const SR_FILTERS: FilterField[] = [
  { key: 'date', label: 'Date', param: 'authored', type: 'date' },
  { key: 'code', label: 'Order', param: 'code:text', type: 'text' },
  { key: 'category', label: 'Category', param: 'category:text', type: 'text' },
  {
    key: 'status',
    label: 'Status',
    param: 'status',
    type: 'status',
    options: [
      'draft',
      'active',
      'on-hold',
      'revoked',
      'completed',
      'entered-in-error',
      'unknown',
    ],
  },
  {
    key: 'priority',
    label: 'Priority',
    param: 'priority',
    type: 'status',
    options: ['routine', 'urgent', 'asap', 'stat'],
  },
];

export const DR_FILTERS: FilterField[] = [
  { key: 'date', label: 'Date', param: 'date', type: 'date' },
  { key: 'code', label: 'Report', param: 'code:text', type: 'text' },
  {
    key: 'status',
    label: 'Status',
    param: 'status',
    type: 'status',
    options: [
      'registered',
      'partial',
      'preliminary',
      'final',
      'amended',
      'corrected',
      'appended',
      'cancelled',
      'entered-in-error',
      'unknown',
    ],
  },
];

export const MED_REQ_FILTERS: FilterField[] = [
  { key: 'date', label: 'Date', param: 'authoredon', type: 'date' },
  { key: 'medication', label: 'Medication', param: 'code:text', type: 'text' },
  {
    key: 'status',
    label: 'Status',
    param: 'status',
    type: 'status',
    options: [
      'active',
      'on-hold',
      'ended',
      'stopped',
      'completed',
      'cancelled',
      'entered-in-error',
      'draft',
      'unknown',
    ],
  },
];

export const MED_DISP_FILTERS: FilterField[] = [
  { key: 'date', label: 'Date', param: 'whenhandedover', type: 'date' },
  { key: 'medication', label: 'Medication', param: 'code:text', type: 'text' },
  {
    key: 'status',
    label: 'Status',
    param: 'status',
    type: 'status',
    options: [
      'preparation',
      'in-progress',
      'cancelled',
      'on-hold',
      'completed',
      'entered-in-error',
      'stopped',
      'declined',
      'unknown',
    ],
  },
];

export const MED_STMT_FILTERS: FilterField[] = [
  { key: 'date', label: 'Date', param: 'date', type: 'date' },
  { key: 'medication', label: 'Medication', param: 'code:text', type: 'text' },
  {
    key: 'status',
    label: 'Status',
    param: 'status',
    type: 'status',
    options: ['recorded', 'entered-in-error', 'draft'],
  },
];

export const PROC_FILTERS: FilterField[] = [
  { key: 'date', label: 'Date', param: 'date', type: 'date' },
  { key: 'code', label: 'Procedure', param: 'code:text', type: 'text' },
  {
    key: 'status',
    label: 'Status',
    param: 'status',
    type: 'status',
    options: [
      'preparation',
      'in-progress',
      'not-done',
      'on-hold',
      'stopped',
      'completed',
      'entered-in-error',
      'unknown',
    ],
  },
];

export const CP_FILTERS: FilterField[] = [
  { key: 'date', label: 'Period', param: 'date', type: 'date' },
  { key: 'title', label: 'Title', param: 'title:contains', type: 'text' },
  {
    key: 'status',
    label: 'Status',
    param: 'status',
    type: 'status',
    options: [
      'draft',
      'active',
      'on-hold',
      'revoked',
      'completed',
      'entered-in-error',
      'unknown',
    ],
  },
  { key: 'category', label: 'Category', param: 'category:text', type: 'text' },
];

export function buildExtraParams(
  filters: FilterField[],
  filterValues: Record<string, string>,
  sortParam: string,
  sortDir: 'asc' | 'desc',
): Record<string, string> {
  const params: Record<string, string> = {
    _sort: sortDir === 'desc' ? `-${sortParam}` : sortParam,
  };
  for (const f of filters) {
    if (f.type === 'date') {
      const op = filterValues[`${f.key}_op`];
      const val = filterValues[`${f.key}_val`];
      if (op && val) params[f.param] = `${op}${val}`;
    } else {
      const v = (filterValues[f.key] ?? '').trim();
      if (v) params[f.param] = v;
    }
  }
  return params;
}

export const DEFAULT_RESOURCE_TYPES = [
  'Encounter',
  'Observation',
  'DiagnosticReport',
  'Condition',
  'MedicationRequest',
  'MedicationDispense',
  'MedicationStatement',
  'Procedure',
  'CarePlan',
];

export const PAGE_SIZE = 5;
export const getResourceTypesFromQuery = (query: string): string[] => {
  const q = query.toLowerCase().trim();
  if (q.startsWith('visit') || q.startsWith('encounter')) return ['Encounter'];
  if (q.startsWith('problem') || q.startsWith('condition'))
    return ['Condition'];
  if (q.startsWith('lab') || q.startsWith('test'))
    return ['Observation', 'DiagnosticReport', 'ServiceRequest'];
  if (q.startsWith('procedure')) return ['Procedure'];
  if (/^meds?\b/.test(q) || q.startsWith('medication'))
    return ['MedicationRequest', 'MedicationDispense', 'MedicationStatement'];
  if (
    q.startsWith('care plan') ||
    q.startsWith('careplan') ||
    q.startsWith('plan')
  )
    return ['CarePlan'];
  return DEFAULT_RESOURCE_TYPES;
};

