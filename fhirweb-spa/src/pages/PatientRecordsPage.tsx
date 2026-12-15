import { ready } from 'fhirclient/browser';
import React, { useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useParams } from 'react-router-dom';
import { ASSISTANT_NAME } from '../components/modals/AgentConversationModal';
import CarePlanTab from '../components/patient-records/CarePlanTab';
import ConditionTab from '../components/patient-records/ConditionTab';
import DiagnosticReportTab from '../components/patient-records/DiagnosticReportTab';
import EncounterTab from '../components/patient-records/EncounterTab';
import HarmonizerWorkflow from '../components/patient-records/HarmonizerWorkflow';
import MedicationTab from '../components/patient-records/MedicationTab';
import ObservationTab from '../components/patient-records/ObservationTab';
import OrdersTab from '../components/patient-records/OrdersTab';
import ProcedureTab from '../components/patient-records/ProcedureTab';
import RecordsConversationPanel from '../components/patient-records/RecordsConversationPanel';
import {
  buildExtraParams,
  COND_FILTERS,
  CP_FILTERS,
  DR_FILTERS,
  ENC_FILTERS,
  MED_DISP_FILTERS,
  MED_REQ_FILTERS,
  MED_STMT_FILTERS,
  MedSubTab,
  OBS_FILTERS,
  PAGE_SIZE,
  PROC_FILTERS,
  SR_FILTERS,
  TabId,
  TABS,
} from '../components/patient-records/RecordsQuery';
import RecordsSearch from '../components/patient-records/RecordsSearch';
import { locateRecordPage } from '../components/patient-records/RecordsSearchNavigation';
import { ResourceTabIntent } from '../components/patient-records/ResourceTab';
import { useClinicianRecordsNavigation } from '../components/patient-records/useClinicianRecordsNavigation';
import { useRecordsSearch } from '../components/patient-records/useRecordsSearch';
import {
  useGetPatientQuery,
  useLazySearchByPatientQuery,
  useSearchByPatientQuery,
} from '../services/fhir/client';
import { RootState } from '../store';

import { PatientRecordsConfig } from '../components/patient-records/PatientRecordsConfig';
import { getAuthenticatedHeaders } from '../services/auth/oidc';
import { AgentEndpointConfig } from '../types/agent';

// ─── Types ────────────────────────────────────────────────────────────────────

interface MissionRequestConfig {
  headers: Record<string, string>;
  channel: 'patient-portal' | 'in-app';
}

// Agent/AI API base URL (separate from FHIR server URL)
let AGENT_API_BASE_URL =
  import.meta.env.VITE_AGENT_API_BASE_URL || 'http://localhost:8080';

// Helper function - CORS now enabled on Azure server, so no proxy needed
const getApiProxyUrl = (url: string): string => {
  // Return URL as-is since CORS is now enabled on the Azure server
  return url.replace(/\/+$/, '');
};

// Use proxy URL in development mode
AGENT_API_BASE_URL = getApiProxyUrl(AGENT_API_BASE_URL);

