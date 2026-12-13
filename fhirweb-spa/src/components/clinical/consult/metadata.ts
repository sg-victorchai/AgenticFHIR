export type TabId = 'vitals' | 'exam' | 'lab' | 'rad' | 'assessment' | 'management';

export interface RecordedItem {
  id: string;
  display: string;
  note?: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────

export const STEPS: { id: TabId; label: string; step: number; icon: string; }[] = [
  { id: 'vitals', label: 'Vital Signs', step: 1, icon: '♥' },
  { id: 'exam', label: 'Physical Exam', step: 2, icon: 'E' },
  { id: 'lab', label: 'Lab Investigations', step: 3, icon: '🧪' },
  { id: 'rad', label: 'Radiology Orders', step: 4, icon: '📡' },
  { id: 'assessment', label: 'Assessment', step: 5, icon: 'Dx' },
  { id: 'management', label: 'Management', step: 6, icon: 'Rx' },
];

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

export const LAB_CATEGORIES = [
  { display: 'Haematology', code: '252275004' },
  { display: 'Biochemistry', code: '59524001' },
  { display: 'Immunology / Serology', code: '252276003' },
  { display: 'Microbiology', code: '19851009' },
  { display: 'Cardiology', code: '394579002' },
  { display: 'Pulmonology', code: '394607009' },
  { display: 'Other', code: '74728003' },
];

export const RAD_CATEGORIES = [{ display: 'Radiology / Imaging', code: '394914008' }];

export const INVESTIGATION_CATEGORIES = [...LAB_CATEGORIES, ...RAD_CATEGORIES];

export const VITALS_PANEL_LOINC = '85353-1';

export const VITAL_CODE_TO_FIELD: Record<string, string> = {
  '59408-5': 'spo2',
  '2708-6': 'spo2', // backward compat
  '8867-4': 'hr',
  '8480-6': 'sbp',
  '8462-4': 'dbp',
  '9279-1': 'rr',
  '8310-5': 'temp',
};

export const SEVERITY_SNOMED = {
  mild: { code: '255604002', display: 'Mild' },
  moderate: { code: '6736007', display: 'Moderate' },
  severe: { code: '24484000', display: 'Severe' },
};

export const ROUTE_SNOMED: Record<string, { code: string; display: string; }> = {
  oral: { code: '26643006', display: 'Oral route' },
  IV: { code: '47625008', display: 'Intravenous route' },
  IM: { code: '78421000', display: 'Intramuscular route' },
  SC: { code: '34206005', display: 'Subcutaneous route' },
  topical: { code: '6064005', display: 'Topical route' },
  inhaled: { code: '18679011000001101', display: 'Inhalation route' },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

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

export const toFHIRDateTime = (localDT: string): string => {
  const d = new Date(localDT);
  const off = d.getTimezoneOffset();
  const sign = off <= 0 ? '+' : '-';
  const h = String(Math.abs(Math.floor(off / 60))).padStart(2, '0');
  const m = String(Math.abs(off % 60)).padStart(2, '0');
  return `${localDT}:00${sign}${h}:${m}`;
};

// ─── Sub-components ───────────────────────────────────────────────────────────

