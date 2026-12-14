import {
  CarePlan,
  Condition,
  DiagnosticReport,
  Encounter,
  MedicationDispense,
  MedicationRequest,
  MedicationStatement,
  Observation,
  Procedure,
  ServiceRequest,
} from 'fhir/r5';
import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AssessmentReadSection } from '../../components/clinical/consult-note/AssessmentReadSection';
import { CarePlanReadSection } from '../../components/clinical/consult-note/CarePlanReadSection';
import { ExamReadSection } from '../../components/clinical/consult-note/ExamReadSection';
import { InvestigationsReadSection } from '../../components/clinical/consult-note/InvestigationsReadSection';
import { LabOrdersReadSection } from '../../components/clinical/consult-note/LabOrdersReadSection';
import { LabResultsReadSection } from '../../components/clinical/consult-note/LabResultsReadSection';
import { MedicationDispenseReadSection } from '../../components/clinical/consult-note/MedicationDispenseReadSection';
import { MedicationRequestReadSection } from '../../components/clinical/consult-note/MedicationRequestReadSection';
import { MedicationsReadSection } from '../../components/clinical/consult-note/MedicationsReadSection';
import { MedicationStatementReadSection } from '../../components/clinical/consult-note/MedicationStatementReadSection';
import {
  extractResources,
  formatDT,
} from '../../components/clinical/consult-note/metadata';
import { NotesReadSection } from '../../components/clinical/consult-note/NotesReadSection';
import { ProcedureReadSection } from '../../components/clinical/consult-note/ProcedureReadSection';
import { RadOrdersReadSection } from '../../components/clinical/consult-note/RadOrdersReadSection';
import { RadReportsReadSection } from '../../components/clinical/consult-note/RadReportsReadSection';
import { mapConsultNoteSections } from '../../components/clinical/consult-note/sectionMapping';
import type { AddFormProps } from '../../components/clinical/consult-note/types';
import { VitalsReadSection } from '../../components/clinical/consult-note/VitalsReadSection';
import {
  useCreateResourceMutation,
  useGetPatientQuery,
  useGetResourceByIdQuery,
  useSearchByEncounterQuery,
  useUpdateResourceMutation,
} from '../../services/fhir/client';
import LabReportModal from './LabReportModal';

