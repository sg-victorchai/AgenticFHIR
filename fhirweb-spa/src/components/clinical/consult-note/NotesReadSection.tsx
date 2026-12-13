import {
  CarePlan,
  Condition,
  MedicationRequest,
  Observation,
  ServiceRequest,
} from 'fhir/r5';
import { Link } from 'react-router-dom';
import { useUpdateResourceMutation } from '../../../services/fhir/client';
import { AddCarePlanForm } from './AddCarePlanForm';
import { AddDiagnosisForm } from './AddDiagnosisForm';
import { AddExamForm } from './AddExamForm';
import { AddMedicationForm } from './AddMedicationForm';
import { AddOrderForm } from './AddOrderForm';
import {
  VITAL_LOINC_NAMES,
  formatDT,
  formatDate,
  interpretVital,
  vitalCardCls,
  vitalValCls,
} from './metadata';
import { EmptyNote, Section, SectionDivider, StatusPill } from './ReadViews';
import type { AddFormProps } from './types';
import type { VitalEntry } from './sectionMapping';
import { UpdateVitalsForm } from './UpdateVitalsForm';

interface Props {
  isEditable: boolean;
  patientId: string | undefined;
  encounterId: string | undefined;
  latestVitals: Record<string, VitalEntry>;
  formProps: Omit<AddFormProps, 'onDone'>;
  vitals: Observation[];
  updateResource: ReturnType<typeof useUpdateResourceMutation>[0];
  examFindings: Observation[];
  serviceRequests: ServiceRequest[];
  otherObs: Observation[];
  labObservations: Observation[];
  conditions: Condition[];
  medications: MedicationRequest[];
  carePlans: CarePlan[];
}

