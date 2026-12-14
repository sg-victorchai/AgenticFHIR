import type { DiagnosticReport, Observation, ServiceRequest } from 'fhir/r5';

export type VitalEntry = {
  value: number;
  unit: string;
  effectiveDateTime?: string;
};

export function mapConsultNoteSections(
  allObs: Observation[],
  serviceRequests: ServiceRequest[],
  diagnosticReports: DiagnosticReport[],
) {
  const SNOMED_SYSTEM = 'http://snomed.info/sct';
  // Rad SNOMED codes: 394914008 = Radiology specialty, 310061009 = Radiology order
  const RAD_SNOMED_CODES = new Set(['394914008', '310061009']);
  const isRadSR = (sr: ServiceRequest): boolean =>
    // Check sr.category (proper FHIR R5 structure)
    (sr.category?.some((cat) =>
      cat.coding?.some(
        (cd) =>
          cd.system === SNOMED_SYSTEM &&
          cd.code != null &&
          RAD_SNOMED_CODES.has(cd.code),
      ),
    ) ??
      false) ||
    // Fallback: legacy records store category code inside sr.code
    RAD_SNOMED_CODES.has((sr.code as any)?.concept?.coding?.[0]?.code ?? '');
  const labOrders = serviceRequests.filter((sr) => !isRadSR(sr));
  const radOrders = serviceRequests.filter(isRadSR);

  // SNOMED CT lab codes: specialty codes + generic "laboratory procedure/report" codes
  const LAB_SNOMED_CODES = new Set([
    '252275004', // Haematology
    '59524001', // Biochemistry
    '252276003', // Immunology/Serology
    '19851009', // Microbiology
    '394579002', // Cardiology
    '394607009', // Pulmonology
    '74728003', // General/Other
    '108252007', // Laboratory procedure (generic)
    '4321000179101', // Laboratory report
    '15220000', // Laboratory test
  ]);
  const labReports = diagnosticReports.filter((dr) =>
    dr.category?.some((cat) =>
      cat.coding?.some(
        (cd) =>
          cd.system === SNOMED_SYSTEM &&
          cd.code != null &&
          LAB_SNOMED_CODES.has(cd.code),
      ),
    ),
  );
  // Reuse RAD_SNOMED_CODES for DiagnosticReport rad filter
  const radReports = diagnosticReports.filter((dr) =>
    dr.category?.some((cat) =>
      cat.coding?.some(
        (cd) =>
          cd.system === SNOMED_SYSTEM &&
          cd.code != null &&
          RAD_SNOMED_CODES.has(cd.code),
      ),
    ),
  );

  const vitals = allObs.filter((o) =>
    o.category?.some((c) => c.coding?.some((cd) => cd.code === 'vital-signs')),
  );
  const examFindings = allObs.filter((o) =>
    o.category?.some((c) => c.coding?.some((cd) => cd.code === 'exam')),
  );
  // Standalone lab observations (not wrapped in a DiagnosticReport)
  const labObservations = allObs.filter((o) =>
    o.category?.some((c) => c.coding?.some((cd) => cd.code === 'laboratory')),
  );
  const otherObs = allObs.filter(
    (o) =>
      !o.category?.some((c) =>
        c.coding?.some(
          (cd) =>
            cd.code === 'vital-signs' ||
            cd.code === 'exam' ||
            cd.code === 'laboratory',
        ),
      ),
  );

  const latestVitals: Record<string, VitalEntry> = {};
  vitals.forEach((obs) => {
    const dt = obs.effectiveDateTime;
    if (obs.component?.length) {
      obs.component.forEach((comp) => {
        const code = comp.code?.coding?.[0]?.code || '';
        const val = comp.valueQuantity?.value;
        if (!code || val == null) return;
        const prev = latestVitals[code];
        if (
          !prev ||
          (dt && (!prev.effectiveDateTime || dt > prev.effectiveDateTime))
        )
          latestVitals[code] = {
            value: val,
            unit: comp.valueQuantity?.unit || '',
            effectiveDateTime: dt,
          };
      });
    } else {
      const code = obs.code?.coding?.[0]?.code || '';
      const val = obs.valueQuantity?.value;
      if (!code || val == null) return;
      const prev = latestVitals[code];
      if (
        !prev ||
        (dt && (!prev.effectiveDateTime || dt > prev.effectiveDateTime))
      )
        latestVitals[code] = {
          value: val,
          unit: obs.valueQuantity?.unit || '',
          effectiveDateTime: dt,
        };
    }
  });

  return {
    labOrders,
    radOrders,
    labReports,
    radReports,
    vitals,
    examFindings,
    labObservations,
    otherObs,
    latestVitals,
  };
}