const ConsultNoteDetailPage: React.FC = () => {
  const { id: patientId, encounterId } = useParams<{
    id: string;
    encounterId: string;
  }>();
  const [createResource, { isLoading: isSaving }] = useCreateResourceMutation();
  const [updateResource] = useUpdateResourceMutation();

  const { data: patient } = useGetPatientQuery(patientId!);
  const { data: encounterResource, isLoading: encounterLoading } =
    useGetResourceByIdQuery(
      { resourceType: 'Encounter', id: encounterId! },
      { skip: !encounterId },
    );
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
  const { data: drBundle, isLoading: drLoading } = useSearchByEncounterQuery(
    { resourceType: 'DiagnosticReport', encounterId: encounterId! },
    { skip: !encounterId },
  );
  const { data: medDispBundle, isLoading: medDispLoading } =
    useSearchByEncounterQuery(
      { resourceType: 'MedicationDispense', encounterId: encounterId! },
      { skip: !encounterId },
    );
  const { data: medStatBundle, isLoading: medStatLoading } =
    useSearchByEncounterQuery(
      { resourceType: 'MedicationStatement', encounterId: encounterId! },
      { skip: !encounterId },
    );
  const { data: procBundle, isLoading: procLoading } =
    useSearchByEncounterQuery(
      { resourceType: 'Procedure', encounterId: encounterId! },
      { skip: !encounterId },
    );

  const encounter = encounterResource as Encounter | undefined;
  const allObs = extractResources<Observation>(obsBundle).filter(
    (o) => o.status !== 'entered-in-error',
  );
  const serviceRequests = extractResources<ServiceRequest>(srBundle);
  const conditions = extractResources<Condition>(condBundle);
  const medications = extractResources<MedicationRequest>(medBundle);
  const carePlans = extractResources<CarePlan>(cpBundle);
  const diagnosticReports = extractResources<DiagnosticReport>(drBundle);
  const medicationDispenses =
    extractResources<MedicationDispense>(medDispBundle);
  const medicationStatements =
    extractResources<MedicationStatement>(medStatBundle);
  const procedures = extractResources<Procedure>(procBundle);

  const {
    labOrders,
    radOrders,
    labReports,
    radReports,
    vitals,
    examFindings,
    labObservations,
    otherObs,
    latestVitals,
  } = mapConsultNoteSections(allObs, serviceRequests, diagnosticReports);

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
    encounter?.type?.[0]?.text ||
    'Encounter';
  const isEditable = encounter?.status === 'in-progress';

  const isLoading =
    encounterLoading ||
    obsLoading ||
    srLoading ||
    condLoading ||
    medLoading ||
    cpLoading ||
    drLoading ||
    medDispLoading ||
    medStatLoading ||
    procLoading;

  const formProps: Omit<AddFormProps, 'onDone'> = {
    patientId: patientId!,
    patientName,
    encounterId: encounterId!,
    createResource,
    isSaving,
  };

  // ── Sidebar sections ──────────────────────────────────────────────────────
  const SIDEBAR_SECTIONS = [
    { id: 'notes', label: 'Patient Notes', icon: '📋' },
    { id: 'vitals', label: 'Vital Signs', icon: '♥' },
    { id: 'exam', label: 'Physical Exam', icon: 'E' },
    { id: 'investigations', label: 'Investigations', icon: 'Ix' },
    { id: 'lab-orders', label: 'Lab Orders', icon: '🔬', indent: true },
    { id: 'rad-orders', label: 'Rad Orders', icon: '📷', indent: true },
    { id: 'lab-results', label: 'Lab Results', icon: '🧪', indent: true },
    { id: 'rad-reports', label: 'Rad Reports', icon: '📡', indent: true },
    { id: 'assessment', label: 'Assessment', icon: 'Dx' },
    { id: 'medications', label: 'Medications', icon: 'Rx' },
    {
      id: 'medication-request',
      label: 'Medication Request',
      icon: '💊',
      indent: true,
    },
    {
      id: 'medication-dispense',
      label: 'Medication Dispense',
      icon: '💊',
      indent: true,
    },
    {
      id: 'medication-statement',
      label: 'Medication Statement',
      icon: '💊',
      indent: true,
    },
    { id: 'procedure', label: 'Procedure', icon: '⚕️' },
    { id: 'care-plan', label: 'Care Plan', icon: '📝' },
  ];

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activeSection, setActiveSection] = useState('notes');
  const [filterText, setFilterText] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [selectedLabReport, setSelectedLabReport] =
    useState<DiagnosticReport | null>(null);

  useEffect(() => {
    setFilterText('');
    setExpandedId(null);
  }, [activeSection]);

  const codeBadge = (coding?: Array<{ system?: string; code?: string }>) => {
    if (!coding?.length) return null;
    const c = coding[0];
    if (!c.code) return null;
    const prefix = c.system?.includes('snomed')
      ? 'SNOMED'
      : c.system?.includes('loinc')
        ? 'LOINC'
        : c.system?.includes('rxnorm')
          ? 'RxNorm'
          : '';
    return `${prefix ? prefix + ' ' : ''}${c.code}`;
  };

  return (
    // Escape the container's px-4 py-8 padding to go full-width
    <div className="-mx-4 -mt-8 flex flex-col min-h-screen">
      {/* ── Sticky demographic bar ─────────────────────────────────────────── */}
      <div className="sticky top-0 z-40 bg-white border-b border-gray-200 shadow-sm px-5 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1">
        {/* Avatar + name */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="bg-slate-700 rounded-full h-9 w-9 flex items-center justify-center text-white font-bold text-base flex-shrink-0">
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

        {/* Divider */}
        <div className="hidden sm:block h-8 border-l border-gray-200 mx-1" />

        {/* Encounter info */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-gray-600">
          <span className="font-medium text-gray-800">{encounterReason}</span>
          {encounter && (
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                encounter.status === 'in-progress'
                  ? 'bg-blue-100 text-blue-800'
                  : (encounter.status as string) === 'finished' ||
                      encounter.status === 'completed'
                    ? 'bg-green-100 text-green-800'
                    : 'bg-gray-100 text-gray-600'
              }`}
            >
              {encounter.status}
            </span>
          )}
          {encounter?.actualPeriod?.start && (
            <span className="text-xs text-gray-400">
              {formatDT(encounter.actualPeriod.start)}
            </span>
          )}
          {encounter?.identifier?.[0]?.value && (
            <span className="text-xs text-gray-500">
              Visit ID:{' '}
              <strong className="text-gray-700 font-mono">
                {encounter.identifier[0].value}
              </strong>
            </span>
          )}
        </div>

        {/* Actions on the right */}
        <div className="ml-auto flex items-center gap-2 flex-shrink-0">
          {isEditable && (
            <Link
              to={`/patient/${patientId}/encounter/${encounterId}/consult`}
              className="text-xs bg-amber-500 text-white font-semibold px-3 py-1.5 rounded-md hover:bg-amber-600 transition-colors"
            >
              Open Consult Wizard →
            </Link>
          )}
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
        {/* Left sidebar */}
        <aside
          className={`${sidebarCollapsed ? 'w-10' : 'w-52'} flex-shrink-0 border-r border-gray-200 bg-gray-50 sticky top-[52px] self-start h-[calc(100vh-52px)] overflow-y-auto hidden md:flex flex-col transition-all duration-200`}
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
            <nav className="py-1 flex-1 overflow-y-auto">
              {SIDEBAR_SECTIONS.map(({ id, label, icon, indent }) => (
                <button
                  key={id}
                  onClick={() => setActiveSection(id)}
                  className={`w-full flex items-center gap-2.5 ${indent ? 'pl-8 pr-4' : 'px-4'} py-2 text-sm text-left transition-colors ${
                    activeSection === id
                      ? 'bg-blue-50 text-blue-700 font-semibold border-r-2 border-blue-600'
                      : indent
                        ? 'text-gray-500 hover:bg-gray-100 hover:text-gray-700'
                        : 'text-gray-600 hover:bg-gray-100 hover:text-gray-800'
                  }`}
                >
                  <span className="text-xs w-5 text-center flex-shrink-0 opacity-70">
                    {icon}
                  </span>
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </nav>
          )}
        </aside>

        {/* Main content */}
        <main className="flex-1 min-w-0 px-5 py-5">
          {isLoading ? (
            <div className="flex justify-center items-center h-32">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
            </div>
          ) : (
            <>
              {/* ── Patient Notes (full scrollable clinical note) ── */}
              {activeSection === 'notes' && (
                <NotesReadSection
                  isEditable={isEditable}
                  patientId={patientId}
                  encounterId={encounterId}
                  latestVitals={latestVitals}
                  formProps={formProps}
                  vitals={vitals}
                  updateResource={updateResource}
                  examFindings={examFindings}
                  serviceRequests={serviceRequests}
                  otherObs={otherObs}
                  labObservations={labObservations}
                  conditions={conditions}
                  medications={medications}
                  carePlans={carePlans}
                />
              )}

              {/* ── Vital Signs ── */}
              {activeSection === 'vitals' && (
                <VitalsReadSection
                  vitals={vitals}
                  isEditable={isEditable}
                  formProps={formProps}
                  updateResource={updateResource}
                  filterText={filterText}
                  setFilterText={setFilterText}
                />
              )}

              {/* ── Physical Examination ── */}
              {activeSection === 'exam' && (
                <ExamReadSection
                  examFindings={examFindings}
                  isEditable={isEditable}
                  formProps={formProps}
                  filterText={filterText}
                  setFilterText={setFilterText}
                  setExpandedId={setExpandedId}
                  expandedId={expandedId}
                />
              )}

              {/* ── Investigations (parent overview) ── */}
              {activeSection === 'investigations' && (
                <InvestigationsReadSection
                  serviceRequests={serviceRequests}
                  labReports={labReports}
                  radReports={radReports}
                  labOrders={labOrders}
                  radOrders={radOrders}
                  setActiveSection={setActiveSection}
                />
              )}

              {/* ── Lab Orders ── */}
              {activeSection === 'lab-orders' && (
                <LabOrdersReadSection
                  labOrders={labOrders}
                  isEditable={isEditable}
                  formProps={formProps}
                  filterText={filterText}
                  setFilterText={setFilterText}
                  setExpandedId={setExpandedId}
                  expandedId={expandedId}
                  codeBadge={codeBadge}
                />
              )}

              {/* ── Rad Orders ── */}
              {activeSection === 'rad-orders' && (
                <RadOrdersReadSection
                  radOrders={radOrders}
                  isEditable={isEditable}
                  formProps={formProps}
                  filterText={filterText}
                  setFilterText={setFilterText}
                  setExpandedId={setExpandedId}
                  expandedId={expandedId}
                  codeBadge={codeBadge}
                />
              )}

              {/* ── Lab Results ── */}
              {activeSection === 'lab-results' && (
                <LabResultsReadSection
                  labReports={labReports}
                  labObservations={labObservations}
                  filterText={filterText}
                  setFilterText={setFilterText}
                  codeBadge={codeBadge}
                  setExpandedId={setExpandedId}
                  expandedId={expandedId}
                  setSelectedLabReport={setSelectedLabReport}
                />
              )}

              {/* ── Rad Reports ── */}
              {activeSection === 'rad-reports' && (
                <RadReportsReadSection
                  radReports={radReports}
                  filterText={filterText}
                  setFilterText={setFilterText}
                  codeBadge={codeBadge}
                  setExpandedId={setExpandedId}
                  expandedId={expandedId}
                />
              )}

              {/* ── Assessment ── */}
              {activeSection === 'assessment' && (
                <AssessmentReadSection
                  conditions={conditions}
                  isEditable={isEditable}
                  formProps={formProps}
                  filterText={filterText}
                  setFilterText={setFilterText}
                  setExpandedId={setExpandedId}
                  expandedId={expandedId}
                />
              )}

              {/* ── Medications (parent overview) ── */}
              {activeSection === 'medications' && (
                <MedicationsReadSection
                  medications={medications}
                  medicationDispenses={medicationDispenses}
                  medicationStatements={medicationStatements}
                  setActiveSection={setActiveSection}
                />
              )}

              {/* ── Medication Request ── */}
              {activeSection === 'medication-request' && (
                <MedicationRequestReadSection
                  medications={medications}
                  isEditable={isEditable}
                  formProps={formProps}
                  filterText={filterText}
                  setFilterText={setFilterText}
                  setExpandedId={setExpandedId}
                  expandedId={expandedId}
                  codeBadge={codeBadge}
                />
              )}

              {/* ── Medication Dispense ── */}
              {activeSection === 'medication-dispense' && (
                <MedicationDispenseReadSection
                  medicationDispenses={medicationDispenses}
                  filterText={filterText}
                  setFilterText={setFilterText}
                  setExpandedId={setExpandedId}
                  expandedId={expandedId}
                  codeBadge={codeBadge}
                />
              )}

              {/* ── Medication Statement ── */}
              {activeSection === 'medication-statement' && (
                <MedicationStatementReadSection
                  medicationStatements={medicationStatements}
                  filterText={filterText}
                  setFilterText={setFilterText}
                  setExpandedId={setExpandedId}
                  expandedId={expandedId}
                  codeBadge={codeBadge}
                />
              )}

              {/* ── Procedure ── */}
              {activeSection === 'procedure' && (
                <ProcedureReadSection
                  procedures={procedures}
                  filterText={filterText}
                  setFilterText={setFilterText}
                  setExpandedId={setExpandedId}
                  expandedId={expandedId}
                />
              )}

              {/* ── Care Plan ── */}
              {activeSection === 'care-plan' && (
                <CarePlanReadSection
                  carePlans={carePlans}
                  isEditable={isEditable}
                  formProps={formProps}
                  filterText={filterText}
                  setFilterText={setFilterText}
                  setExpandedId={setExpandedId}
                  expandedId={expandedId}
                  codeBadge={codeBadge}
                />
              )}

              {/* ── Inpatient Admission ── */}
            </>
          )}

          {/* Footer */}
          <div className="mt-6 flex items-center justify-between pb-8">
            <div className="flex gap-2">
              <Link
                to="/queue"
                className="bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium py-2 px-5 rounded-md transition-colors text-sm"
              >
                ← Queue
              </Link>
              <Link
                to={`/patient/${patientId}/encounter`}
                className="bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium py-2 px-5 rounded-md transition-colors text-sm"
              >
                Visit History
              </Link>
            </div>
            {isEditable && (
              <Link
                to={`/patient/${patientId}/encounter/${encounterId}/consult`}
                className="bg-amber-500 hover:bg-amber-600 text-white font-medium py-2 px-5 rounded-md transition-colors text-sm"
              >
                Open Full Consult Wizard →
              </Link>
            )}
          </div>
        </main>
      </div>

      {/* ── Lab Report Modal ── */}
      {selectedLabReport && (
        <LabReportModal
          report={selectedLabReport}
          onClose={() => setSelectedLabReport(null)}
        />
      )}
    </div>
  );
};

export default ConsultNoteDetailPage;