export function NotesReadSection({
  isEditable,
  patientId,
  encounterId,
  latestVitals,
  formProps,
  vitals,
  updateResource,
  examFindings,
  serviceRequests,
  otherObs,
  labObservations,
  conditions,
  medications,
  carePlans,
}: Props) {
  return (
    <div>
      {/* Clinical header */}
      <div className="bg-white border border-gray-200 rounded-xl shadow-sm mb-4 overflow-hidden">
        {isEditable && (
          <div className="bg-amber-500 px-5 py-2 flex items-center justify-between">
            <span className="text-white text-xs font-bold uppercase tracking-widest">
              Active Consult — In Progress
            </span>
            <Link
              to={`/patient/${patientId}/encounter/${encounterId}/consult`}
              className="text-xs bg-white text-amber-700 font-semibold px-3 py-1 rounded-md hover:bg-amber-50 transition-colors"
            >
              Open Full Consult Wizard →
            </Link>
          </div>
        )}
        {/* Latest vitals strip */}
        {Object.keys(latestVitals).length > 0 && (
          <div className="border-t border-gray-100 px-5 py-3 bg-gray-50">
            <div className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">
              Latest Vitals
            </div>
            <div className="flex flex-wrap gap-3">
              {Object.entries(latestVitals).map(([code, entry]) => {
                const trend = interpretVital(code, entry.value);
                const name = VITAL_LOINC_NAMES[code] || code;
                return (
                  <div
                    key={code}
                    className={`border rounded-lg px-3 py-2 ${vitalCardCls(trend)}`}
                  >
                    <div className="text-xs text-gray-500 font-medium">
                      {name}
                    </div>
                    <div
                      className={`text-lg font-bold tabular-nums ${vitalValCls(trend)}`}
                    >
                      {entry.value}{' '}
                      <span className="text-xs font-normal">{entry.unit}</span>
                      {trend === 'critical' && (
                        <span className="ml-1 text-red-600 text-sm font-bold">
                          !
                        </span>
                      )}
                      {trend === 'abnormal' && (
                        <span className="ml-1 text-amber-600 text-xs">▲</span>
                      )}
                    </div>
                    <div className="text-xs text-gray-400">
                      {formatDT(entry.effectiveDateTime)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* ── 1. Vital Signs ── */}
      <Section
        sectionKey="vitals"
        icon="V"
        title="Vital Signs"
        count={Object.keys(latestVitals).length}
        isEditable={isEditable}
        addLabel="Update Vitals"
        addForm={
          <UpdateVitalsForm
            {...formProps}
            existingVitals={vitals}
            updateResource={updateResource}
          />
        }
      >
        {Object.keys(latestVitals).length === 0 ? (
          <EmptyNote label="No vital signs recorded for this encounter." />
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {Object.entries(latestVitals).map(([code, entry]) => {
              const name = VITAL_LOINC_NAMES[code] || code;
              const trend = interpretVital(code, entry.value);
              return (
                <div
                  key={code}
                  className={`border rounded-lg p-3 ${vitalCardCls(trend)}`}
                >
                  <div className="text-xs text-gray-500 font-medium mb-1">
                    {name}
                  </div>
                  <div
                    className={`text-xl font-bold tabular-nums ${vitalValCls(trend)}`}
                  >
                    {entry.value}
                    <span className="text-sm font-normal ml-1">
                      {entry.unit}
                    </span>
                    {trend === 'critical' && (
                      <span className="ml-1 text-red-600 text-sm">!</span>
                    )}
                  </div>
                  <div className="text-xs text-gray-400 mt-1">
                    {formatDT(entry.effectiveDateTime)}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Section>

      {/* ── 2. Physical Examination ── */}
      <Section
        sectionKey="exam"
        icon="E"
        title="Physical Examination"
        count={examFindings.length}
        isEditable={isEditable}
        addLabel="Add Finding"
        addForm={<AddExamForm {...formProps} />}
      >
        {examFindings.length === 0 ? (
          <EmptyNote label="No examination findings recorded." />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-gray-400 border-b border-gray-100">
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  System
                </th>
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  Finding
                </th>
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  Result
                </th>
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  Time
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {examFindings.map((obs) => {
                const system =
                  obs.code?.text || obs.code?.coding?.[0]?.display || '—';
                const finding = obs.valueString || '—';
                const isNormal =
                  obs.interpretation?.[0]?.coding?.[0]?.code === 'N';
                return (
                  <tr key={obs.id} className="hover:bg-gray-50">
                    <td className="py-2.5 pr-4 font-semibold text-gray-700 whitespace-nowrap w-36">
                      {system}
                    </td>
                    <td className="py-2.5 pr-4 text-gray-800">{finding}</td>
                    <td className="py-2.5 pr-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${isNormal ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}
                      >
                        {isNormal ? '✓ Normal' : '! Abnormal'}
                      </span>
                    </td>
                    <td className="py-2.5 text-xs text-gray-400 whitespace-nowrap">
                      {formatDT(obs.effectiveDateTime)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Section>

      {/* ── 3. Investigations ── */}
      <Section
        sectionKey="investigations"
        icon="Ix"
        title="Investigations"
        count={
          serviceRequests.length + otherObs.length + labObservations.length
        }
        isEditable={isEditable}
        addLabel="Place Order"
        addForm={<AddOrderForm {...formProps} />}
      >
        {serviceRequests.length === 0 &&
        otherObs.length === 0 &&
        labObservations.length === 0 ? (
          <EmptyNote label="No investigation orders or results recorded." />
        ) : (
          <div className="space-y-5">
            {serviceRequests.length > 0 && (
              <div>
                <SectionDivider label="Orders" />
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-gray-400 border-b border-gray-100">
                      <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                        Test
                      </th>
                      <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                        Category
                      </th>
                      <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                        Priority
                      </th>
                      <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                        Status
                      </th>
                      <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                        Ordered
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {serviceRequests.map((sr) => (
                      <tr key={sr.id} className="hover:bg-gray-50">
                        <td className="py-2.5 pr-4 font-semibold text-gray-800">
                          {(sr.code as any)?.concept?.text ||
                            (sr.code as any)?.text ||
                            '—'}
                        </td>
                        <td className="py-2.5 pr-4 text-xs text-gray-500">
                          {(sr.code as any)?.concept?.coding?.[0]?.display ||
                            '—'}
                        </td>
                        <td className="py-2.5 pr-4">
                          {sr.priority && <StatusPill status={sr.priority} />}
                        </td>
                        <td className="py-2.5 pr-4">
                          <StatusPill status={sr.status} />
                        </td>
                        <td className="py-2.5 text-xs text-gray-400 whitespace-nowrap">
                          {formatDT(sr.authoredOn)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {(otherObs.length > 0 || labObservations.length > 0) && (
              <div>
                <SectionDivider label="Results" />
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-gray-400 border-b border-gray-100">
                      <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                        Test
                      </th>
                      <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                        Result
                      </th>
                      <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                        Interpretation
                      </th>
                      <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                        Time
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {[...labObservations, ...otherObs].map((obs) => {
                      const name =
                        obs.code?.text || obs.code?.coding?.[0]?.display || '—';
                      const val = obs.valueQuantity
                        ? `${obs.valueQuantity.value} ${obs.valueQuantity.unit}`
                        : obs.valueString || '—';
                      const interp = obs.interpretation?.[0]?.coding?.[0]?.code;
                      const interpDisplay =
                        obs.interpretation?.[0]?.coding?.[0]?.display || interp;
                      const interpCls =
                        interp === 'H' || interp === 'HH'
                          ? 'bg-red-100 text-red-700'
                          : interp === 'L' || interp === 'LL'
                            ? 'bg-blue-100 text-blue-700'
                            : interp === 'N'
                              ? 'bg-green-100 text-green-700'
                              : 'bg-gray-100 text-gray-600';
                      return (
                        <tr
                          key={obs.id}
                          className={`hover:bg-gray-50 ${interp === 'HH' || interp === 'LL' ? 'bg-red-50/30' : ''}`}
                        >
                          <td className="py-2.5 pr-4 font-medium text-gray-800">
                            {name}
                          </td>
                          <td className="py-2.5 pr-4 font-mono font-semibold text-gray-700 tabular-nums">
                            {val}
                          </td>
                          <td className="py-2.5 pr-4">
                            {interpDisplay && (
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${interpCls}`}
                              >
                                {interpDisplay}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 text-xs text-gray-400 whitespace-nowrap">
                            {formatDT(obs.effectiveDateTime)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Section>

      {/* ── 4. Assessment / Diagnosis ── */}
      <Section
        sectionKey="assessment"
        icon="Dx"
        title="Assessment / Diagnosis"
        count={conditions.length}
        isEditable={isEditable}
        addLabel="Add Diagnosis"
        addForm={<AddDiagnosisForm {...formProps} />}
      >
        {conditions.length === 0 ? (
          <EmptyNote label="No diagnoses recorded for this encounter." />
        ) : (
          <div className="space-y-2">
            {conditions.map((cond, i) => {
              const diagText =
                cond.code?.text || cond.code?.coding?.[0]?.display || '—';
              const sevText = cond.severity?.coding?.[0]?.display;
              const verifCode =
                cond.verificationStatus?.coding?.[0]?.code || '';
              const clinCode = cond.clinicalStatus?.coding?.[0]?.code || '';
              const accCls =
                sevText === 'Severe'
                  ? 'border-l-4 border-red-500'
                  : sevText === 'Moderate'
                    ? 'border-l-4 border-amber-400'
                    : 'border-l-4 border-gray-200';
              return (
                <div
                  key={cond.id}
                  className={`bg-gray-50 rounded-lg px-4 py-3 ${accCls}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-xs font-semibold text-gray-400 mr-2">
                        {i + 1}.
                      </span>
                      <span className="font-semibold text-gray-900 text-sm">
                        {diagText}
                      </span>
                      {cond.code?.coding?.[0]?.code && (
                        <span className="ml-2 text-xs font-mono text-gray-400">
                          [{cond.code.coding[0].code}]
                        </span>
                      )}
                    </div>
                    <div className="flex gap-1.5 flex-shrink-0 flex-wrap justify-end">
                      {sevText && (
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${sevText === 'Severe' ? 'bg-red-100 text-red-700' : sevText === 'Moderate' ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-600'}`}
                        >
                          {sevText}
                        </span>
                      )}
                      {verifCode && <StatusPill status={verifCode} />}
                      {clinCode && <StatusPill status={clinCode} />}
                    </div>
                  </div>
                  <div className="text-xs text-gray-400 mt-1 ml-4">
                    Onset: {formatDate(cond.onsetDateTime)}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Section>

      {/* ── 5. Management Plan ── */}
      <Section
        sectionKey="management"
        icon="Rx"
        title="Management Plan"
        count={medications.length + carePlans.length}
        isEditable={isEditable}
        addLabel="Add Medication / Plan"
        addForm={
          <div className="space-y-5">
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">
                Medication
              </p>
              <AddMedicationForm {...formProps} />
            </div>
            <div className="border-t border-blue-100 pt-4">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">
                Care Plan
              </p>
              <AddCarePlanForm {...formProps} />
            </div>
          </div>
        }
      >
        {medications.length === 0 && carePlans.length === 0 ? (
          <EmptyNote label="No medications or care plan recorded." />
        ) : (
          <div className="space-y-5">
            {medications.length > 0 && (
              <div>
                <SectionDivider label="Medications" />
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-gray-400 border-b border-gray-100">
                      <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                        Drug
                      </th>
                      <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                        Dosage
                      </th>
                      <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                        Status
                      </th>
                      <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                        Ordered
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {medications.map((med) => (
                      <tr key={med.id} className="hover:bg-gray-50">
                        <td className="py-2.5 pr-4 font-semibold text-gray-800">
                          {(med.medication as any)?.concept?.text ||
                            (med.medication as any)?.concept?.coding?.[0]
                              ?.display ||
                            '—'}
                        </td>
                        <td className="py-2.5 pr-4 text-xs text-gray-600">
                          {med.dosageInstruction?.[0]?.text || '—'}
                        </td>
                        <td className="py-2.5 pr-4">
                          <StatusPill status={med.status} />
                        </td>
                        <td className="py-2.5 text-xs text-gray-400 whitespace-nowrap">
                          {formatDT(med.authoredOn)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {carePlans.length > 0 && (
              <div>
                <SectionDivider label="Care Plan" />
                <div className="space-y-3">
                  {carePlans.map((cp) => (
                    <div
                      key={cp.id}
                      className="bg-emerald-50 border border-emerald-200 rounded-lg p-4"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-semibold text-gray-900 text-sm">
                          {cp.title || 'Care Plan'}
                        </span>
                        <div className="flex items-center gap-2">
                          <StatusPill status={cp.status} />
                          <span className="text-xs text-gray-400">
                            {formatDate(cp.created)}
                          </span>
                        </div>
                      </div>
                      {cp.description && (
                        <p className="text-sm text-gray-700 whitespace-pre-line leading-relaxed">
                          {cp.description}
                        </p>
                      )}
                      {cp.note?.[0]?.text && (
                        <div className="mt-2 border-t border-emerald-100 pt-2">
                          <p className="text-sm text-gray-600 whitespace-pre-line leading-relaxed">
                            {cp.note[0].text}
                          </p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Section>
    </div>
  );
}
