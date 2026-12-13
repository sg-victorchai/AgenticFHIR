import type {
  CarePlan,
  Condition,
  MedicationRequest,
  Observation,
  ServiceRequest,
} from 'fhir/r5';
import { Encounter } from 'fhir/r5';
import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AssessmentStep } from '../../components/clinical/consult/AssessmentStep';
import { ExamStep } from '../../components/clinical/consult/ExamStep';
import { LabStep } from '../../components/clinical/consult/LabStep';
import { ManagementStep } from '../../components/clinical/consult/ManagementStep';
import type {
  RecordedItem,
  TabId,
} from '../../components/clinical/consult/metadata';
import { STEPS } from '../../components/clinical/consult/metadata';
import { RadiologyStep } from '../../components/clinical/consult/RadiologyStep';
import { useAssessmentStep } from '../../components/clinical/consult/useAssessmentStep';
import { useExamStep } from '../../components/clinical/consult/useExamStep';
import { useManagementStep } from '../../components/clinical/consult/useManagementStep';
import { useOrdersStep } from '../../components/clinical/consult/useOrdersStep';
import { useVitalsStep } from '../../components/clinical/consult/useVitalsStep';
import { VitalsStep } from '../../components/clinical/consult/VitalsStep';
import {
  useCreateResourceMutation,
  useGetPatientQuery,
  useGetResourceByIdQuery,
  useSearchByEncounterQuery,
  useUpdateResourceMutation,
} from '../../services/fhir/client';
import { getOperationOutcomeMessage } from '../../utils/fhirError';

// ─── Types ────────────────────────────────────────────────────────────────────

