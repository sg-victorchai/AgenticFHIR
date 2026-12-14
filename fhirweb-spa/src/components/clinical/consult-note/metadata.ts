import type { Bundle, Resource } from 'fhir/r5';

export const BODY_SYSTEMS = [
  { code: '113255004', display: 'Respiratory' },
  { code: '80891009', display: 'Cardiovascular' },
  { code: '818983003', display: 'Abdomen' },
  { code: '25938000', display: 'Neurological' },
  { code: '387784004', display: 'Musculoskeletal' },
  { code: '39937001', display: 'Skin' },
  { code: '53127002', display: 'Genitourinary' },
  { code: '265581004', display: 'HEENT' },
  { code: '74728003', display: 'General / Other' },
];

export const INVESTIGATION_CATEGORIES = [
  { display: 'Haematology', code: '252275004' },
  { display: 'Biochemistry', code: '59524001' },
  { display: 'Radiology / Imaging', code: '394914008' },
  { display: 'Cardiology', code: '394579002' },
  { display: 'Microbiology', code: '19851009' },
  { display: 'Other', code: '74728003' },
];

export const ROUTE_SNOMED: Record<string, { code: string; display: string; }> = {
  oral: { code: '26643006', display: 'Oral route' },
  IV: { code: '47625008', display: 'Intravenous route' },
  IM: { code: '78421000', display: 'Intramuscular route' },
  SC: { code: '34206005', display: 'Subcutaneous route' },
  inhaled: { code: '18679011000001101', display: 'Inhalation route' },
};

export const SEVERITY_SNOMED = {
  mild: { code: '255604002', display: 'Mild' },
  moderate: { code: '6736007', display: 'Moderate' },
  severe: { code: '24484000', display: 'Severe' },
};

export const VITAL_LOINC_NAMES: Record<string, string> = {
  '59408-5': 'SpO₂',
  '2708-6': 'SpO₂', // backward compat
  '8867-4': 'Heart Rate',
  '8480-6': 'Systolic BP',
  '8462-4': 'Diastolic BP',
  '9279-1': 'Resp. Rate',
  '8310-5': 'Temperature',
};

export const SECTION_ACCENT: Record<string, string> = {
  vitals: 'bg-sky-600',
  exam: 'bg-teal-600',
  investigations: 'bg-violet-600',
  assessment: 'bg-rose-600',
  management: 'bg-emerald-600',
  admission: 'bg-orange-600',
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

export const formatDT = (s?: string) => {
  if (!s) return '—';
  try {
    return new Date(s).toLocaleString('en-SG', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return s;
  }
};

export const formatDate = (s?: string) => {
  if (!s) return '—';
  try {
    return new Date(s).toLocaleDateString('en-SG', { dateStyle: 'medium' });
  } catch {
    return s;
  }
};

export const extractResources = <T,>(bundle?: Bundle<Resource>): T[] => {
  if (!bundle?.entry) return [];
  return bundle.entry
    .filter((e) => e.resource)
    .map((e) => e.resource as unknown as T);
};

export const nowFHIR = (): string => {
  const d = new Date();
  const off = d.getTimezoneOffset();
  const sign = off <= 0 ? '+' : '-';
  const h = String(Math.abs(Math.floor(off / 60))).padStart(2, '0');
  const m = String(Math.abs(off % 60)).padStart(2, '0');
  return d.toISOString().slice(0, 19) + `${sign}${h}:${m}`;
};

export const localNow = (): string => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};

export const toFHIRDateTime = (local: string): string => {
  const d = new Date(local);
  const off = d.getTimezoneOffset();
  const sign = off <= 0 ? '+' : '-';
  const h = String(Math.abs(Math.floor(off / 60))).padStart(2, '0');
  const m = String(Math.abs(off % 60)).padStart(2, '0');
  return `${local}:00${sign}${h}:${m}`;
};

export type VitalTrend = 'critical' | 'abnormal' | 'normal';

export const interpretVital = (loincCode: string, value: number): VitalTrend => {
  switch (loincCode) {
    case '2708-6':
      return value < 90 ? 'critical' : value < 95 ? 'abnormal' : 'normal';
    case '8867-4':
      return value < 40 || value > 150
        ? 'critical'
        : value < 60 || value > 100
          ? 'abnormal'
          : 'normal';
    case '8480-6':
      return value < 80 || value > 200
        ? 'critical'
        : value >= 140
          ? 'abnormal'
          : 'normal';
    case '8462-4':
      return value >= 90 || value < 50 ? 'abnormal' : 'normal';
    case '9279-1':
      return value < 8 || value > 30
        ? 'critical'
        : value < 12 || value > 20
          ? 'abnormal'
          : 'normal';
    case '8310-5':
      return value < 35 || value > 40
        ? 'critical'
        : value >= 38 || value < 36.0
          ? 'abnormal'
          : 'normal';
    default:
      return 'normal';
  }
};

export const vitalCardCls = (t: VitalTrend) =>
  t === 'critical'
    ? 'border-red-400 bg-red-50'
    : t === 'abnormal'
      ? 'border-amber-400 bg-amber-50'
      : 'border-gray-200 bg-white';
export const vitalValCls = (t: VitalTrend) =>
  t === 'critical'
    ? 'text-red-700'
    : t === 'abnormal'
      ? 'text-amber-700'
      : 'text-gray-800';

export const fieldCls =
  'w-full border border-gray-200 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400';
export const labelCls =
  'block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1';

export const VITALS_PANEL_LOINC = '85353-1';

export const VITAL_FIELD_META: Array<{
  field: string;
  loincCode: string;
  label: string;
  min: number;
  max: number;
  step: number;
  ph: string;
  unit: string;
  ucum: string;
}> = [
    {
      field: 'spo2',
      loincCode: '59408-5',
      label: 'SpO₂ (%)',
      min: 50,
      max: 100,
      step: 1,
      ph: '98',
      unit: '%',
      ucum: '%',
    },
    {
      field: 'hr',
      loincCode: '8867-4',
      label: 'Heart Rate (bpm)',
      min: 20,
      max: 300,
      step: 1,
      ph: '72',
      unit: 'beats/min',
      ucum: '/min',
    },
    {
      field: 'sbp',
      loincCode: '8480-6',
      label: 'Systolic BP',
      min: 50,
      max: 300,
      step: 1,
      ph: '120',
      unit: 'mmHg',
      ucum: 'mm[Hg]',
    },
    {
      field: 'dbp',
      loincCode: '8462-4',
      label: 'Diastolic BP',
      min: 20,
      max: 200,
      step: 1,
      ph: '80',
      unit: 'mmHg',
      ucum: 'mm[Hg]',
    },
    {
      field: 'rr',
      loincCode: '9279-1',
      label: 'Resp. Rate (/min)',
      min: 4,
      max: 60,
      step: 1,
      ph: '16',
      unit: 'breaths/min',
      ucum: '/min',
    },
    {
      field: 'temp',
      loincCode: '8310-5',
      label: 'Temp (°C)',
      min: 30,
      max: 43,
      step: 0.1,
      ph: '36.8',
      unit: '°C',
      ucum: 'Cel',
    },
  ];