const API_KEY = import.meta.env.VITE_API_KEY;
if (!API_KEY && import.meta.env.DEV) {
  console.warn(
    'VITE_API_KEY environment variable is not set. Some operations may fail.',
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const PatientRecordsPage: React.FC<{
  config: PatientRecordsConfig;
}> = ({ config }) => {
  const { id: patientId } = useParams<{ id: string }>();
  // Check if navigating from patient portal (for patient role users)
  const showBackToPatientPortal = config.returnTo === '/patient-portal';
  const authUserId = useSelector((state: RootState) => state.auth.user?.id);
  const canUseAgent = true;
  const isClinicianAgent = config.canConsult;
  const pollRunIdRef = useRef(0);

  const [activeTab, setActiveTab] = useState<TabId>('encounter');
  const [medSubTab, setMedSubTab] = useState<MedSubTab>('request');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [showFilter, setShowFilter] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showTabModal, setShowTabModal] = useState(false);
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});

  const resetSortFilter = () => {
    setSortDir('desc');
    setShowFilter(false);
    setFilterValues({});
    setCurrentPage(1);
  };

  const [currentPage, setCurrentPage] = useState(1);
  // Page to restore after a filter/sort reset triggered by search navigation.
  const pendingPageRef = useRef<number | null>(null);

  useEffect(() => {
    if (pendingPageRef.current !== null) {
      setCurrentPage(pendingPageRef.current);
      pendingPageRef.current = null;
      return;
    }
    setCurrentPage(1);
  }, [filterValues, sortDir]);

  // ── Search state ──
  const [showClinicianUpload, setShowClinicianUpload] = useState(false);
  const search = useRecordsSearch({
    patientId,
    baseUrl: AGENT_API_BASE_URL,
    apiKey: API_KEY,
  });
  const showGlobalSearch = search.visible;

  // ── Agent conversation modal state ──
  const [showAgentModal, setShowAgentModal] = useState(false);
  const [agentPanelHeight, setAgentPanelHeight] = useState(50);
  const [agentModalError, setAgentModalError] = useState<string | null>(null);
  const [agentTenantId, setAgentTenantId] = useState<string>(
    import.meta.env.VITE_TENANT_ID || 'default',
  );
  const [agentAccessToken, setAgentAccessToken] = useState<string | undefined>(
    undefined,
  );
  const [agentExtraHeaders, setAgentExtraHeaders] = useState<
    Record<string, string>
  >({});

  // Max automatic retry attempts

  // ── Upload panel resize state ──
  const [uploadPanelWidth, setUploadPanelWidth] = useState(40); // Default 40% width
  const [isResizing, setIsResizing] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // ── Ask AI panel mobile resize state ──
  // Default 50vh

  const [uploadPanelHeight, setUploadPanelHeight] = useState(50); // Default 50vh

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    setIsResizing(true);
    e.preventDefault();
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizing || !containerRef.current) return;

      const container = containerRef.current;
      const rect = container.getBoundingClientRect();
      const newWidth = ((rect.right - e.clientX) / rect.width) * 100;

      // Constrain width between 20% and 60%
      if (newWidth >= 20 && newWidth <= 60) {
        setUploadPanelWidth(newWidth);
      }
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    if (isResizing) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      return () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [isResizing]);

  // ── Agent panel mobile resize handlers ──

  const handleExpandUploadPanel = () => {
    setUploadPanelHeight((prev) => {
      if (prev <= 30) return 50;
      if (prev < 80) return 80;
      return 80;
    });
  };

  const handleCollapseUploadPanel = () => {
    setUploadPanelHeight((prev) => {
      if (prev >= 80) return 50;
      if (prev > 30) return 30;
      return 30;
    });
  };

  const resolveTenantId = (): string | null => {
    const direct =
      sessionStorage.getItem('tenantId') ||
      sessionStorage.getItem('tenant_id') ||
      localStorage.getItem('tenantId') ||
      localStorage.getItem('tenant_id');

    if (direct) return direct;

    for (const key of Object.keys(sessionStorage)) {
      const raw = sessionStorage.getItem(key);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw) as {
          tenantId?: string;
          tenant_id?: string;
          tenant?: string;
          tokenResponse?: {
            tenantId?: string;
            tenant_id?: string;
            tenant?: string;
          };
        };
        const tenant =
          parsed.tenantId ||
          parsed.tenant_id ||
          parsed.tenant ||
          parsed.tokenResponse?.tenantId ||
          parsed.tokenResponse?.tenant_id ||
          parsed.tokenResponse?.tenant;
        if (tenant) return tenant;
      } catch {
        // Ignore non-JSON values in session storage.
      }
    }

    return null;
  };

  const buildMissionRequestConfig = async (): Promise<MissionRequestConfig> => {
    let accessToken: string | undefined;
    let tenantId: string | null = resolveTenantId();

    try {
      const smartClient = await ready();
      accessToken = smartClient.state.tokenResponse?.access_token;
      const smartTenant = (smartClient.state as any)?.tenantId;
      if (!tenantId && smartTenant) tenantId = smartTenant;
    } catch {
      // We still allow session-derived context if SMART client is unavailable.
    }

    const resolvedTenantId =
      tenantId || import.meta.env.VITE_TENANT_ID || 'default';

    if (!patientId) {
      throw new Error('Patient context is missing in this page URL.');
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Tenant-ID': resolvedTenantId,
      'X-Patient-ID': patientId,
    };

    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    } else if (API_KEY) {
      headers['x-api-key'] = API_KEY;
    }

    const authenticatedHeaders = await getAuthenticatedHeaders(headers);
    if (authenticatedHeaders.Authorization) {
      return { headers: authenticatedHeaders, channel: 'patient-portal' };
    }
    if (API_KEY) return { headers: authenticatedHeaders, channel: 'in-app' };

    throw new Error(
      'No authentication context available. Please sign in or configure API key access.',
    );
  };

  const openAgentConversationModal = async () => {
    setAgentModalError(null);

    try {
      const { headers } = await buildMissionRequestConfig();
      const resolvedTenantId =
        headers['X-Tenant-ID'] || import.meta.env.VITE_TENANT_ID || 'default';
      const authorization = headers.Authorization || '';
      const token = authorization.startsWith('Bearer ')
        ? authorization.slice(7)
        : undefined;

      const passthroughHeaders: Record<string, string> = {};
      if (headers['x-api-key']) {
        passthroughHeaders['x-api-key'] = headers['x-api-key'];
      }

      setAgentTenantId(resolvedTenantId);
      setAgentAccessToken(token);
      setAgentExtraHeaders(passthroughHeaders);
      setShowAgentModal(true);
    } catch (err: any) {
      setAgentModalError(
        err?.message ||
          'Unable to initialize AI assistant. Please check your session and try again.',
      );
    }
  };

  const patientAgentConfig: AgentEndpointConfig = {
    ...config.agent,
    endpoint: `${AGENT_API_BASE_URL}/api/agent/AgentPersona/${config.agent.personaId}/AgentMission`,
    headers: agentExtraHeaders,
    supportsContinuation: true,
    ...(isClinicianAgent
      ? {
          // clinician-digital-twin sets requiresDelegation; the backend 403s without it.
          missionContext: { delegatedBy: authUserId || 'clinician' },
          // Broad summaries fan out across several resource types.
        }
      : {}),
  };

  useEffect(() => {
    return () => {
      pollRunIdRef.current += 1;
    };
  }, []);

  // ── Navigation from search results ──
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [searchByPatient] = useLazySearchByPatientQuery();

  // Mirrors each tab's own query so the record is located in the same list the tab shows.

  // Lists are paged, so find which page holds the record before opening its tab.

  const handleNavigate = async (
    tab: TabId,
    resourceId: string,
    medSubTab?: MedSubTab,
  ) => {
    search.closeResults();
    const page = await locateRecordPage({
      patientId,
      tab,
      resourceId,
      subTab: medSubTab,
      search: searchByPatient,
    });
    // Show the record in the default view: no filters, newest first.
    if (Object.keys(filterValues).length > 0 || sortDir !== 'desc') {
      pendingPageRef.current = page;
      setFilterValues({});
      setSortDir('desc');
    }
    setShowFilter(false);
    setActiveTab(tab);
    if (medSubTab) setMedSubTab(medSubTab);
    setCurrentPage(page);
    setExpandedId(resourceId);
    setHighlightId(resourceId);
  };

  useEffect(() => {
    if (!highlightId) return;
    let clearTimer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    // The row only exists once its page has loaded, so poll for it.
    const poll = setInterval(() => {
      const element = document.getElementById(`record-${highlightId}`);
      if (element) {
        clearInterval(poll);
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        clearTimer = setTimeout(() => setHighlightId(null), 2500);
      } else if (++attempts > 40) {
        clearInterval(poll);
        setHighlightId(null);
      }
    }, 150);
    return () => {
      clearInterval(poll);
      clearTimeout(clearTimer);
    };
  }, [highlightId]);

  // ── Patient ──
  const { data: patient } = useGetPatientQuery(patientId!, {
    skip: !patientId,
  });

  const patientName =
    patient?.name?.[0]?.text ||
    [patient?.name?.[0]?.given?.join(' '), patient?.name?.[0]?.family]
      .filter(Boolean)
      .join(' ') ||
    'Unknown Patient';
  const mrn = patient?.identifier?.[0]?.value || '—';

  useClinicianRecordsNavigation({
    enabled: config.canConsult,
    patientId,
    patient,
    patientName,
    openConversation: openAgentConversationModal,
  });

  // ── Data fetching (lazy) — all via searchByPatient for unified sort + filter ──
  const pageOffset = {
    _count: String(PAGE_SIZE),
    _offset: String((currentPage - 1) * PAGE_SIZE),
  };

  const encExtraParams = {
    ...buildExtraParams(ENC_FILTERS, filterValues, '_lastUpdated', sortDir),
    ...pageOffset,
  };
  const condExtraParams = {
    ...buildExtraParams(COND_FILTERS, filterValues, '_lastUpdated', sortDir),
    ...pageOffset,
  };
  const obsExtraParams = {
    ...buildExtraParams(OBS_FILTERS, filterValues, '_lastUpdated', sortDir),
    ...pageOffset,
  };
  const srExtraParams = {
    ...buildExtraParams(SR_FILTERS, filterValues, '_lastUpdated', sortDir),
    ...pageOffset,
  };
  const labDrExtraParams = {
    ...buildExtraParams(DR_FILTERS, filterValues, '_lastUpdated', sortDir),
    ...pageOffset,
    category: 'LAB,PAT',
  };
  const radDrExtraParams = {
    ...buildExtraParams(DR_FILTERS, filterValues, '_lastUpdated', sortDir),
    ...pageOffset,
    category: 'RAD',
  };
  const medReqExtraParams = {
    ...buildExtraParams(MED_REQ_FILTERS, filterValues, '_lastUpdated', sortDir),
    ...pageOffset,
  };
  const medDispExtraParams = {
    ...buildExtraParams(
      MED_DISP_FILTERS,
      filterValues,
      '_lastUpdated',
      sortDir,
    ),
    ...pageOffset,
  };
  const medStmtExtraParams = {
    ...buildExtraParams(
      MED_STMT_FILTERS,
      filterValues,
      '_lastUpdated',
      sortDir,
    ),
    ...pageOffset,
  };
  const procExtraParams = {
    ...buildExtraParams(PROC_FILTERS, filterValues, '_lastUpdated', sortDir),
    ...pageOffset,
  };
  const cpExtraParams = {
    ...buildExtraParams(CP_FILTERS, filterValues, '_lastUpdated', sortDir),
    ...pageOffset,
  };

  const {
    data: encBundle,
    isLoading: encLoading,
    error: encError,
    refetch: refetchEnc,
  } = useSearchByPatientQuery(
    {
      resourceType: 'Encounter',
      patientId: patientId!,
      extraParams: encExtraParams,
    },
    { skip: !patientId },
  );
  const {
    data: condBundle,
    isLoading: condLoading,
    error: condError,
    refetch: refetchCond,
  } = useSearchByPatientQuery(
    {
      resourceType: 'Condition',
      patientId: patientId!,
      extraParams: condExtraParams,
    },
    { skip: !patientId },
  );
  const {
    data: obsBundle,
    isLoading: obsLoading,
    error: obsError,
    refetch: refetchObs,
  } = useSearchByPatientQuery(
    {
      resourceType: 'Observation',
      patientId: patientId!,
      extraParams: obsExtraParams,
      customHeaders: { 'x-api-repository': 'ALL' },
    },
    { skip: !patientId },
  );
  const {
    data: srBundle,
    isLoading: srLoading,
    error: srError,
    refetch: refetchSr,
  } = useSearchByPatientQuery(
    {
      resourceType: 'ServiceRequest',
      patientId: patientId!,
      extraParams: srExtraParams,
    },
    { skip: !patientId },
  );
  const {
    data: labDrBundle,
    isLoading: labDrLoading,
    error: labDrError,
    refetch: refetchLabDr,
  } = useSearchByPatientQuery(
    {
      resourceType: 'DiagnosticReport',
      patientId: patientId!,
      extraParams: labDrExtraParams,
      customHeaders: { 'x-api-repository': 'ALL' },
    },
    { skip: !patientId },
  );
  const {
    data: radDrBundle,
    isLoading: radDrLoading,
    error: radDrError,
    refetch: refetchRadDr,
  } = useSearchByPatientQuery(
    {
      resourceType: 'DiagnosticReport',
      patientId: patientId!,
      extraParams: radDrExtraParams,
    },
    { skip: !patientId },
  );
  const {
    data: medReqBundle,
    isLoading: medReqLoading,
    error: medReqError,
  } = useSearchByPatientQuery(
    {
      resourceType: 'MedicationRequest',
      patientId: patientId!,
      extraParams: medReqExtraParams,
    },
    { skip: !patientId },
  );
  const {
    data: medDispBundle,
    isLoading: medDispLoading,
    error: medDispError,
  } = useSearchByPatientQuery(
    {
      resourceType: 'MedicationDispense',
      patientId: patientId!,
      extraParams: medDispExtraParams,
    },
    { skip: !patientId },
  );
  const {
    data: medStmtBundle,
    isLoading: medStmtLoading,
    error: medStmtError,
  } = useSearchByPatientQuery(
    {
      resourceType: 'MedicationStatement',
      patientId: patientId!,
      extraParams: medStmtExtraParams,
    },
    { skip: !patientId },
  );
  const {
    data: procBundle,
    isLoading: procLoading,
    error: procError,
  } = useSearchByPatientQuery(
    {
      resourceType: 'Procedure',
      patientId: patientId!,
      extraParams: procExtraParams,
    },
    { skip: !patientId },
  );
  const {
    data: cpBundle,
    isLoading: cpLoading,
    error: cpError,
  } = useSearchByPatientQuery(
    {
      resourceType: 'CarePlan',
      patientId: patientId!,
      extraParams: cpExtraParams,
    },
    { skip: !patientId },
  );

  // Refetch all patient data when note upload completes successfully
  const handleRecordsChanged = () => {
    try {
      refetchEnc().catch(() => {});
      refetchCond().catch(() => {});
      refetchObs().catch(() => {});
      refetchSr().catch(() => {});
      refetchLabDr().catch(() => {});
      refetchRadDr().catch(() => {});
    } catch (error) {
      console.error('Error refetching after upload:', error);
    }
  };

  // ── Resource extraction ──
  const encounters = (encBundle?.entry ?? [])
    .map((e) => e.resource as any)
    .filter(Boolean);
  const conditions = (condBundle?.entry ?? [])
    .map((e) => e.resource as any)
    .filter(Boolean)
    .filter(
      (c: any) => c.clinicalStatus?.coding?.[0]?.code !== 'entered-in-error',
    );
  // Include all observations with any category or no category; only exclude entered-in-error
  const observations = (obsBundle?.entry ?? [])
    .map((e) => e.resource as any)
    .filter(Boolean)
    .filter((o: any) => o.status !== 'entered-in-error');
  const serviceRequests = (srBundle?.entry ?? [])
    .map((e) => e.resource as any)
    .filter(Boolean);
  const allDiagnosticReports = [] as any[]; // kept for reference; use labResults/radReports below

  const isLabReport = (dr: any) =>
    dr.category?.some((c: any) =>
      c.coding?.some(
        (cd: any) =>
          cd.code === 'LAB' ||
          cd.code === '4321000179101' ||
          cd.display?.toLowerCase().includes('lab'),
      ),
    ) ?? true;

  const isRadReport = (dr: any) =>
    dr.category?.some((c: any) =>
      c.coding?.some(
        (cd: any) =>
          cd.code === 'RAD' ||
          cd.code === '4261000179101' ||
          cd.display?.toLowerCase().includes('rad') ||
          cd.display?.toLowerCase().includes('imaging'),
      ),
    );

  void allDiagnosticReports;
  void isLabReport;
  void isRadReport; // kept for reference

  const labResults = (labDrBundle?.entry ?? [])
    .map((e) => e.resource as any)
    .filter(Boolean);
  const radReports = (radDrBundle?.entry ?? [])
    .map((e) => e.resource as any)
    .filter(Boolean);

  const medRequests = (medReqBundle?.entry ?? [])
    .map((e) => e.resource as any)
    .filter(Boolean);
  const medDispenses = (medDispBundle?.entry ?? [])
    .map((e) => e.resource as any)
    .filter(Boolean);
  const medStatements = (medStmtBundle?.entry ?? [])
    .map((e) => e.resource as any)
    .filter(Boolean);
  const procedures = (procBundle?.entry ?? [])
    .map((e) => e.resource as any)
    .filter(Boolean);
  const carePlans = (cpBundle?.entry ?? [])
    .map((e) => e.resource as any)
    .filter(Boolean);

  // ── Toggle helper ──
  const toggle = (id: string) =>
    setExpandedId((prev) => (prev === id ? null : id));

  const resourceView = {
    currentPage,
    sortDir,
    showFilter,
    filterValues,
    expandedId,
    highlightId,
  };
  const handleResourceIntent = (intent: ResourceTabIntent) => {
    switch (intent.type) {
      case 'page':
        setCurrentPage(intent.page);
        break;
      case 'sort':
        setSortDir((direction) => (direction === 'desc' ? 'asc' : 'desc'));
        break;
      case 'filter':
        setFilterValues(intent.values);
        break;
      case 'expand':
        toggle(intent.id);
        break;
      case 'medication':
        setMedSubTab(intent.subTab);
        setExpandedId(null);
        resetSortFilter();
        setCurrentPage(1);
        break;
    }
  };

  // ─── Tab renders ──────────────────────────────────────────────────────────

  return (
    <div className="h-screen bg-gray-50 flex flex-col">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="max-w-7xl mx-auto">
          {config.returnTo === '/queue' && (
            <Link
              to="/queue"
              className="text-sm text-blue-600 hover:text-blue-800 flex items-center gap-1 mb-2"
            >
              ← Back to Queue
            </Link>
          )}
          {showBackToPatientPortal && (
            <Link
              to="/patient-portal"
              className="text-sm text-blue-600 hover:text-blue-800 flex items-center gap-1 mb-2"
            >
              ← Back to Patient Portal
            </Link>
          )}
          <div className="flex flex-col md:flex-row items-start md:items-start justify-between gap-3">
            <div className="flex flex-col md:flex-row md:items-center md:gap-4 gap-1">
              <h1 className="text-lg md:text-xl font-bold text-gray-900">
                Patient Records
              </h1>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs md:text-sm text-gray-600">
                  {patientName}
                </span>
                <button
                  onClick={() => alert(`MRN: ${mrn}`)}
                  className="text-xs text-gray-400 bg-gray-100 hover:bg-gray-200 px-2 py-0.5 rounded cursor-pointer transition-colors"
                  title="Click to view MRN"
                >
                  {mrn}
                </button>
              </div>
            </div>
            <div className="flex flex-col gap-2 w-full md:w-auto">
              {/* Mobile: Compact button row */}
              <div className="md:hidden flex items-center gap-1.5 w-full">
                {canUseAgent && (
                  <button
                    onClick={() => {
                      if (!showAgentModal) {
                        openAgentConversationModal();
                        setShowClinicianUpload(false);
                      } else {
                        setShowAgentModal(false);
                      }
                    }}
                    className={`flex items-center justify-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors flex-1 ${
                      showAgentModal
                        ? 'bg-gradient-to-r from-indigo-500 to-fuchsia-500 text-white border-indigo-600'
                        : 'bg-gradient-to-r from-indigo-50 to-fuchsia-50 text-indigo-700 border-indigo-200 hover:from-indigo-100 hover:to-fuchsia-100 hover:border-indigo-300'
                    }`}
                  >
                    <span
                      className={`relative inline-flex h-5 w-5 items-center justify-center rounded-full shrink-0 ${
                        showAgentModal
                          ? 'bg-white shadow-[0_0_0_2px_rgba(99,102,241,0.3)]'
                          : 'bg-gradient-to-br from-indigo-500 via-blue-500 to-fuchsia-500 shadow-[0_0_0_2px_rgba(99,102,241,0.15)]'
                      }`}
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        fill="currentColor"
                        viewBox="0 0 24 24"
                        className={`w-3 h-3 ${
                          showAgentModal ? 'text-indigo-600' : 'text-white'
                        }`}
                      >
                        <path d="M11.14 2.223a.75.75 0 0 1 1.72 0l.665 1.928a4.5 4.5 0 0 0 2.79 2.79l1.928.666a.75.75 0 0 1 0 1.719l-1.928.666a4.5 4.5 0 0 0-2.79 2.79l-.665 1.928a.75.75 0 0 1-1.72 0l-.665-1.928a4.5 4.5 0 0 0-2.79-2.79l-1.928-.666a.75.75 0 0 1 0-1.72l1.928-.665a4.5 4.5 0 0 0 2.79-2.79l.665-1.928Zm7.028 10.646a.75.75 0 0 1 1.664 0l.267.74a2.25 2.25 0 0 0 1.343 1.343l.74.267a.75.75 0 0 1 0 1.664l-.74.267a2.25 2.25 0 0 0-1.343 1.343l-.267.74a.75.75 0 0 1-1.664 0l-.267-.74a2.25 2.25 0 0 0-1.343-1.343l-.74-.267a.75.75 0 0 1 0-1.664l.74-.267a2.25 2.25 0 0 0 1.343-1.343l.267-.74Zm-13.5 2.25a.75.75 0 0 1 1.664 0l.126.35a1.5 1.5 0 0 0 .896.896l.35.126a.75.75 0 0 1 0 1.664l-.35.126a1.5 1.5 0 0 0-.896.896l-.126.35a.75.75 0 0 1-1.664 0l-.126-.35a1.5 1.5 0 0 0-.896-.896l-.35-.126a.75.75 0 0 1 0-1.664l.35-.126a1.5 1.5 0 0 0 .896-.896l.126-.35Z" />
                      </svg>
                    </span>
                    <span className="sm:hidden md:inline">
                      {isClinicianAgent ? 'AI Consult' : 'Ask'}
                    </span>
                    <span className="hidden sm:inline md:hidden">
                      {isClinicianAgent ? 'AI Consult' : 'Ask'}
                    </span>
                  </button>
                )}

                {config.canUploadReview && (
                  <button
                    onClick={() => {
                      setShowClinicianUpload((s) => !s);
                      if (!showClinicianUpload) {
                        setShowAgentModal(false);
                      }
                    }}
                    className={`flex items-center justify-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors flex-1 ${
                      showClinicianUpload
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-gray-600 border-gray-300 hover:border-emerald-400 hover:text-emerald-600'
                    }`}
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                      strokeWidth={1.5}
                      stroke="currentColor"
                      className="w-3.5 h-3.5 shrink-0"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M7.5 10.5 12 15m0 0 4.5-4.5M12 15V3"
                      />
                    </svg>
                    <span>Upload &amp; Review</span>
                  </button>
                )}

                {/* Mobile: More Menu Button */}
                <div className="relative">
                  <button
                    onClick={() => setShowMoreMenu((s) => !s)}
                    className="flex items-center justify-center gap-1 px-3 py-1.5 rounded text-xs font-medium border border-gray-300 bg-white text-gray-600 hover:bg-gray-50 transition-colors shrink-0"
                    title="More options"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      fill="currentColor"
                      viewBox="0 0 24 24"
                      className="w-4 h-4"
                    >
                      <circle cx="12" cy="5" r="2" />
                      <circle cx="12" cy="12" r="2" />
                      <circle cx="12" cy="19" r="2" />
                    </svg>
                  </button>

                  {/* More Menu Dropdown */}
                  {showMoreMenu && (
                    <div className="absolute right-0 mt-1 bg-white border border-gray-300 rounded-lg shadow-lg z-50">
                      <button
                        onClick={() => {
                          search.toggle();
                          setShowMoreMenu(false);
                        }}
                        className="flex items-center gap-2 w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 border-b border-gray-200 last:border-b-0"
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={1.5}
                          stroke="currentColor"
                          className="w-4 h-4"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
                          />
                        </svg>
                        Semantic Search
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Desktop: Full button row */}
              <div className="hidden md:flex flex-row md:items-center gap-2 w-full md:w-auto">
                {canUseAgent && (
                  <button
                    onClick={() => {
                      if (!showAgentModal) {
                        openAgentConversationModal();
                        setShowClinicianUpload(false);
                      } else {
                        setShowAgentModal(false);
                      }
                    }}
                    className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-semibold border transition-colors ${
                      showAgentModal
                        ? 'bg-gradient-to-r from-indigo-500 to-fuchsia-500 text-white border-indigo-600'
                        : 'bg-gradient-to-r from-indigo-50 to-fuchsia-50 text-indigo-700 border-indigo-200 hover:from-indigo-100 hover:to-fuchsia-100 hover:border-indigo-300'
                    }`}
                  >
                    <span
                      className={`relative inline-flex h-6 w-6 items-center justify-center rounded-full ${
                        showAgentModal
                          ? 'bg-white shadow-[0_0_0_2px_rgba(99,102,241,0.3)]'
                          : 'bg-gradient-to-br from-indigo-500 via-blue-500 to-fuchsia-500 shadow-[0_0_0_2px_rgba(99,102,241,0.15)]'
                      }`}
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        fill="currentColor"
                        viewBox="0 0 24 24"
                        className={`w-3.5 h-3.5 ${
                          showAgentModal ? 'text-indigo-600' : 'text-white'
                        }`}
                      >
                        <path d="M11.14 2.223a.75.75 0 0 1 1.72 0l.665 1.928a4.5 4.5 0 0 0 2.79 2.79l1.928.666a.75.75 0 0 1 0 1.719l-1.928.666a4.5 4.5 0 0 0-2.79 2.79l-.665 1.928a.75.75 0 0 1-1.72 0l-.665-1.928a4.5 4.5 0 0 0-2.79-2.79l-1.928-.666a.75.75 0 0 1 0-1.72l1.928-.665a4.5 4.5 0 0 0 2.79-2.79l.665-1.928Zm7.028 10.646a.75.75 0 0 1 1.664 0l.267.74a2.25 2.25 0 0 0 1.343 1.343l.74.267a.75.75 0 0 1 0 1.664l-.74.267a2.25 2.25 0 0 0-1.343 1.343l-.267.74a.75.75 0 0 1-1.664 0l-.267-.74a2.25 2.25 0 0 0-1.343-1.343l-.74-.267a.75.75 0 0 1 0-1.664l.74-.267a2.25 2.25 0 0 0 1.343-1.343l.267-.74Zm-13.5 2.25a.75.75 0 0 1 1.664 0l.126.35a1.5 1.5 0 0 0 .896.896l.35.126a.75.75 0 0 1 0 1.664l-.35.126a1.5 1.5 0 0 0-.896.896l-.126.35a.75.75 0 0 1-1.664 0l-.126-.35a1.5 1.5 0 0 0-.896-.896l-.35-.126a.75.75 0 0 1 0-1.664l.35-.126a1.5 1.5 0 0 0 .896-.896l.126-.35Z" />
                      </svg>
                      {showAgentModal && (
                        <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-amber-300 ring-1 ring-white" />
                      )}
                    </span>
                    {isClinicianAgent ? 'AI Consult' : 'Ask AI'}
                  </button>
                )}

                {config.canUploadReview && (
                  <button
                    onClick={() => {
                      setShowClinicianUpload((s) => !s);
                      if (!showClinicianUpload) {
                        setShowAgentModal(false);
                      }
                    }}
                    className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium border transition-colors ${
                      showClinicianUpload
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-gray-600 border-gray-300 hover:border-emerald-400 hover:text-emerald-600'
                    }`}
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                      strokeWidth={1.5}
                      stroke="currentColor"
                      className="w-4 h-4"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M7.5 10.5 12 15m0 0 4.5-4.5M12 15V3"
                      />
                    </svg>
                    Upload & Review
                  </button>
                )}

                {/* Desktop: Semantic Search Button */}
                <button
                  onClick={search.toggle}
                  className={`hidden md:flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium border transition-colors ${
                    showGlobalSearch
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-gray-600 border-gray-300 hover:border-blue-400 hover:text-blue-600'
                  }`}
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={1.5}
                    stroke="currentColor"
                    className="w-4 h-4"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
                    />
                  </svg>
                  Semantic Search
                </button>

                {/* Mobile: More Menu Button */}
                <div className="md:hidden relative">
                  <button
                    onClick={() => setShowMoreMenu((s) => !s)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded text-sm font-medium border border-gray-300 bg-white text-gray-600 hover:bg-gray-50 transition-colors"
                    title="More options"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      fill="currentColor"
                      viewBox="0 0 24 24"
                      className="w-4 h-4"
                    >
                      <circle cx="12" cy="5" r="2" />
                      <circle cx="12" cy="12" r="2" />
                      <circle cx="12" cy="19" r="2" />
                    </svg>
                  </button>

                  {/* More Menu Dropdown */}
                  {showMoreMenu && (
                    <div className="absolute right-0 mt-1 bg-white border border-gray-300 rounded-lg shadow-lg z-50">
                      <button
                        onClick={() => {
                          search.toggle();
                          setShowMoreMenu(false);
                        }}
                        className="flex items-center gap-2 w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 border-b border-gray-200 last:border-b-0"
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={1.5}
                          stroke="currentColor"
                          className="w-4 h-4"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
                          />
                        </svg>
                        Semantic Search
                      </button>
                    </div>
                  )}
                </div>
              </div>
              {showGlobalSearch && (
                <RecordsSearch
                  controller={search}
                  onNavigate={handleNavigate}
                />
              )}
              {agentModalError && canUseAgent && (
                <p className="text-xs text-red-600 max-w-[480px] text-right">
                  {agentModalError}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Tab bar and Content — Responsive Split Pane Layout */}
      <div
        ref={containerRef}
        className="flex flex-col md:flex-row flex-1 overflow-hidden"
        style={{ userSelect: isResizing ? 'none' : 'auto' }}
      >
        {/* Left side: Tab bar and records */}
        <div className="flex flex-col flex-1 overflow-auto md:min-w-0">
          {/* Tab bar */}
          <div className="bg-white border-b border-gray-200 shrink-0">
            <div className="max-w-7xl mx-auto px-6">
              {/* Mobile: Tab Dropdown and Filters on same line */}
              <div className="md:hidden flex items-center gap-1.5 py-2">
                {/* Hamburger Menu Icon */}
                <svg
                  className="w-4 h-4 text-gray-600 shrink-0"
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={2}
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M4 6h16M4 12h16M4 18h16"
                  />
                </svg>
                {/* Tab Dropdown - Button opens modal */}
                <button
                  onClick={() => setShowTabModal(true)}
                  className="flex-1 min-w-0 px-2 py-1.5 pr-7 text-xs font-medium border border-gray-300 rounded bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 hover:bg-gray-50 transition-colors appearance-none cursor-pointer relative"
                >
                  <span className="truncate text-left block">
                    {TABS.find((t) => t.id === activeTab)?.label ||
                      'Select Tab'}
                  </span>
                  {/* Dropdown Chevron */}
                  <svg
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-600 pointer-events-none"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={2}
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M19 14l-7-7m0 0L5 14"
                    />
                  </svg>
                </button>
                {/* Filters Button - Icon only (Azure DevOps style) */}
                <button
                  onClick={() => setShowFilter((s) => !s)}
                  className={`shrink-0 px-2 py-1.5 rounded border transition-colors flex items-center justify-center ${
                    showFilter
                      ? 'bg-blue-100 border-blue-300 text-blue-700'
                      : 'bg-white border-gray-300 text-gray-600 hover:bg-gray-50'
                  }`}
                  title={showFilter ? 'Hide Filters' : 'Show Filters'}
                >
                  <svg
                    className="w-4 h-4"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={2}
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M4 6h16M6 12h12M9 18h6"
                    />
                  </svg>
                </button>
              </div>

              {/* Desktop: Tab Bar and Filters */}
              <div className="hidden md:flex items-center justify-between gap-4">
                <div className="flex overflow-x-auto flex-1">
                  {TABS.map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => {
                        setActiveTab(tab.id);
                        setExpandedId(null);
                        resetSortFilter();
                      }}
                      className={`px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                        activeTab === tab.id
                          ? 'border-blue-600 text-blue-600'
                          : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Filters Button (Azure DevOps style) */}
                <button
                  onClick={() => setShowFilter((s) => !s)}
                  className={`shrink-0 text-xs px-3 py-1.5 rounded border font-medium transition-colors flex items-center gap-1 ${
                    showFilter
                      ? 'bg-blue-100 border-blue-300 text-blue-700'
                      : 'bg-white border-gray-300 text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  <svg
                    className="w-4 h-4"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={2}
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M4 6h16M6 12h12M9 18h6"
                    />
                  </svg>
                  {showFilter ? 'Hide Filters' : 'Filters'}
                </button>
              </div>
            </div>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-auto px-6 py-6">
            <div className="max-w-7xl">
              {activeTab === 'encounter' && (
                <EncounterTab
                  data={{
                    resources: encounters,
                    pagination: encBundle,
                    loading: encLoading,
                    error: encError,
                  }}
                  view={resourceView}
                  onIntent={handleResourceIntent}
                />
              )}
              {activeTab === 'condition' && (
                <ConditionTab
                  data={{
                    resources: conditions,
                    pagination: condBundle,
                    loading: condLoading,
                    error: condError,
                  }}
                  view={resourceView}
                  onIntent={handleResourceIntent}
                />
              )}
              {activeTab === 'observation' && (
                <ObservationTab
                  data={{
                    resources: observations,
                    pagination: obsBundle,
                    loading: obsLoading,
                    error: obsError,
                  }}
                  view={resourceView}
                  onIntent={handleResourceIntent}
                />
              )}
              {activeTab === 'orders' && (
                <OrdersTab
                  data={{
                    resources: serviceRequests,
                    pagination: srBundle,
                    loading: srLoading,
                    error: srError,
                  }}
                  view={resourceView}
                  onIntent={handleResourceIntent}
                />
              )}
              {activeTab === 'lab-results' && (
                <DiagnosticReportTab
                  data={{
                    resources: labResults,
                    loading: labDrLoading,
                    pagination: labDrBundle,
                    error: labDrError,
                  }}
                  view={resourceView}
                  onIntent={handleResourceIntent}
                />
              )}
              {activeTab === 'rad-report' && (
                <DiagnosticReportTab
                  data={{
                    resources: radReports,
                    loading: radDrLoading,
                    pagination: radDrBundle,
                    error: radDrError,
                  }}
                  view={resourceView}
                  onIntent={handleResourceIntent}
                />
              )}
              {activeTab === 'medication' && (
                <MedicationTab
                  requests={{
                    resources: medRequests,
                    pagination: medReqBundle,
                    loading: medReqLoading,
                    error: medReqError,
                  }}
                  dispenses={{
                    resources: medDispenses,
                    pagination: medDispBundle,
                    loading: medDispLoading,
                    error: medDispError,
                  }}
                  statements={{
                    resources: medStatements,
                    pagination: medStmtBundle,
                    loading: medStmtLoading,
                    error: medStmtError,
                  }}
                  subTab={medSubTab}
                  view={resourceView}
                  onIntent={handleResourceIntent}
                />
              )}
              {activeTab === 'procedure' && (
                <ProcedureTab
                  data={{
                    resources: procedures,
                    pagination: procBundle,
                    loading: procLoading,
                    error: procError,
                  }}
                  view={resourceView}
                  onIntent={handleResourceIntent}
                />
              )}
              {activeTab === 'careplan' && (
                <CarePlanTab
                  data={{
                    resources: carePlans,
                    pagination: cpBundle,
                    loading: cpLoading,
                    error: cpError,
                  }}
                  view={resourceView}
                  onIntent={handleResourceIntent}
                />
              )}
            </div>
          </div>
        </div>

        {/* Resize handle — Desktop only */}
        {((config.canUploadReview && showClinicianUpload) ||
          (canUseAgent && showAgentModal)) && (
          <div
            onMouseDown={handleMouseDown}
            className={`hidden md:block w-1 bg-gray-200 hover:bg-blue-400 transition-colors cursor-col-resize shrink-0 ${
              isResizing ? 'bg-blue-500' : ''
            }`}
          />
        )}

        {/* Right side: Upload panel — Desktop side panel, Mobile bottom sheet */}
        {config.canUploadReview && showClinicianUpload && (
          <div
            className="bg-emerald-50 border-l border-emerald-200 overflow-auto shrink-0
              fixed md:static bottom-0 left-0 right-0 md:bottom-auto md:left-auto md:right-auto
              w-screen md:w-auto md:h-auto max-h-screen z-40 md:z-auto
              border-t md:border-t-0 rounded-t-2xl md:rounded-none overflow-y-auto md:overflow-auto"
            style={{
              ...(window.matchMedia('(min-width: 768px)').matches
                ? { width: `${uploadPanelWidth}%` }
                : { height: `${uploadPanelHeight}vh` }),
            }}
          >
            {/* Mobile drag handle */}
            <div className="md:hidden flex justify-center py-2 sticky top-0 bg-emerald-50 border-b border-emerald-200">
              <div className="w-12 h-1 bg-emerald-300 rounded-full" />
            </div>

            <div className="sticky top-0 md:top-0 bg-emerald-50 border-b border-emerald-200 p-4 z-10 flex items-start justify-between gap-2">
              <div className="flex-1">
                <h2 className="text-sm font-semibold text-emerald-900">
                  Upload Scanned Medical Report
                </h2>
                <p className="text-xs text-emerald-800 mt-1">
                  Select a scanned file (PDF/image) to extract clinical data
                </p>
              </div>
              <div className="md:hidden flex items-center gap-2 shrink-0">
                <button
                  onClick={handleExpandUploadPanel}
                  className="text-emerald-600 hover:text-emerald-800 hover:bg-emerald-100 rounded p-1 transition-colors"
                  title="Expand upload panel"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={2.5}
                    stroke="currentColor"
                    className="w-5 h-5"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 19V5m0 0l-7 7m7-7l7 7"
                    />
                  </svg>
                </button>
                <button
                  onClick={handleCollapseUploadPanel}
                  className="text-emerald-600 hover:text-emerald-800 hover:bg-emerald-100 rounded p-1 transition-colors"
                  title="Collapse upload panel"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={2.5}
                    stroke="currentColor"
                    className="w-5 h-5"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 5v14m0 0l-7-7m7 7l7-7"
                    />
                  </svg>
                </button>
              </div>
              <button
                onClick={() => setShowClinicianUpload(false)}
                className="shrink-0 text-emerald-600 hover:text-emerald-800 hover:bg-emerald-100 rounded p-1 transition-colors"
                title="Close upload panel"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={2}
                  stroke="currentColor"
                  className="w-5 h-5"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>

            <HarmonizerWorkflow
              key={patientId}
              patientId={patientId!}
              canUploadReview={config.canUploadReview}
              buildMissionRequestConfig={buildMissionRequestConfig}
              onRecordsChanged={handleRecordsChanged}
            />
          </div>
        )}

        {/* Right side: Ask AI panel — Desktop side panel, Mobile bottom sheet */}
        {canUseAgent && showAgentModal && (
          <RecordsConversationPanel
            title={
              isClinicianAgent
                ? `${ASSISTANT_NAME} · Clinical AI Assistant`
                : 'Ask About My Health Conditions'
            }
            description={
              isClinicianAgent
                ? `Ask about ${patientName}'s health concerns, assess the presenting problem, or type SOAP notes, and AI will summarise and generate structured data`
                : 'Chat with AI to get health insights based on your records.'
            }
            patientId={patientId}
            tenantId={agentTenantId}
            accessToken={agentAccessToken}
            agentConfig={patientAgentConfig}
            width={uploadPanelWidth}
            height={agentPanelHeight}
            onExpand={() =>
              setAgentPanelHeight((previous) =>
                previous <= 30 ? 50 : previous < 80 ? 80 : 80,
              )
            }
            onCollapse={() =>
              setAgentPanelHeight((previous) =>
                previous >= 80 ? 50 : previous > 30 ? 30 : 30,
              )
            }
            onClose={() => setShowAgentModal(false)}
          />
        )}

        {/* Tab Selection Modal - Mobile only */}
        {showTabModal && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 md:hidden"
            onClick={() => setShowTabModal(false)}
          >
            <div
              className="bg-white rounded-t-2xl sm:rounded-xl shadow-2xl w-full sm:w-96 max-h-[70vh] sm:max-h-[80vh] overflow-y-auto flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="sticky top-0 bg-white border-b border-gray-200 p-4 flex items-center justify-between">
                <h2 className="text-base font-semibold text-gray-900">
                  Select Tab
                </h2>
                <button
                  onClick={() => setShowTabModal(false)}
                  className="p-1 hover:bg-gray-100 rounded-lg transition-colors"
                  aria-label="Close"
                >
                  <svg
                    className="w-5 h-5 text-gray-600"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              </div>

              {/* Tab List */}
              <div className="flex-1 overflow-y-auto">
                {TABS.map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => {
                      setActiveTab(tab.id);
                      setExpandedId(null);
                      resetSortFilter();
                      setShowFilter(false);
                      setShowTabModal(false);
                    }}
                    className={`w-full px-4 py-3 text-left text-sm font-medium border-b border-gray-100 transition-colors ${
                      activeTab === tab.id
                        ? 'bg-blue-50 text-blue-700 border-l-4 border-l-blue-600'
                        : 'bg-white text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PatientRecordsPage;