const ClinicalConsultPage: React.FC = () => {
  const { id: patientId, encounterId } = useParams<{
    id: string;
    encounterId: string;
  }>();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<TabId>('vitals');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [createResource, { isLoading: isCreating }] =
    useCreateResourceMutation();
  const [updateResource, { isLoading: isFinishing }] =
    useUpdateResourceMutation();

  const { data: patient } = useGetPatientQuery(patientId!);
  const { data: encounterResource } = useGetResourceByIdQuery(
    { resourceType: 'Encounter', id: encounterId! },
    { skip: !encounterId },
  );
  const encounter = encounterResource as Encounter | undefined;

  const { data: obsBundle, isLoading: obsLoading } = useSearchByEncounterQuery(
    { resourceType: 'Observation', encounterId: encounterId! },
    { skip: !encounterId },
  );
  const { data: srBundle, isLoading: srLoading } = useSearchByEncounterQuery(
    { resourceType: 'ServiceRequest', encounterId: encounterId! },
    { skip: !encounterId },
  );
  const { data: condBundle, isLoading: condLoading } =
    useSearchByEncounterQuery(
      { resourceType: 'Condition', encounterId: encounterId! },
      { skip: !encounterId },
    );
  const { data: medBundle, isLoading: medLoading } = useSearchByEncounterQuery(
    { resourceType: 'MedicationRequest', encounterId: encounterId! },
    { skip: !encounterId },
  );
  const { data: cpBundle, isLoading: cpLoading } = useSearchByEncounterQuery(
    { resourceType: 'CarePlan', encounterId: encounterId! },
    { skip: !encounterId },
  );

  const patientName = patient
    ? patient.name?.[0]?.text ||
    [
      patient.name?.[0]?.prefix?.join(' '),
      patient.name?.[0]?.given?.join(' '),
      patient.name?.[0]?.family,
    ]
      .filter(Boolean)
      .join(' ')
    : '';

  const encounterReason =
    (encounter as any)?.reason?.[0]?.value?.[0]?.concept?.text ||
    'Outpatient Visit';
  const encounterStart = encounter?.actualPeriod?.start
    ? new Date(encounter.actualPeriod.start).toLocaleString()
    : '';

  // Created item state per step
  const [vitalsItems, setVitalsItems] = useState<RecordedItem[]>([]);
  const [examItems, setExamItems] = useState<RecordedItem[]>([]);
  const [labOrderItems, setLabOrderItems] = useState<RecordedItem[]>([]);
  const [radOrderItems, setRadOrderItems] = useState<RecordedItem[]>([]);
  const [diagnosisItems, setDiagnosisItems] = useState<RecordedItem[]>([]);
  const [medicationItems, setMedicationItems] = useState<RecordedItem[]>([]);
  const [carePlanItem, setCarePlanItem] = useState<RecordedItem | null>(null);
  const [rawVitals, setRawVitals] = useState<Observation[]>([]);
  const [isEditingVitals, setIsEditingVitals] = useState(false);

  const preloadedRef = React.useRef(false);

  useEffect(() => {
    if (preloadedRef.current) return;
    if (obsLoading || srLoading || condLoading || medLoading || cpLoading)
      return;
    preloadedRef.current = true;

    const observations = (
      (obsBundle?.entry
        ?.map((e: any) => e.resource)
        .filter(Boolean) as Observation[]) || []
    ).filter((o) => o.status !== 'entered-in-error');
    const vitalsFromFHIR = observations.filter(
      (o) => o.category?.[0]?.coding?.[0]?.code === 'vital-signs',
    );
    const examFromFHIR = observations.filter(
      (o) => o.category?.[0]?.coding?.[0]?.code === 'exam',
    );

    const vitalsLoaded: RecordedItem[] = [];
    vitalsFromFHIR.forEach((o) => {
      if (o.component?.length) {
        o.component.forEach((comp) => {
          const name = comp.code?.coding?.[0]?.display || '?';
          const val = comp.valueQuantity?.value ?? '—';
          const unit = comp.valueQuantity?.unit || '';
          vitalsLoaded.push({
            id: `${o.id!}-${name}`,
            display: `${name}: ${val} ${unit}`.trim(),
          });
        });
      } else {
        const name = o.code?.coding?.[0]?.display || o.code?.text || 'Vital';
        const val = o.valueQuantity?.value ?? o.valueString ?? '—';
        const unit = o.valueQuantity?.unit || '';
        vitalsLoaded.push({
          id: o.id!,
          display: `${name}: ${val} ${unit}`.trim(),
        });
      }
    });
    if (vitalsLoaded.length > 0) setVitalsItems(vitalsLoaded);
    setRawVitals(vitalsFromFHIR);

    const examLoaded: RecordedItem[] = examFromFHIR.map((o) => {
      const system = o.code?.text || o.code?.coding?.[0]?.display || 'System';
      const finding = o.valueString || '—';
      const isNormal = o.interpretation?.[0]?.coding?.[0]?.code === 'N';
      return {
        id: o.id!,
        display: `[${system}] ${finding}`,
        note: isNormal ? 'Normal' : 'Abnormal',
      };
    });
    if (examLoaded.length > 0) setExamItems(examLoaded);

    const serviceRequests =
      (srBundle?.entry
        ?.map((e: any) => e.resource)
        .filter(Boolean) as ServiceRequest[]) || [];
    const labLoaded: RecordedItem[] = [];
    const radLoaded: RecordedItem[] = [];
    const RAD_SR_CODES = new Set(['394914008', '310061009']);
    const SNOMED_SYS = 'http://snomed.info/sct';
    serviceRequests.forEach((sr) => {
      const catCode =
        sr.category?.[0]?.coding?.find((cd: any) => cd.system === SNOMED_SYS)
          ?.code ??
        (sr.code as any)?.concept?.coding?.[0]?.code ??
        '';
      const catDisplay =
        sr.category?.[0]?.coding?.[0]?.display ||
        sr.category?.[0]?.text ||
        (sr.code as any)?.concept?.coding?.[0]?.display ||
        '';
      const testName = (sr.code as any)?.concept?.text || catDisplay || 'Order';
      const item: RecordedItem = {
        id: sr.id!,
        display: testName,
        note: `${catDisplay} · ${sr.priority || 'routine'}`.toUpperCase(),
      };
      if (RAD_SR_CODES.has(catCode)) {
        radLoaded.push(item);
      } else {
        labLoaded.push(item);
      }
    });
    if (labLoaded.length > 0) setLabOrderItems(labLoaded);
    if (radLoaded.length > 0) setRadOrderItems(radLoaded);

    const conditions =
      (condBundle?.entry
        ?.map((e: any) => e.resource)
        .filter(Boolean) as Condition[]) || [];
    const diagLoaded: RecordedItem[] = conditions.map((c) => {
      const text = c.code?.text || c.code?.coding?.[0]?.display || 'Diagnosis';
      const severity = c.severity?.coding?.[0]?.display || '';
      const verif = c.verificationStatus?.coding?.[0]?.code || '';
      return {
        id: c.id!,
        display: text,
        note: `${severity} · ${verif}`.replace(/^ · | · $/, ''),
      };
    });
    if (diagLoaded.length > 0) setDiagnosisItems(diagLoaded);

    const medReqs =
      (medBundle?.entry
        ?.map((e: any) => e.resource)
        .filter(Boolean) as MedicationRequest[]) || [];
    const medLoaded: RecordedItem[] = medReqs.map((mr) => {
      const drug = (mr.medication as any)?.concept?.text || 'Medication';
      const dosage = mr.dosageInstruction?.[0]?.text || '';
      return { id: mr.id!, display: drug, note: dosage };
    });
    if (medLoaded.length > 0) setMedicationItems(medLoaded);

    const carePlans =
      (cpBundle?.entry
        ?.map((e: any) => e.resource)
        .filter(Boolean) as CarePlan[]) || [];
    if (carePlans.length > 0) {
      const cp = carePlans[0];
      setCarePlanItem({
        id: cp.id!,
        display: cp.title || 'Care Plan',
        note: cp.description || '',
      });
    }
  }, [
    obsLoading,
    srLoading,
    condLoading,
    medLoading,
    cpLoading,
    obsBundle,
    srBundle,
    condBundle,
    medBundle,
    cpBundle,
  ]);

  const [isAddingMore, setIsAddingMore] = useState<Record<TabId, boolean>>({
    vitals: false,
    exam: false,
    lab: false,
    rad: false,
    assessment: false,
    management: false,
  });

  // ── VITALS ────────────────────────────────────────────────────────────────

  const {
    vitalsForm,
    setVitalsForm,
    vitalsError,
    handleSaveVitals,
    prepareVitalsEdit,
  } = useVitalsStep({
    patientId,
    patientName,
    encounterId,
    createResource,
    setRawVitals,
    setVitalsItems,
    setIsEditingVitals,
    rawVitals,
  });

  const { examForm, setExamForm, examError, handleSaveExam } = useExamStep({
    patientId,
    patientName,
    encounterId,
    createResource,
    setExamItems,
  });

  const { orderForm, setOrderForm, ordersError, handleSaveOrder } =
    useOrdersStep({
      activeTab,
      patientId,
      patientName,
      encounterId,
      createResource,
      setRadOrderItems,
      setLabOrderItems,
    });

  const { diagForm, setDiagForm, diagError, handleSaveDiagnosis } =
    useAssessmentStep({
      patientId,
      patientName,
      encounterId,
      createResource,
      setDiagnosisItems,
    });

  const {
    medForm,
    setMedForm,
    medError,
    carePlanForm,
    setCarePlanForm,
    carePlanError,
    handleSaveMedication,
    handleSaveCarePlan,
  } = useManagementStep({
    patientId,
    patientName,
    encounterId,
    createResource,
    setMedicationItems,
    setCarePlanItem,
  });

  const tabCounts: Record<TabId, number> = {
    vitals: vitalsItems.length,
    exam: examItems.length,
    lab: labOrderItems.length,
    rad: radOrderItems.length,
    assessment: diagnosisItems.length,
    management: medicationItems.length + (carePlanItem ? 1 : 0),
  };

  const [finishError, setFinishError] = useState('');

  const handleFinishConsult = async () => {
    setFinishError('');
    if (!encounterResource || !encounterId) return;
    // Transition: in-consultation → awaiting-medication
    // Mark in-consultation entry as completed (with end time), push medication entry
    const enc = encounterResource as Encounter;
    const now = new Date().toISOString();
    const locs = [...((enc.location || []) as any[])];
    const idx = locs.reduceRight(
      (found: number, l: any, i: number) =>
        found === -1 &&
          l?.location?.identifier?.value === 'in-consultation' &&
          (l.status === 'active' || l.status === 'planned')
          ? i
          : found,
      -1,
    );
    if (idx >= 0) {
      const existing = locs[idx];
      locs[idx] = {
        ...existing,
        status: 'completed',
        period: { ...(existing.period || {}), end: now },
      };
    }
    locs.push({
      location: { identifier: { value: 'medication' } },
      status: 'planned',
    });
    const updated = { ...enc, status: 'in-progress' as const, location: locs };
    const result = await updateResource({
      resourceType: 'Encounter',
      id: encounterId!,
      resource: updated as unknown as Encounter,
    });
    if ('data' in result) {
      navigate('/queue');
    } else {
      setFinishError(
        getOperationOutcomeMessage('error' in result ? result.error : null) ||
        'Failed to finish consult. Please try again.',
      );
    }
  };

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="-mx-4 -mt-8 flex flex-col min-h-screen">
      {/* ── Sticky demographic bar ─────────────────────────────────────────── */}
      <div className="sticky top-0 z-40 bg-white border-b border-gray-200 shadow-sm px-5 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1">
        <div className="flex items-center gap-3 min-w-0">
          <div className="bg-blue-700 rounded-full h-9 w-9 flex items-center justify-center text-white font-bold text-base flex-shrink-0">
            {patientName.charAt(0).toUpperCase() || '?'}
          </div>
          <div className="min-w-0">
            <span className="font-bold text-gray-900 text-base leading-tight block truncate">
              {patientName || '—'}
            </span>
            <div className="flex flex-wrap gap-x-3 gap-y-0 text-xs text-gray-500">
              {patient?.birthDate && (
                <span>
                  DOB:{' '}
                  <strong className="text-gray-700">{patient.birthDate}</strong>
                </span>
              )}
              {patient?.gender && (
                <span>
                  Sex:{' '}
                  <strong className="text-gray-700 capitalize">
                    {patient.gender}
                  </strong>
                </span>
              )}
              {patient?.identifier?.[0]?.value && (
                <span>
                  ID:{' '}
                  <strong className="text-gray-700 font-mono">
                    {patient.identifier[0].value}
                  </strong>
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="hidden sm:block h-8 border-l border-gray-200 mx-1" />

        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-gray-600">
          <span className="font-medium text-gray-800">{encounterReason}</span>
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-800">
            In Progress
          </span>
          {encounterStart && (
            <span className="text-xs text-gray-400">{encounterStart}</span>
          )}
        </div>

        <div className="ml-auto flex items-center gap-2 flex-shrink-0">
          {finishError && (
            <span className="text-xs text-red-600">{finishError}</span>
          )}
          <button
            onClick={handleFinishConsult}
            disabled={isFinishing}
            className="md:hidden bg-green-600 hover:bg-green-700 text-white text-xs font-semibold px-3 py-1.5 rounded-md disabled:opacity-50 transition-colors"
          >
            {isFinishing ? 'Finishing…' : '✓ Finish'}
          </button>
          <Link
            to="/queue"
            className="text-xs bg-gray-100 text-gray-700 font-medium px-3 py-1.5 rounded-md hover:bg-gray-200 transition-colors"
          >
            ← Queue
          </Link>
        </div>
      </div>

      {/* ── Body: sidebar + content ────────────────────────────────────────── */}
      <div className="flex flex-1">
        {/* Left step-wizard sidebar */}
        <aside
          className={`${sidebarCollapsed ? 'w-12' : 'w-56'} flex-shrink-0 border-r border-gray-200 bg-gray-50 sticky top-[52px] self-start h-[calc(100vh-52px)] overflow-y-auto hidden md:flex flex-col transition-all duration-200`}
        >
          <div
            className={`flex ${sidebarCollapsed ? 'justify-center' : 'justify-end'} p-1.5`}
          >
            <button
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              className="p-1 text-gray-400 hover:text-gray-600 hover:bg-gray-200 rounded text-sm leading-none"
              title={sidebarCollapsed ? 'Expand menu' : 'Collapse menu'}
            >
              {sidebarCollapsed ? '›' : '‹'}
            </button>
          </div>
          {!sidebarCollapsed && (
            <>
              <nav className="flex-1 py-2">
                {STEPS.map((step) => (
                  <button
                    key={step.id}
                    onClick={() => setActiveTab(step.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm text-left transition-colors ${activeTab === step.id
                      ? 'bg-blue-50 text-blue-700 font-semibold border-r-2 border-blue-600'
                      : 'text-gray-600 hover:bg-gray-100 hover:text-gray-800'
                      }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${activeTab === step.id
                        ? 'bg-blue-600 text-white'
                        : tabCounts[step.id] > 0
                          ? 'bg-green-500 text-white'
                          : 'bg-gray-200 text-gray-600'
                        }`}
                    >
                      {tabCounts[step.id] > 0 ? '✓' : step.step}
                    </span>
                    <span className="truncate">{step.label}</span>
                    {tabCounts[step.id] > 0 && (
                      <span className="ml-auto text-xs font-semibold text-green-600">
                        {tabCounts[step.id]}
                      </span>
                    )}
                  </button>
                ))}
              </nav>
              <div className="p-3 border-t border-gray-200">
                <button
                  onClick={handleFinishConsult}
                  disabled={isFinishing}
                  className="w-full bg-green-600 hover:bg-green-700 text-white text-sm font-semibold py-2.5 px-3 rounded-lg disabled:opacity-50 transition-colors"
                >
                  {isFinishing ? 'Finishing…' : '✓ Finish Consult'}
                </button>
                {finishError && (
                  <p className="text-xs text-red-600 mt-1 text-center">
                    {finishError}
                  </p>
                )}
              </div>
            </>
          )}
        </aside>

        {/* Main step content */}
        <main className="flex-1 min-w-0 px-6 py-5">
          {/* Step header */}
          <div className="flex items-center justify-between mb-5">
            <div>
              <span className="text-xs text-gray-400 font-medium uppercase tracking-wider">
                Step {STEPS.findIndex((s) => s.id === activeTab) + 1} of{' '}
                {STEPS.length}
              </span>
              <h2 className="text-lg font-bold text-gray-800 mt-0.5">
                {STEPS.find((s) => s.id === activeTab)?.label}
              </h2>
            </div>
            <div className="flex items-center gap-2">
              {STEPS.findIndex((s) => s.id === activeTab) > 0 && (
                <button
                  onClick={() => {
                    const idx = STEPS.findIndex((s) => s.id === activeTab);
                    setActiveTab(STEPS[idx - 1].id);
                  }}
                  className="text-sm text-gray-500 hover:text-gray-700 border border-gray-200 hover:border-gray-400 px-3 py-1.5 rounded-md transition-colors"
                >
                  ← Prev
                </button>
              )}
              {STEPS.findIndex((s) => s.id === activeTab) < STEPS.length - 1 ? (
                <button
                  onClick={() => {
                    const idx = STEPS.findIndex((s) => s.id === activeTab);
                    setActiveTab(STEPS[idx + 1].id);
                  }}
                  className="text-sm text-blue-600 hover:text-blue-800 border border-blue-200 hover:border-blue-400 px-3 py-1.5 rounded-md transition-colors"
                >
                  Next →
                </button>
              ) : (
                <button
                  onClick={handleFinishConsult}
                  disabled={isFinishing}
                  className="text-sm bg-green-600 hover:bg-green-700 text-white font-semibold px-4 py-1.5 rounded-md disabled:opacity-50 transition-colors"
                >
                  {isFinishing ? 'Finishing…' : '✓ Finish Consult'}
                </button>
              )}
            </div>
          </div>

          <div className="bg-white shadow rounded-lg p-6">
            {/* ── VITALS ── */}
            {activeTab === 'vitals' && (
              <VitalsStep
                vitalsItems={vitalsItems}
                isEditingVitals={isEditingVitals}
                prepareVitalsEdit={prepareVitalsEdit}
                vitalsForm={vitalsForm}
                setVitalsForm={setVitalsForm}
                vitalsError={vitalsError}
                handleSaveVitals={handleSaveVitals}
                isCreating={isCreating}
                setIsEditingVitals={setIsEditingVitals}
              />
            )}

            {/* ── PHYSICAL EXAM ── */}
            {activeTab === 'exam' && (
              <ExamStep
                examItems={examItems}
                isAddingMore={isAddingMore}
                setIsAddingMore={setIsAddingMore}
                examForm={examForm}
                setExamForm={setExamForm}
                examError={examError}
                handleSaveExam={handleSaveExam}
                isCreating={isCreating}
              />
            )}

            {/* ── LAB INVESTIGATIONS ── */}
            {activeTab === 'lab' && (
              <LabStep
                labOrderItems={labOrderItems}
                isAddingMore={isAddingMore}
                setIsAddingMore={setIsAddingMore}
                orderForm={orderForm}
                setOrderForm={setOrderForm}
                ordersError={ordersError}
                handleSaveOrder={handleSaveOrder}
                isCreating={isCreating}
              />
            )}

            {/* ── RADIOLOGY ORDERS ── */}
            {activeTab === 'rad' && (
              <RadiologyStep
                radOrderItems={radOrderItems}
                isAddingMore={isAddingMore}
                setIsAddingMore={setIsAddingMore}
                orderForm={orderForm}
                setOrderForm={setOrderForm}
                ordersError={ordersError}
                handleSaveOrder={handleSaveOrder}
                isCreating={isCreating}
              />
            )}

            {/* ── ASSESSMENT ── */}
            {activeTab === 'assessment' && (
              <AssessmentStep
                diagnosisItems={diagnosisItems}
                isAddingMore={isAddingMore}
                setIsAddingMore={setIsAddingMore}
                vitalsItems={vitalsItems}
                examItems={examItems}
                labOrderItems={labOrderItems}
                radOrderItems={radOrderItems}
                diagForm={diagForm}
                setDiagForm={setDiagForm}
                diagError={diagError}
                handleSaveDiagnosis={handleSaveDiagnosis}
                isCreating={isCreating}
              />
            )}

            {/* ── MANAGEMENT ── */}
            {activeTab === 'management' && (
              <ManagementStep
                medicationItems={medicationItems}
                carePlanItem={carePlanItem}
                isAddingMore={isAddingMore}
                setIsAddingMore={setIsAddingMore}
                medForm={medForm}
                setMedForm={setMedForm}
                medError={medError}
                handleSaveMedication={handleSaveMedication}
                isCreating={isCreating}
                carePlanForm={carePlanForm}
                setCarePlanForm={setCarePlanForm}
                carePlanError={carePlanError}
                handleSaveCarePlan={handleSaveCarePlan}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
};

export default ClinicalConsultPage;
