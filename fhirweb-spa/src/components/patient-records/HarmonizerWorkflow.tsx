import React, { useState, useEffect, useRef } from 'react';
import { fmt } from './ResourceDisplay';
import { ResourceSummaryContent } from '../common/AgentResponseFormatter';
import {
  FhirResourceEditor as FriendlyHarmonizerEditor,
  friendlyFieldLabel,
} from '../common/FhirResourceEditor';
import { extractOperationOutcomeText } from '../../utils/fhirError';
import {
  createHarmonizerReviewService,
  HarmonizerPendingMission,
  HarmonizerReviewRecord,
} from '../../services/harmonizerReviewService';

interface HarmonizerWorkflowProps {
  patientId: string;
  canUploadReview: boolean;
  buildMissionRequestConfig: () => Promise<{
    headers: Record<string, string>;
    channel: 'patient-portal' | 'in-app';
  }>;
  onRecordsChanged: () => void;
}

interface HarmonizerJobStatusResponse {
  executionId?: string;
  jobId?: string;
  status?: string;
  personaId?: string;
  completedAt?: number;
  totalDurationMs?: number;
  currentStep?: string;
  stepResults?: HarmonizerStepResult[];
  progress?: {
    percentComplete?: number;
  };
  error?: string;
  message?: string;
  pollUrl?: string;
  reviewUrl?: string;
  interventionId?: string;
}
interface HarmonizerStepResult {
  stepName?: string;
  step?: string;
  name?: string;
  status?: string;
  durationMs?: number;
  durationSeconds?: number;
  summary?: Record<string, unknown> | string;
}
interface HarmonizerJobSummaryResponse {
  personaId?: string;
  tenantId?: string;
  status?: string;
  stepResults?: HarmonizerStepResult[];
  summary?: Record<string, unknown>;
  riskFlags?: Array<Record<string, unknown> | string>;
}
const AGENT_API_BASE_URL = (
  import.meta.env.VITE_AGENT_API_BASE_URL || 'http://localhost:8080'
).replace(/\/+$/, '');
const HARMONIZER_PERSONA_ID = 'clinical-docs-harmonizer';
const HARMONIZER_IMPORT_URL =
  import.meta.env.VITE_HARMONIZER_IMPORT_URL ||
  `${AGENT_API_BASE_URL}/api/persona/DataPipelinePersona/${HARMONIZER_PERSONA_ID}/$execute`;
const HARMONIZER_STATUS_URL_BASE =
  import.meta.env.VITE_HARMONIZER_STATUS_URL_BASE ||
  `${AGENT_API_BASE_URL}/api/persona/DataPipelinePersona/${HARMONIZER_PERSONA_ID}/$status`;
const harmonizerReviewService =
  createHarmonizerReviewService(AGENT_API_BASE_URL);
const HARMONIZER_POLL_INTERVAL_MS = 3000;
const HARMONIZER_POLL_TIMEOUT_MS = 120000;
const toDisplayText = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean')
    return String(value);
  if (Array.isArray(value))
    return value.map(toDisplayText).filter(Boolean).join('\n');
  if (typeof value === 'object') {
    const item = value as Record<string, unknown>;
    const text = toDisplayText(
      item.quote ?? item.text ?? item.display ?? item.value ?? item.name,
    );
    return text || JSON.stringify(value);
  }
  return String(value);
};
const getReviewMetadata = (record: HarmonizerReviewRecord) => {
  const audit = record.review || {};
  const humanEdited = record.humanEdited ?? audit.humanEdited ?? false;
  const outcome =
    toDisplayText(record.outcome || record.status) || 'PENDING_REVIEW';
  return {
    status: humanEdited ? 'Reviewed' : outcome,
    outcome,
    humanEdited,
    reviewedAt: toDisplayText(record.reviewedAt || audit.reviewedAt),
    reviewedBy: toDisplayText(record.reviewedBy || audit.reviewedBy),
  };
};
const HarmonizerReviewMetadata: React.FC<{
  record: HarmonizerReviewRecord;
  compact?: boolean;
}> = ({ record, compact = false }) => {
  const metadata = getReviewMetadata(record);
  return (
    <div className={compact ? 'flex flex-wrap gap-2 text-[11px]' : 'space-y-2'}>
      <span className="inline-flex rounded-full bg-amber-100 px-2 py-1 font-semibold uppercase tracking-wide text-amber-800">
        {metadata.status}
      </span>
      {metadata.outcome !== metadata.status && (
        <span className="inline-flex rounded-full bg-gray-100 px-2 py-1 font-medium text-gray-700">
          Outcome: {metadata.outcome}
        </span>
      )}
      {!compact && metadata.humanEdited && (
        <p className="text-sm text-emerald-700">Human reviewed and edited</p>
      )}
      {metadata.reviewedAt && (
        <p className={compact ? 'text-gray-600' : 'text-sm text-gray-600'}>
          Reviewed at: {fmt(metadata.reviewedAt)}
        </p>
      )}
      {metadata.reviewedBy && (
        <p className={compact ? 'text-gray-600' : 'text-sm text-gray-600'}>
          Reviewed by: {metadata.reviewedBy}
        </p>
      )}
    </div>
  );
};
const HarmonizerDuplicateDetails: React.FC<{
  record: HarmonizerReviewRecord;
}> = ({ record }) => {
  const dedup = record.dedup as
    | {
        reason?: string;
        classification?: string;
        matchedOn?: Record<string, unknown>;
        duplicateOf?: { resourceType?: string; resourceId?: string };
      }
    | undefined;

  if (!dedup) return null;

  return (
    <div className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-red-900">
        Duplicate details
      </p>
      {dedup.classification && (
        <p className="mt-2 text-sm font-semibold text-red-800">
          Classification:{' '}
          {toDisplayText(dedup.classification).replace(/_/g, ' ')}
        </p>
      )}
      {dedup.reason && (
        <p className="mt-2 text-sm text-red-800">
          {toDisplayText(dedup.reason)}
        </p>
      )}
      {dedup.matchedOn && Object.keys(dedup.matchedOn).length > 0 && (
        <dl className="mt-3 space-y-1 border-t border-red-200 pt-2 text-xs text-red-900">
          <dt className="font-semibold">Matched fields</dt>
          {Object.entries(dedup.matchedOn).map(([field, value]) => (
            <div key={field} className="flex gap-2">
              <dt className="font-medium">{friendlyFieldLabel(field)}:</dt>
              <dd className="min-w-0 break-words">{toDisplayText(value)}</dd>
            </div>
          ))}
        </dl>
      )}
      {dedup.duplicateOf?.resourceType && dedup.duplicateOf.resourceId && (
        <p className="mt-3 border-t border-red-200 pt-2 text-xs text-red-900">
          Existing record:{' '}
          <span className="font-mono font-semibold">
            {dedup.duplicateOf.resourceType}/{dedup.duplicateOf.resourceId}
          </span>
        </p>
      )}
    </div>
  );
};

const HarmonizerSession: React.FC<HarmonizerWorkflowProps> = ({
  patientId,
  canUploadReview,
  buildMissionRequestConfig,
  onRecordsChanged,
}) => {
  const uploadPollRunIdRef = useRef(0);
  const mountedRef = useRef(true);
  const authorizedRef = useRef(canUploadReview);
  authorizedRef.current = canUploadReview;
  const pollingControllerRef = useRef(new AbortController());
  const missionEtagsRef = useRef(new Map<string, string | undefined>());
  const isActive = () => mountedRef.current && authorizedRef.current;
  const cancelPolling = () => {
    uploadPollRunIdRef.current += 1;
    pollingControllerRef.current.abort();
    pollingControllerRef.current = new AbortController();
    setIsNoteUploadPolling(false);
  };
  const recordsChangedRef = useRef(onRecordsChanged);
  recordsChangedRef.current = onRecordsChanged;
  const [selectedNoteFile, setSelectedNoteFile] = useState<File | null>(null);
  const [isUploadingNotes, setIsUploadingNotes] = useState(false);
  const [noteUploadMessage, setNoteUploadMessage] = useState<string | null>(
    null,
  );
  const [noteUploadError, setNoteUploadError] = useState<string | null>(null);
  const [noteUploadJobId, setNoteUploadJobId] = useState<string | null>(null);
  const [noteUploadJobStatus, setNoteUploadJobStatus] = useState<string | null>(
    null,
  );
  const [, setNoteUploadCurrentStep] = useState<string | null>(null);
  const [noteUploadPercent, setNoteUploadPercent] = useState<number | null>(
    null,
  );
  const [noteUploadStepResults, setNoteUploadStepResults] = useState<
    HarmonizerStepResult[]
  >([]);
  const [isNoteUploadPolling, setIsNoteUploadPolling] = useState(false);
  const [noteUploadRetryMaxAttempts] = useState(3);
  const [noteUploadSummary, setNoteUploadSummary] =
    useState<HarmonizerJobSummaryResponse | null>(null);
  const [isLoadingNoteUploadSummary, setIsLoadingNoteUploadSummary] =
    useState(false);
  const [harmonizerReviewRecords, setHarmonizerReviewRecords] = useState<
    HarmonizerReviewRecord[]
  >([]);
  const [harmonizerReviewEtag, setHarmonizerReviewEtag] = useState<string>();
  const [isLoadingHarmonizerReview, setIsLoadingHarmonizerReview] =
    useState(false);
  const [selectedHarmonizerRecord, setSelectedHarmonizerRecord] =
    useState<HarmonizerReviewRecord | null>(null);
  const [showHarmonizerDuplicateDetails, setShowHarmonizerDuplicateDetails] =
    useState(false);
  const [isAddingHarmonizerRecord, setIsAddingHarmonizerRecord] =
    useState(false);
  const [isEditingHarmonizerRecord, setIsEditingHarmonizerRecord] =
    useState(false);
  const [harmonizerRecordDraftObject, setHarmonizerRecordDraftObject] =
    useState<Record<string, any>>({});
  const [harmonizerRecordDraft, setHarmonizerRecordDraft] = useState('');
  const [isSavingHarmonizerRecord, setIsSavingHarmonizerRecord] =
    useState(false);
  const [harmonizerIgnoreReason, setHarmonizerIgnoreReason] = useState('');
  const [harmonizerReviewActionError, setHarmonizerReviewActionError] =
    useState<string | null>(null);
  const [showRevisionFeedback, setShowRevisionFeedback] = useState(false);
  const [revisionFeedback, setRevisionFeedback] = useState('');
  const [pendingHarmonizerMissions, setPendingHarmonizerMissions] = useState<
    HarmonizerPendingMission[]
  >([]);
  const [
    isLoadingPendingHarmonizerMissions,
    setIsLoadingPendingHarmonizerMissions,
  ] = useState(false);
  const [showPendingHarmonizerMissions, setShowPendingHarmonizerMissions] =
    useState(false);
  const [harmonizerPanelTab, setHarmonizerPanelTab] = useState<
    'upload' | 'review'
  >('upload');
  const [expandedMissionIds, setExpandedMissionIds] = useState<Set<string>>(
    new Set(),
  );
  const [expandedMissionRecords, setExpandedMissionRecords] = useState<
    Map<string, HarmonizerReviewRecord[]>
  >(new Map());
  const [loadingMissionIds, setLoadingMissionIds] = useState<Set<string>>(
    new Set(),
  );
  const sleep = (ms: number, signal: AbortSignal) =>
    new Promise<void>((resolve) => {
      const finish = () => {
        clearTimeout(timer);
        signal.removeEventListener('abort', finish);
        resolve();
      };
      const timer = setTimeout(finish, ms);
      signal.addEventListener('abort', finish, { once: true });
      if (signal.aborted) finish();
    });
  const fileToBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        const comma = result.indexOf(',');
        if (comma === -1) {
          reject(new Error('Unable to read selected file.'));
          return;
        }
        resolve(result.slice(comma + 1));
      };
      reader.onerror = () => reject(new Error('Unable to read selected file.'));
      reader.readAsDataURL(file);
    });
  const getHarmonizerDocumentType = (
    file: File,
  ): 'text' | 'pdf' | 'cda' | 'hl7v2' | 'image' => {
    const fileName = file.name.toLowerCase();
    const mime = (file.type || '').toLowerCase();

    if (mime === 'application/pdf' || fileName.endsWith('.pdf')) return 'pdf';
    if (
      mime === 'text/xml' ||
      mime === 'application/xml' ||
      fileName.endsWith('.cda')
    )
      return 'cda';
    if (
      mime.includes('hl7') ||
      fileName.endsWith('.hl7') ||
      fileName.endsWith('.hl7v2') ||
      fileName.endsWith('.v2')
    )
      return 'hl7v2';
    if (mime.startsWith('image/')) return 'image';
    return 'text';
  };
  const getHarmonizerPollUrl = (jobId: string, pollUrl?: string): string => {
    // If a poll URL was provided in the response, use it (may be in old or new format)
    if (pollUrl) {
      if (/^https?:\/\//i.test(pollUrl)) {
        // For absolute URLs, check if already in new format
        if (pollUrl.includes('/$status?job=')) {
          return pollUrl; // Already in new format
        }
        // Otherwise normalize old format to new format
        try {
          const url = new URL(pollUrl);
          if (url.pathname.includes('/api/personas/')) {
            return `${url.origin}${HARMONIZER_STATUS_URL_BASE.replace(AGENT_API_BASE_URL, '')}?job=${encodeURIComponent(jobId)}`;
          }
          return pollUrl;
        } catch {
          return `${HARMONIZER_STATUS_URL_BASE}?job=${encodeURIComponent(jobId)}`;
        }
      }

      if (pollUrl.startsWith('/')) {
        // For relative paths, check format and build full URL
        if (pollUrl.includes('/$status?job=')) {
          return `${AGENT_API_BASE_URL}${pollUrl}`;
        }
      }
    }
    // Default to new status endpoint format
    return `${HARMONIZER_STATUS_URL_BASE}?job=${encodeURIComponent(jobId)}`;
  };
  const normalizeHarmonizerStatus = (status?: string): string =>
    String(status || '').toUpperCase();
  const HARMONIZER_STATUS_STEPS = [
    'QUEUE',
    'RUNNING',
    'REVIEW',
    'COMPLETED',
  ] as const;
  const mapHarmonizerStatusToStep = (
    status?: string,
  ): (typeof HARMONIZER_STATUS_STEPS)[number] | 'FAILED' => {
    const normalized = normalizeHarmonizerStatus(status);

    if (
      normalized === 'FAILED' ||
      normalized === 'ERROR' ||
      normalized === 'CANCELLED'
    ) {
      return 'FAILED';
    }

    if (
      normalized === 'SUBMITTED' ||
      normalized === 'ACCEPTED' ||
      normalized === 'QUEUED' ||
      normalized === 'PENDING' ||
      normalized === 'QUEUE'
    ) {
      return 'QUEUE';
    }

    if (
      normalized === 'AWAITING_REVIEW' ||
      normalized === 'AWAITING_INTERVENTION'
    ) {
      return 'REVIEW';
    }

    if (normalized === 'RUNNING' || normalized === 'IN_PROGRESS') {
      return 'RUNNING';
    }

    if (normalized === 'COMPLETED' || normalized === 'SUCCESS') {
      return 'COMPLETED';
    }

    return 'QUEUE';
  };
  const toDisplayJson = (value: unknown): string => {
    if (typeof value === 'string') return value;
    if (value == null) return '—';
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  };
  const fetchHarmonizerJobSummary = async (
    jobId: string,
    headers: Record<string, string>,
    runId: number,
  ) => {
    if (!isActive() || runId !== uploadPollRunIdRef.current) return;

    // Use status endpoint to fetch the complete job result
    const statusUrl = `${HARMONIZER_STATUS_URL_BASE}?job=${encodeURIComponent(jobId)}`;
    setIsLoadingNoteUploadSummary(true);

    try {
      const response = await fetch(statusUrl, {
        headers,
        signal: pollingControllerRef.current.signal,
      });
      if (runId !== uploadPollRunIdRef.current) return;

      let payload: HarmonizerJobStatusResponse = {};
      try {
        payload = (await response.json()) as HarmonizerJobStatusResponse;
      } catch {
        payload = {};
      }

      if (!response.ok) {
        throw new Error(
          extractOperationOutcomeText(payload) ||
            `Unable to fetch import summary (${response.status}).`,
        );
      }

      if (!isActive() || runId !== uploadPollRunIdRef.current) return;
      // Map the status response to the summary format
      const summary: HarmonizerJobSummaryResponse = {
        personaId: payload.personaId,
        status: payload.status,
        stepResults: payload.stepResults,
        summary: (payload as any).outputs,
        riskFlags: (payload as any).riskFlags,
      };
      setNoteUploadSummary(summary);
    } catch (err: any) {
      if (runId === uploadPollRunIdRef.current) {
        setNoteUploadError(
          err?.message ||
            'Import finished, but summary could not be retrieved right now.',
        );
      }
    } finally {
      if (runId === uploadPollRunIdRef.current) {
        setIsLoadingNoteUploadSummary(false);
      }
    }
  };
  const loadHarmonizerReview = async (jobId: string) => {
    if (!isActive()) return;
    const runId = uploadPollRunIdRef.current;
    setIsLoadingHarmonizerReview(true);
    setHarmonizerReviewActionError(null);
    try {
      const result = await harmonizerReviewService.getReview(jobId);
      if (!isActive() || runId !== uploadPollRunIdRef.current) return;
      missionEtagsRef.current.set(jobId, result.etag);
      setHarmonizerReviewEtag(result.etag);
      const payload = result.data as any;
      const records = payload.records || payload.items || payload.review;
      setHarmonizerReviewRecords(Array.isArray(records) ? records : []);
    } catch (error: any) {
      if (!isActive() || runId !== uploadPollRunIdRef.current) return;
      setHarmonizerReviewActionError(
        error?.message || 'Unable to load generated resources for review.',
      );
    } finally {
      if (isActive() && runId === uploadPollRunIdRef.current)
        setIsLoadingHarmonizerReview(false);
    }
  };
  const loadPendingHarmonizerMissions = async () => {
    if (!isActive()) return;
    cancelPolling();
    const runId = uploadPollRunIdRef.current;
    setHarmonizerPanelTab('review');
    setShowPendingHarmonizerMissions(true);
    setIsLoadingPendingHarmonizerMissions(true);
    setHarmonizerReviewActionError(null);
    // Clear full review panel state
    setNoteUploadJobId(null);
    setNoteUploadJobStatus(null);
    setHarmonizerReviewRecords([]);
    setSelectedHarmonizerRecord(null);
    try {
      const missions = await harmonizerReviewService.getPendingMissions(
        patientId!,
      );
      if (!isActive() || runId !== uploadPollRunIdRef.current) return;
      setPendingHarmonizerMissions(missions);
    } catch (error: any) {
      if (!isActive() || runId !== uploadPollRunIdRef.current) return;
      setHarmonizerReviewActionError(
        error?.message || 'Unable to load pending document reviews.',
      );
    } finally {
      if (isActive() && runId === uploadPollRunIdRef.current)
        setIsLoadingPendingHarmonizerMissions(false);
    }
  };
  const isHarmonizerDuplicate = (record: HarmonizerReviewRecord) => {
    const dedup = record.dedup || {};
    return Boolean(
      dedup.isDuplicate ||
      dedup.duplicate ||
      dedup.outcome === 'DUPLICATE' ||
      record.outcome === 'SKIPPED_DUPLICATE' ||
      record.status === 'SKIPPED_DUPLICATE',
    );
  };
  const getHarmonizerDisposition = (record: HarmonizerReviewRecord) => {
    const value = String(record.outcome || record.status || '').toUpperCase();
    if (value.includes('IGNOR')) return 'IGNORE';
    if (value.includes('EXCLUD')) return 'EXCLUDE';
    return null;
  };
  const toggleMissionExpanded = async (missionId: string) => {
    if (!isActive()) return;
    const nextIds = new Set(expandedMissionIds);
    if (nextIds.has(missionId)) {
      nextIds.delete(missionId);
    } else {
      nextIds.add(missionId);
      if (!expandedMissionRecords.has(missionId)) {
        setLoadingMissionIds((previous) => new Set([...previous, missionId]));
        void loadHarmonizerReviewForMission(missionId);
      }
    }
    setExpandedMissionIds(nextIds);
  };
  const loadHarmonizerReviewForMission = async (missionId: string) => {
    if (!isActive()) return;
    const runId = uploadPollRunIdRef.current;
    try {
      const result = await harmonizerReviewService.getReview(missionId);
      if (!isActive() || runId !== uploadPollRunIdRef.current) return;
      missionEtagsRef.current.set(missionId, result.etag);
      const records =
        result.data.records || result.data.items || result.data.review || [];
      setExpandedMissionRecords((prev) =>
        new Map(prev).set(missionId, records),
      );
    } catch (error) {
      console.error('Failed to load review records:', error);
    } finally {
      setLoadingMissionIds((prev) => {
        const newLoading = new Set(prev);
        newLoading.delete(missionId);
        return newLoading;
      });
    }
  };
  const handleExpandedMissionApprove = async (missionId: string) => {
    if (!isActive()) return;
    const runId = uploadPollRunIdRef.current;
    try {
      setIsNoteUploadPolling(true);
      setHarmonizerReviewActionError(null);

      // Load review data to get etag
      const result = await harmonizerReviewService.getReview(missionId);
      const etag = result.etag;
      if (!isActive() || runId !== uploadPollRunIdRef.current) return;

      // Call approve with the loaded etag directly (not relying on state)
      await harmonizerReviewService.approve(
        missionId,
        'Generated FHIR resources reviewed and approved.',
        etag,
      );
      if (!isActive() || runId !== uploadPollRunIdRef.current) return;

      setIsNoteUploadPolling(false);
      // Clear and reset
      setExpandedMissionIds(new Set());
      setExpandedMissionRecords(new Map());
      setNoteUploadJobId(null);
      setHarmonizerReviewRecords([]);
      setHarmonizerReviewEtag(undefined);
      setHarmonizerPanelTab('upload');
      setNoteUploadMessage('Review approved. Resuming Harmonizer…');

      // Reload missions
      await loadPendingHarmonizerMissions();
    } catch (error: any) {
      setIsNoteUploadPolling(false);
      console.error('Failed to approve:', error);
      setHarmonizerReviewActionError(
        error?.message || 'Failed to approve review',
      );
    }
  };
  const handleExpandedMissionReject = async (
    missionId: string,
    mode: 'REVISE' | 'DISCARD',
  ) => {
    if (!isActive()) return;
    const runId = uploadPollRunIdRef.current;
    try {
      setIsNoteUploadPolling(true);
      setHarmonizerReviewActionError(null);

      // Load review data to get etag
      const result = await harmonizerReviewService.getReview(missionId);
      const etag = result.etag;
      if (!isActive() || runId !== uploadPollRunIdRef.current) return;

      // Call reject with the loaded etag directly (not relying on state)
      await harmonizerReviewService.reject(missionId, mode, '', etag);
      if (!isActive() || runId !== uploadPollRunIdRef.current) return;

      setIsNoteUploadPolling(false);
      // Clear and reset
      setExpandedMissionIds(new Set());
      setExpandedMissionRecords(new Map());
      setNoteUploadJobId(null);
      setHarmonizerReviewRecords([]);
      setHarmonizerReviewEtag(undefined);
      setHarmonizerPanelTab('upload');
      setNoteUploadMessage('Review rejected. Resuming Harmonizer…');

      // Reload missions
      await loadPendingHarmonizerMissions();
    } catch (error: any) {
      setIsNoteUploadPolling(false);
      console.error('Failed to reject:', error);
      setHarmonizerReviewActionError(
        error?.message || 'Failed to reject review',
      );
    }
  };
  const openHarmonizerRecord = (record: HarmonizerReviewRecord) => {
    if (!isActive()) return;
    setSelectedHarmonizerRecord(record);
    setShowHarmonizerDuplicateDetails(false);
    setHarmonizerIgnoreReason('');
    setIsAddingHarmonizerRecord(false);
    setIsEditingHarmonizerRecord(false);
    const resource = (record.resource || record) as Record<string, any>;
    setHarmonizerRecordDraftObject(JSON.parse(JSON.stringify(resource)));
    setHarmonizerRecordDraft(JSON.stringify(resource, null, 2));
  };
  const openNewHarmonizerRecord = () => {
    if (!isActive()) return;
    const resource = { resourceType: 'Observation', status: 'final' };
    setSelectedHarmonizerRecord({
      recordId: '',
      resourceType: 'Observation',
      resource,
    });
    setHarmonizerIgnoreReason('');
    setIsAddingHarmonizerRecord(true);
    setIsEditingHarmonizerRecord(true);
    setHarmonizerRecordDraftObject(resource);
    setHarmonizerRecordDraft(JSON.stringify(resource, null, 2));
  };
  const saveHarmonizerRecord = async () => {
    if (!isActive() || !noteUploadJobId || !selectedHarmonizerRecord) return;
    setIsSavingHarmonizerRecord(true);
    setHarmonizerReviewActionError(null);
    try {
      const resource = JSON.parse(harmonizerRecordDraft) as Record<
        string,
        unknown
      >;
      if (isAddingHarmonizerRecord) {
        await harmonizerReviewService.addRecord(
          noteUploadJobId,
          resource,
          missionEtagsRef.current.get(noteUploadJobId),
        );
      } else {
        await harmonizerReviewService.updateRecord(
          noteUploadJobId,
          selectedHarmonizerRecord.recordId,
          resource,
          missionEtagsRef.current.get(noteUploadJobId),
        );
      }
      if (!isActive()) return;
      setSelectedHarmonizerRecord(null);
      setIsAddingHarmonizerRecord(false);
      setIsEditingHarmonizerRecord(false);

      // Reload expanded mission records if in expanded card view
      if (expandedMissionIds.has(noteUploadJobId)) {
        await loadHarmonizerReviewForMission(noteUploadJobId);
      } else {
        // Otherwise load full review panel data
        await loadHarmonizerReview(noteUploadJobId);
      }
    } catch (error: any) {
      setHarmonizerReviewActionError(
        error instanceof SyntaxError
          ? 'The resource draft is not valid JSON.'
          : error?.message || 'Unable to save this generated resource.',
      );
    } finally {
      setIsSavingHarmonizerRecord(false);
    }
  };
  const resolveSelectedDuplicate = async (
    action: 'CREATE_NEW' | 'SKIP' | 'UPDATE_EXISTING',
  ) => {
    if (!isActive() || !noteUploadJobId || !selectedHarmonizerRecord?.recordId)
      return;
    const runId = uploadPollRunIdRef.current;
    setHarmonizerReviewActionError(null);
    const jobId = noteUploadJobId;
    try {
      // Always fetch fresh etag before mutating
      const fresh = await harmonizerReviewService.getReview(jobId);
      if (!isActive() || runId !== uploadPollRunIdRef.current) return;
      await harmonizerReviewService.resolveDuplicate(
        jobId,
        selectedHarmonizerRecord.recordId,
        action,
        fresh.etag,
      );
      setSelectedHarmonizerRecord(null);
      if (expandedMissionIds.has(jobId)) {
        await loadHarmonizerReviewForMission(jobId);
      } else {
        await loadHarmonizerReview(jobId);
      }
    } catch (error: any) {
      setHarmonizerReviewActionError(
        error?.message || 'Unable to update duplicate decision.',
      );
    }
  };
  const setSelectedRecordDisposition = async (
    disposition: 'EXCLUDE' | 'IGNORE' | 'INCLUDE',
  ) => {
    if (!isActive() || !noteUploadJobId || !selectedHarmonizerRecord?.recordId)
      return;
    const runId = uploadPollRunIdRef.current;
    if (disposition === 'IGNORE' && !harmonizerIgnoreReason.trim()) {
      setHarmonizerReviewActionError(
        'Please provide a reason before marking this record as ignored.',
      );
      return;
    }
    setHarmonizerReviewActionError(null);
    const jobId = noteUploadJobId;
    try {
      // Always fetch fresh etag before mutating
      const fresh = await harmonizerReviewService.getReview(jobId);
      if (!isActive() || runId !== uploadPollRunIdRef.current) return;
      await harmonizerReviewService.setRecordDisposition(
        jobId,
        selectedHarmonizerRecord.recordId,
        disposition,
        disposition === 'IGNORE' ? harmonizerIgnoreReason : undefined,
        fresh.etag,
      );
      setSelectedHarmonizerRecord(null);
      setHarmonizerIgnoreReason('');
      if (expandedMissionIds.has(jobId)) {
        await loadHarmonizerReviewForMission(jobId);
      } else {
        await loadHarmonizerReview(jobId);
      }
    } catch (error: any) {
      setHarmonizerReviewActionError(
        error?.message || 'Unable to update the record disposition.',
      );
    }
  };
  const approveHarmonizerReview = async () => {
    if (!isActive() || !noteUploadJobId) return;
    setIsNoteUploadPolling(true);
    setHarmonizerReviewActionError(null);
    try {
      await harmonizerReviewService.approve(
        noteUploadJobId,
        'Generated FHIR resources reviewed and approved.',
        harmonizerReviewEtag,
      );
      setHarmonizerReviewRecords([]);
      setHarmonizerPanelTab('upload');
      setShowPendingHarmonizerMissions(false);
      setNoteUploadJobStatus('RUNNING');
      setNoteUploadMessage('Review approved. Resuming Harmonizer…');
      await pollHarmonizerJobStatus(
        noteUploadJobId,
        await buildMissionRequestConfig().then((result) => result.headers),
        uploadPollRunIdRef.current,
      );
    } catch (error: any) {
      setIsNoteUploadPolling(false);
      setHarmonizerReviewActionError(
        error?.message || 'Unable to approve generated resources.',
      );
    }
  };
  const submitHarmonizerRejection = async (
    mode: 'REVISE' | 'DISCARD',
    instructions: string,
  ) => {
    if (!isActive() || !noteUploadJobId) return;
    setHarmonizerReviewActionError(null);
    try {
      await harmonizerReviewService.reject(
        noteUploadJobId,
        mode,
        instructions || '',
        harmonizerReviewEtag,
      );
      setHarmonizerReviewRecords([]);
      setHarmonizerPanelTab('upload');
      setShowPendingHarmonizerMissions(false);
      setNoteUploadJobStatus(mode === 'REVISE' ? 'RUNNING' : 'COMPLETED');
      setNoteUploadMessage(
        mode === 'REVISE'
          ? 'Changes requested. Harmonizer is regenerating…'
          : 'Completed: user rejected the document import. No records were written.',
      );
    } catch (error: any) {
      setHarmonizerReviewActionError(
        error?.message || 'Unable to submit the review decision.',
      );
    }
  };
  const rejectHarmonizerReview = async (mode: 'REVISE' | 'DISCARD') => {
    if (!isActive()) return;
    if (mode === 'REVISE') {
      setRevisionFeedback('');
      setShowRevisionFeedback(true);
      return;
    }
    await submitHarmonizerRejection(mode, 'Discard this document import.');
  };
  const pollHarmonizerJobStatus = async (
    jobId: string,
    headers: Record<string, string>,
    runId: number,
    pollUrl?: string,
  ) => {
    if (!isActive() || runId !== uploadPollRunIdRef.current) return;
    const signal = pollingControllerRef.current.signal;
    const statusUrl = getHarmonizerPollUrl(jobId, pollUrl);
    let lastError: Error | null = null;

    // Retry loop: attempt polling up to (1 + retryMaxAttempts) times
    for (
      let attemptNum = 0;
      attemptNum <= noteUploadRetryMaxAttempts;
      attemptNum++
    ) {
      if (runId !== uploadPollRunIdRef.current) return;

      setIsNoteUploadPolling(true);
      if (attemptNum > 0) {
        setNoteUploadMessage(
          `Retrying job status (attempt ${attemptNum}/${noteUploadRetryMaxAttempts})...`,
        );
        // Wait before retrying
        await sleep(2000, signal);
      }

      const started = Date.now();

      try {
        while (Date.now() - started < HARMONIZER_POLL_TIMEOUT_MS) {
          if (
            !isActive() ||
            signal.aborted ||
            runId !== uploadPollRunIdRef.current
          )
            return;

          const response = await fetch(statusUrl, { headers, signal });

          let payload: HarmonizerJobStatusResponse = {};
          try {
            payload = (await response.json()) as HarmonizerJobStatusResponse;
          } catch {
            payload = {};
          }

          if (
            !isActive() ||
            signal.aborted ||
            runId !== uploadPollRunIdRef.current
          )
            return;
          if (!response.ok) {
            const attemptedUrl = response.url || statusUrl;
            const serverMessage =
              extractOperationOutcomeText(payload) ||
              payload.error ||
              payload.message ||
              `Harmonizer status request failed (${response.status}) at ${attemptedUrl}.`;
            throw new Error(serverMessage);
          }

          const status = normalizeHarmonizerStatus(payload.status) || 'RUNNING';
          const mappedStatus = mapHarmonizerStatusToStep(status);
          const completedStepResults = (payload.stepResults || []).filter(
            (step) => normalizeHarmonizerStatus(step.status) === 'COMPLETED',
          );

          if (completedStepResults.length) {
            setNoteUploadStepResults(completedStepResults);
          }

          if (mappedStatus !== 'FAILED' && mappedStatus !== 'COMPLETED') {
            setNoteUploadJobStatus('RUNNING');
          }
          setNoteUploadCurrentStep(payload.currentStep || null);
          setNoteUploadPercent(
            typeof payload.progress?.percentComplete === 'number'
              ? payload.progress.percentComplete
              : null,
          );

          if (normalizeHarmonizerStatus(payload.status) === 'AWAITING_REVIEW') {
            setNoteUploadJobStatus('AWAITING_REVIEW');
            setIsNoteUploadPolling(false);
            setHarmonizerPanelTab('review');
            setShowPendingHarmonizerMissions(false);
            setNoteUploadMessage(
              'Review required: generated resources are ready. Review them before approval.',
            );
            await loadHarmonizerReview(jobId);
            return;
          }

          if (mappedStatus === 'COMPLETED') {
            setNoteUploadJobStatus('COMPLETED');
            setIsNoteUploadPolling(false);
            setNoteUploadError(null); // Clear any previous error
            setNoteUploadMessage(`Harmonizer completed (${jobId}).`);
            void fetchHarmonizerJobSummary(jobId, headers, runId);
            return;
          }

          if (mappedStatus === 'FAILED') {
            setNoteUploadJobStatus('FAILED');
            setIsNoteUploadPolling(false);
            const failure =
              payload.error ||
              payload.message ||
              'Harmonizer processing failed.';
            throw new Error(failure);
          }

          await sleep(HARMONIZER_POLL_INTERVAL_MS, signal);
        }

        // If we exit the while loop without return, it means timeout
        throw new Error('Harmonizer job timed out. Retrying...');
      } catch (err: any) {
        if (
          !isActive() ||
          signal.aborted ||
          runId !== uploadPollRunIdRef.current
        )
          return;
        lastError = err;
        const isTimeout = err?.message?.includes('timed out');
        const hasMoreRetries = attemptNum < noteUploadRetryMaxAttempts;

        if (isTimeout && hasMoreRetries) {
          // Continue to next retry
          continue;
        } else {
          // No more retries or non-timeout error
          setIsNoteUploadPolling(false);
          throw lastError;
        }
      }
    }

    // All retries exhausted
    setIsNoteUploadPolling(false);
    throw (
      lastError ||
      new Error('Harmonizer job timed out. Please check again shortly.')
    );
  };
  const handleCheckNoteUploadStatus = async () => {
    if (!isActive() || !noteUploadJobId) return;

    setNoteUploadError(null);
    setNoteUploadMessage('Checking job status...');

    cancelPolling();
    const currentUploadRunId = uploadPollRunIdRef.current;

    try {
      const { headers } = await buildMissionRequestConfig();
      await pollHarmonizerJobStatus(
        noteUploadJobId,
        headers,
        currentUploadRunId,
      );
    } catch (err: any) {
      setNoteUploadError(
        err?.message || 'Unable to check job status. Please try again later.',
      );
    }
  };
  const handleUploadScannedNotes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isActive()) return;
    setNoteUploadError(null);
    setNoteUploadMessage(null);
    setNoteUploadJobId(null);
    setNoteUploadJobStatus(null);
    setNoteUploadCurrentStep(null);
    setNoteUploadPercent(null);
    setNoteUploadStepResults([]);
    setIsNoteUploadPolling(false);
    setNoteUploadSummary(null);
    setIsLoadingNoteUploadSummary(false);
    setIsUploadingNotes(true);

    cancelPolling();
    const currentUploadRunId = uploadPollRunIdRef.current;

    if (!patientId) {
      setNoteUploadError('Patient context is missing from URL.');
      setIsUploadingNotes(false);
      return;
    }

    if (!selectedNoteFile) {
      setNoteUploadError('Please select a scanned clinical notes file first.');
      setIsUploadingNotes(false);
      return;
    }

    try {
      const { headers, channel } = await buildMissionRequestConfig();
      const base64 = await fileToBase64(selectedNoteFile);
      const documentType = getHarmonizerDocumentType(selectedNoteFile);
      if (!isActive() || currentUploadRunId !== uploadPollRunIdRef.current)
        return;

      const response = await fetch(HARMONIZER_IMPORT_URL, {
        method: 'POST',
        headers,
        signal: pollingControllerRef.current.signal,
        body: JSON.stringify({
          inputs: {
            patientId,
            documentContent: base64,
            documentType,
            metadata: {
              source:
                channel === 'patient-portal' ? 'PORTAL_UPLOAD' : 'EHR_EPIC',
              date: new Date().toISOString().slice(0, 10),
              priority: 'NORMAL',
            },
          },
          execution: {
            mode: 'async',
            timeout: '600s',
            maxTokens: 100000,
          },
        }),
      });

      let payload: HarmonizerJobStatusResponse = {};
      try {
        payload = (await response.json()) as HarmonizerJobStatusResponse;
      } catch {
        payload = {};
      }

      if (!isActive() || currentUploadRunId !== uploadPollRunIdRef.current)
        return;
      if (!response.ok) {
        const serverMessage =
          extractOperationOutcomeText(payload) ||
          payload?.message ||
          payload?.error ||
          `Harmonizer import failed (${response.status}).`;
        throw new Error(serverMessage);
      }

      const executionId = payload.jobId?.split(':')[0] || null; // New endpoint returns 'jobId', strip run suffix if present
      const status = normalizeHarmonizerStatus(payload.status) || 'QUEUED';

      setNoteUploadMessage(
        executionId
          ? `Submitted to Harmonizer (${executionId}, ${status}).`
          : `Submitted to Harmonizer (${status}).`,
      );

      if (executionId) {
        setNoteUploadJobId(executionId);
        setNoteUploadJobStatus('QUEUE');
        setNoteUploadCurrentStep(payload.currentStep || null);
        setNoteUploadStepResults(
          (payload.stepResults || []).filter(
            (step) => normalizeHarmonizerStatus(step.status) === 'COMPLETED',
          ),
        );
        setNoteUploadPercent(
          typeof payload.progress?.percentComplete === 'number'
            ? payload.progress.percentComplete
            : null,
        );

        if (status !== 'COMPLETED' && status !== 'FAILED') {
          void pollHarmonizerJobStatus(
            executionId,
            headers,
            currentUploadRunId,
            payload.pollUrl,
          ).catch((err: any) => {
            if (currentUploadRunId === uploadPollRunIdRef.current) {
              setIsNoteUploadPolling(false);
              setNoteUploadError(
                err?.message ||
                  'Unable to poll Harmonizer job status. Please refresh later.',
              );
            }
          });
        } else if (status === 'COMPLETED') {
          void fetchHarmonizerJobSummary(
            executionId,
            headers,
            currentUploadRunId,
          );
        }
      }

      setSelectedNoteFile(null);
    } catch (err: any) {
      setNoteUploadError(err?.message || 'Failed to upload scanned notes.');
    } finally {
      setIsUploadingNotes(false);
    }
  };
  useEffect(() => {
    if (harmonizerPanelTab === 'review') {
      // When returning to review tab, collapse all expanded cards
      setExpandedMissionIds(new Set());
      setExpandedMissionRecords(new Map());
    }
  }, [harmonizerPanelTab]);
  useEffect(() => {
    if (noteUploadSummary && noteUploadSummary.status !== 'FAILED') {
      const timer = setTimeout(() => {
        setNoteUploadSummary(null);
        // Don't clear selectedNoteFile or close panel - let user do that manually
      }, 5000);

      return () => clearTimeout(timer);
    }
  }, [noteUploadSummary]);
  useEffect(() => {
    mountedRef.current = true;
    if (pollingControllerRef.current.signal.aborted) {
      pollingControllerRef.current = new AbortController();
    }
    return () => {
      mountedRef.current = false;
      uploadPollRunIdRef.current += 1;
      pollingControllerRef.current.abort();
    };
  }, []);
  useEffect(() => {
    if (!noteUploadSummary || noteUploadSummary.status === 'FAILED') return;
    const timer = setTimeout(() => {
      if (isActive()) recordsChangedRef.current();
    }, 1500);
    return () => clearTimeout(timer);
  }, [noteUploadSummary]);
  if (!canUploadReview) return null;
  return (
    <>
      {showRevisionFeedback && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget)
              setShowRevisionFeedback(false);
          }}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="revision-feedback-title"
            className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-5 shadow-2xl"
            onSubmit={(event) => {
              event.preventDefault();
              const instructions = revisionFeedback.trim();
              if (!instructions) return;
              setShowRevisionFeedback(false);
              void submitHarmonizerRejection('REVISE', instructions);
            }}
          >
            <h2
              id="revision-feedback-title"
              className="text-base font-semibold text-slate-900"
            >
              Request changes
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Describe what should be changed in the generated resources.
            </p>
            <textarea
              autoFocus
              required
              rows={5}
              value={revisionFeedback}
              onChange={(event) => setRevisionFeedback(event.target.value)}
              className="mt-4 w-full rounded-lg border border-slate-300 p-3 text-sm outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-100"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRevisionFeedback(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!revisionFeedback.trim() || isNoteUploadPolling}
                className="rounded-lg bg-cyan-700 px-4 py-2 text-sm font-semibold text-white hover:bg-cyan-800 disabled:opacity-50"
              >
                Submit changes
              </button>
            </div>
          </form>
        </div>
      )}
      <div
        role="tablist"
        aria-label="Report upload sections"
        className="mt-3 flex border-b border-emerald-200"
      >
        <button
          type="button"
          role="tab"
          aria-selected={harmonizerPanelTab === 'upload'}
          onClick={() => {
            cancelPolling();
            setHarmonizerPanelTab('upload');
            setShowPendingHarmonizerMissions(false);
          }}
          className={`-mb-px flex-1 border-b-2 px-3 py-2 text-xs font-semibold transition-colors ${
            harmonizerPanelTab === 'upload'
              ? 'border-emerald-600 text-emerald-800'
              : 'border-transparent text-gray-500 hover:text-emerald-700'
          }`}
        >
          New upload
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={harmonizerPanelTab === 'review'}
          onClick={() => void loadPendingHarmonizerMissions()}
          className={`-mb-px flex-1 border-b-2 px-3 py-2 text-xs font-semibold transition-colors ${
            harmonizerPanelTab === 'review'
              ? 'border-amber-500 text-amber-800'
              : 'border-transparent text-gray-500 hover:text-amber-700'
          }`}
        >
          Pending reviews
        </button>
      </div>
      <div className="p-4 space-y-4">
        {harmonizerReviewActionError && showPendingHarmonizerMissions && (
          <p role="alert" className="text-xs text-red-700">
            {harmonizerReviewActionError}
          </p>
        )}
        {harmonizerPanelTab === 'review' && showPendingHarmonizerMissions && (
          <div className="space-y-2 rounded-lg border border-emerald-200 bg-white p-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-emerald-900">
                Pending document reviews
              </h3>
              <button
                type="button"
                onClick={() => setShowPendingHarmonizerMissions(false)}
                className="text-xs text-gray-500 hover:text-gray-800"
              >
                Close
              </button>
            </div>
            {isLoadingPendingHarmonizerMissions ? (
              <p className="text-xs text-gray-600">Loading pending reviews…</p>
            ) : pendingHarmonizerMissions.length === 0 ? (
              <p className="text-xs text-gray-600">
                No document imports are waiting for your review.
              </p>
            ) : (
              <div className="space-y-2">
                {pendingHarmonizerMissions.map((mission) => (
                  <div
                    key={mission.missionId}
                    className="rounded-md border border-emerald-100 bg-emerald-50"
                  >
                    {/* Card Header - Always visible */}
                    <button
                      type="button"
                      onClick={() => toggleMissionExpanded(mission.missionId)}
                      className="w-full px-3 py-2 text-left hover:bg-emerald-100 transition-colors flex items-center justify-between gap-2"
                    >
                      <div className="flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-gray-800">
                            Document import
                          </span>
                        </div>
                        <div className="text-xs text-gray-600 font-mono mt-1">
                          {mission.missionId}
                        </div>
                        {mission.submittedAt || mission.createdAt ? (
                          <div className="text-xs text-gray-500 mt-1">
                            Submitted{' '}
                            {fmt(mission.submittedAt || mission.createdAt)}
                          </div>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-semibold text-amber-700 bg-amber-50 px-2 py-1 rounded">
                          Awaiting review
                        </span>
                        {/* Expand/Collapse Icon */}
                        {expandedMissionIds.has(mission.missionId) ? (
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                            strokeWidth={2}
                            stroke="currentColor"
                            className="w-4 h-4 text-gray-600 shrink-0"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M19 9l-7 7-7-7"
                            />
                          </svg>
                        ) : (
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                            strokeWidth={2}
                            stroke="currentColor"
                            className="w-4 h-4 text-gray-600 shrink-0"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M9 5l7 7-7 7"
                            />
                          </svg>
                        )}
                      </div>
                    </button>

                    {/* Card Details - Only shown when expanded */}
                    {expandedMissionIds.has(mission.missionId) && (
                      <>
                        {/* Info Panel - Show when records are loaded */}
                        {(expandedMissionRecords.get(mission.missionId)
                          ?.length ?? 0) > 0 && (
                          <div className="border-t border-emerald-100 px-3 py-2">
                            <div className="rounded-md border border-amber-300 bg-amber-100 px-3 py-2">
                              <p className="text-xs font-bold uppercase tracking-wide text-amber-900">
                                Review required
                              </p>
                              <p className="mt-1 text-sm font-semibold text-amber-900">
                                Generated resources are ready for review.
                              </p>
                              <p className="mt-1 text-xs text-amber-800">
                                Nothing has been written to the patient record
                                yet. Review or edit each resource, then approve
                                to resume the import.
                              </p>
                              <button
                                type="button"
                                onClick={() => {
                                  setNoteUploadJobId(mission.missionId);
                                  openNewHarmonizerRecord();
                                }}
                                className="mt-2 rounded-md border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                              >
                                Add missing resource
                              </button>
                            </div>
                          </div>
                        )}

                        <div className="border-t border-emerald-100 px-3 py-2 space-y-2">
                          {loadingMissionIds.has(mission.missionId) ? (
                            <p className="text-xs text-gray-600">
                              Loading records…
                            </p>
                          ) : expandedMissionRecords.get(mission.missionId)
                              ?.length ? (
                            <div className="space-y-2">
                              {expandedMissionRecords
                                .get(mission.missionId)!
                                .map((record) => {
                                  const resource = (record.resource ||
                                    record) as any;
                                  const display =
                                    resource.resourceType === 'Encounter'
                                      ? [
                                          resource.actualPeriod?.start ||
                                          resource.period?.start
                                            ? fmt(
                                                resource.actualPeriod?.start ||
                                                  resource.period?.start,
                                              )
                                            : null,
                                          resource.class?.display ||
                                            resource.class?.coding?.[0]
                                              ?.display ||
                                            resource.class?.coding?.[0]?.code,
                                          resource.type?.[0]?.text ||
                                            resource.type?.[0]?.coding?.[0]
                                              ?.display ||
                                            resource.type?.[0]?.coding?.[0]
                                              ?.code,
                                        ]
                                          .filter(Boolean)
                                          .join(' · ') ||
                                        record.resourceId ||
                                        'Encounter'
                                      : resource.code?.text ||
                                        resource.code?.coding?.[0]?.display ||
                                        resource.title ||
                                        resource.medication?.concept?.text ||
                                        record.resourceId ||
                                        'Generated resource';
                                  return (
                                    <button
                                      key={record.recordId}
                                      type="button"
                                      onClick={() => {
                                        setNoteUploadJobId(mission.missionId);
                                        openHarmonizerRecord(record);
                                      }}
                                      className="w-full rounded-md border border-amber-200 bg-white px-3 py-2 text-left hover:border-amber-400 hover:bg-amber-50 text-xs"
                                    >
                                      <div className="flex items-start justify-between gap-2">
                                        <span className="font-semibold text-gray-900">
                                          {record.resourceType ||
                                            resource.resourceType ||
                                            'FHIR Resource'}
                                        </span>
                                        <span className="text-[11px] text-gray-500">
                                          {typeof record.confidence === 'number'
                                            ? `${Math.round(record.confidence * 100)}% confidence`
                                            : toDisplayText(record.outcome) ||
                                              'Review'}
                                        </span>
                                      </div>
                                      <div className="mt-1">
                                        <HarmonizerReviewMetadata
                                          record={record}
                                          compact
                                        />
                                      </div>
                                      {isHarmonizerDuplicate(record) && (
                                        <p className="mt-2 rounded bg-red-50 px-2 py-1 text-xs font-semibold text-red-700">
                                          Duplicate candidate
                                        </p>
                                      )}
                                      <p className="mt-1 truncate text-sm text-gray-800">
                                        {toDisplayText(display)}
                                      </p>
                                      {record.evidence && (
                                        <p className="mt-1 line-clamp-2 text-xs text-gray-600">
                                          Evidence:{' '}
                                          {toDisplayText(record.evidence)}
                                        </p>
                                      )}
                                    </button>
                                  );
                                })}
                            </div>
                          ) : (
                            <p className="text-xs text-gray-600">
                              No records available
                            </p>
                          )}
                        </div>
                        {/* Action Buttons */}
                        {(expandedMissionRecords.get(mission.missionId)
                          ?.length ?? 0) > 0 && (
                          <div className="border-t border-emerald-100 px-3 py-2">
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  void handleExpandedMissionApprove(
                                    mission.missionId,
                                  )
                                }
                                className="rounded-md bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                              >
                                Approve &amp; resume
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleExpandedMissionReject(
                                    mission.missionId,
                                    'REVISE',
                                  )
                                }
                                className="rounded-md border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                              >
                                Request changes
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleExpandedMissionReject(
                                    mission.missionId,
                                    'DISCARD',
                                  )
                                }
                                className="rounded-md border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                              >
                                Discard
                              </button>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {harmonizerPanelTab === 'upload' && (
          <>
            <form
              onSubmit={handleUploadScannedNotes}
              className="flex flex-col gap-2"
            >
              <input
                type="file"
                accept=".pdf,image/*"
                onChange={(e) =>
                  setSelectedNoteFile(e.target.files?.[0] ?? null)
                }
                className="w-full cursor-pointer rounded-lg border-2 border-dashed border-emerald-400 bg-white p-2 text-xs text-emerald-800 hover:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-emerald-600 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white file:shadow-sm hover:file:bg-emerald-700"
              />
              <label className="md:hidden flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-emerald-600 bg-white px-4 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 focus-within:ring-2 focus-within:ring-emerald-500/40">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={1.8}
                  stroke="currentColor"
                  className="h-5 w-5"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M6.827 6.175A2.31 2.31 0 0 1 5.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 0 0-1.134-.175 2.31 2.31 0 0 1-1.64-1.055l-.822-1.316a2.192 2.192 0 0 0-1.736-1.039 48.774 48.774 0 0 0-5.232 0 2.192 2.192 0 0 0-1.736 1.039l-.821 1.316Z"
                  />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M16.5 12.75a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0Z"
                  />
                </svg>
                Take photo of report
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) =>
                    setSelectedNoteFile(e.target.files?.[0] ?? null)
                  }
                  className="sr-only"
                />
              </label>
              <button
                type="submit"
                disabled={!selectedNoteFile || isUploadingNotes}
                className="w-full px-3 py-2 text-xs font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50"
              >
                {isUploadingNotes ? 'Uploading...' : 'Upload & Review'}
              </button>
            </form>

            {selectedNoteFile && (
              <p className="text-xs text-emerald-700 bg-emerald-100 border border-emerald-200 rounded px-2 py-1.5">
                {selectedNoteFile.name}
              </p>
            )}

            {noteUploadMessage && (
              <div className="text-xs text-emerald-800 bg-emerald-100 border border-emerald-200 rounded-lg px-2 py-1.5">
                {noteUploadMessage}
              </div>
            )}

            {noteUploadJobId && noteUploadJobStatus && (
              <div className="text-xs text-emerald-700 bg-white border border-emerald-200 rounded-lg px-2 py-1.5">
                <p className="font-medium text-emerald-800 mb-1">
                  Job: {noteUploadJobId.substring(0, 12)}...
                </p>
                <div className="flex flex-wrap items-center gap-1">
                  {HARMONIZER_STATUS_STEPS.map((step, index) => {
                    const mappedStatus =
                      mapHarmonizerStatusToStep(noteUploadJobStatus);
                    const currentIndex = HARMONIZER_STATUS_STEPS.indexOf(
                      mappedStatus as (typeof HARMONIZER_STATUS_STEPS)[number],
                    );
                    const reached =
                      mappedStatus === 'FAILED'
                        ? index <= 2
                        : currentIndex >= index;
                    const active = mappedStatus === step;
                    return (
                      <React.Fragment key={step}>
                        <span
                          className={`px-1.5 py-0.5 rounded text-xs border font-medium ${
                            active || reached
                              ? 'bg-emerald-100 text-emerald-700 border-emerald-300'
                              : 'bg-gray-100 text-gray-500 border-gray-300'
                          }`}
                        >
                          {step}
                        </span>
                      </React.Fragment>
                    );
                  })}
                </div>
                {mapHarmonizerStatusToStep(noteUploadJobStatus) ===
                  'FAILED' && (
                  <p className="mt-1 inline-flex items-center gap-1 rounded text-xs bg-red-100 border border-red-300 px-1.5 py-0.5 text-red-700 font-medium">
                    FAILED
                  </p>
                )}
                {noteUploadStepResults.length > 0 && (
                  <div className="mt-1">
                    <p className="text-gray-700 font-medium text-xs">
                      Completed
                    </p>
                    <ul className="mt-0.5 space-y-0.5 text-gray-600 text-xs">
                      {noteUploadStepResults.map((step, idx) => (
                        <li
                          key={`${step.stepName || step.step || 'step'}-${idx}`}
                        >
                          • {step.stepName || step.step || step.name}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {noteUploadPercent !== null && (
                  <div className="mt-1">
                    <progress
                      className="mt-0.5 h-1 w-full"
                      value={Math.max(0, Math.min(100, noteUploadPercent))}
                      max={100}
                    />
                    <p className="text-gray-500 text-xs mt-0.5">
                      {Math.round(noteUploadPercent)}%
                    </p>
                  </div>
                )}
                {isNoteUploadPolling && (
                  <p className="mt-1 text-gray-500 text-xs">Polling...</p>
                )}
                {isLoadingNoteUploadSummary && (
                  <p className="mt-1 text-gray-500 text-xs">
                    Loading summary...
                  </p>
                )}
              </div>
            )}
          </>
        )}

        {harmonizerPanelTab === 'review' &&
          noteUploadJobId &&
          noteUploadJobStatus === 'AWAITING_REVIEW' && (
            <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
              <div className="rounded-md border border-amber-300 bg-amber-100 px-3 py-2">
                <p className="text-xs font-bold uppercase tracking-wide text-amber-900">
                  Review required
                </p>
                <p className="mt-1 text-sm font-semibold text-amber-900">
                  Generated resources are ready for review.
                </p>
                <p className="mt-1 text-xs text-amber-800">
                  Nothing has been written to the patient record yet. Review or
                  edit each resource, then approve to resume the import.
                </p>
                <button
                  type="button"
                  onClick={openNewHarmonizerRecord}
                  className="mt-2 rounded-md border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  Add missing resource
                </button>
              </div>

              {isLoadingHarmonizerReview ? (
                <p className="text-xs text-amber-800">
                  Loading generated resources…
                </p>
              ) : harmonizerReviewRecords.length > 0 ? (
                <div className="space-y-2">
                  {harmonizerReviewRecords.map((record) => {
                    const resource = (record.resource || record) as any;
                    const display =
                      resource.resourceType === 'Encounter'
                        ? [
                            resource.actualPeriod?.start ||
                            resource.period?.start
                              ? fmt(
                                  resource.actualPeriod?.start ||
                                    resource.period?.start,
                                )
                              : null,
                            resource.class?.display ||
                              resource.class?.coding?.[0]?.display ||
                              resource.class?.coding?.[0]?.code,
                            resource.type?.[0]?.text ||
                              resource.type?.[0]?.coding?.[0]?.display ||
                              resource.type?.[0]?.coding?.[0]?.code,
                          ]
                            .filter(Boolean)
                            .join(' · ') ||
                          record.resourceId ||
                          'Encounter'
                        : resource.code?.text ||
                          resource.code?.coding?.[0]?.display ||
                          resource.title ||
                          resource.medication?.concept?.text ||
                          record.resourceId ||
                          'Generated resource';
                    return (
                      <button
                        key={record.recordId}
                        type="button"
                        onClick={() => openHarmonizerRecord(record)}
                        className="w-full rounded-md border border-amber-200 bg-white px-3 py-2 text-left hover:border-amber-400 hover:bg-amber-50"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-semibold text-gray-900">
                            {record.resourceType ||
                              resource.resourceType ||
                              'FHIR Resource'}
                          </span>
                          <span className="text-[11px] text-gray-500">
                            {typeof record.confidence === 'number'
                              ? `${Math.round(record.confidence * 100)}% confidence`
                              : toDisplayText(record.outcome) || 'Review'}
                          </span>
                        </div>
                        <div className="mt-1">
                          <HarmonizerReviewMetadata record={record} compact />
                        </div>
                        {isHarmonizerDuplicate(record) && (
                          <p className="mt-2 rounded bg-red-50 px-2 py-1 text-xs font-semibold text-red-700">
                            Duplicate candidate
                          </p>
                        )}
                        <p className="mt-1 truncate text-sm text-gray-800">
                          {toDisplayText(display)}
                        </p>
                        {record.evidence && (
                          <p className="mt-1 line-clamp-2 text-xs text-gray-600">
                            Evidence: {toDisplayText(record.evidence)}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-amber-800">
                  No staged resources were returned for this review.
                </p>
              )}

              {harmonizerReviewActionError && (
                <p className="rounded border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-700">
                  {harmonizerReviewActionError}
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void approveHarmonizerReview()}
                  disabled={
                    isLoadingHarmonizerReview ||
                    harmonizerReviewRecords.length === 0
                  }
                  className="rounded-md bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  Approve &amp; resume
                </button>
                <button
                  type="button"
                  onClick={() => void rejectHarmonizerReview('REVISE')}
                  className="rounded-md border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  Request changes
                </button>
                <button
                  type="button"
                  onClick={() => void rejectHarmonizerReview('DISCARD')}
                  className="rounded-md border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                >
                  Discard
                </button>
              </div>
            </div>
          )}

        {selectedHarmonizerRecord && (
          <div
            className="fixed inset-0 z-[70] flex items-end justify-center bg-black/45 p-3 sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => setSelectedHarmonizerRecord(null)}
          >
            <div
              className="flex max-h-[calc(100dvh-1rem)] w-full max-w-2xl flex-col overflow-y-scroll overscroll-contain rounded-t-xl bg-white shadow-xl sm:max-h-[85vh] sm:rounded-lg"
              style={{ scrollbarGutter: 'stable' }}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-gray-200 px-4 py-3">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-gray-900">
                    {selectedHarmonizerRecord.resourceType || 'FHIR Resource'}
                  </h2>
                  <p className="mt-1 break-all font-mono text-xs text-gray-500">
                    {selectedHarmonizerRecord.resourceId ||
                      selectedHarmonizerRecord.recordId}
                  </p>
                  <div className="mt-2">
                    <HarmonizerReviewMetadata
                      record={selectedHarmonizerRecord}
                    />
                  </div>
                  {selectedHarmonizerRecord.evidence && (
                    <div className="mt-3 rounded-md border border-blue-200 bg-blue-50 px-3 py-2">
                      <p className="text-xs font-semibold text-blue-900">
                        Evidence from source document
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-blue-800">
                        {toDisplayText(selectedHarmonizerRecord.evidence)}
                      </p>
                    </div>
                  )}
                  {isHarmonizerDuplicate(selectedHarmonizerRecord) && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setShowHarmonizerDuplicateDetails(
                            (expanded) => !expanded,
                          )
                        }
                        className="mt-3 flex w-full flex-wrap items-center justify-between gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-left text-sm font-semibold text-red-700 hover:bg-red-100"
                        aria-expanded={showHarmonizerDuplicateDetails}
                      >
                        <span className="flex items-center gap-1.5">
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                            strokeWidth={2}
                            stroke="currentColor"
                            className="h-4 w-4 shrink-0"
                            aria-hidden="true"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z"
                            />
                          </svg>
                          This resource is marked as a duplicate.
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-red-300 bg-white px-2.5 py-1 text-xs font-semibold text-red-700 underline-offset-2">
                          {showHarmonizerDuplicateDetails
                            ? 'Hide details'
                            : 'View duplicate details'}
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                            strokeWidth={2.5}
                            stroke="currentColor"
                            className={`h-3.5 w-3.5 transition-transform ${showHarmonizerDuplicateDetails ? 'rotate-180' : ''}`}
                            aria-hidden="true"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="m19.5 8.25-7.5 7.5-7.5-7.5"
                            />
                          </svg>
                        </span>
                      </button>
                      {showHarmonizerDuplicateDetails && (
                        <HarmonizerDuplicateDetails
                          record={selectedHarmonizerRecord}
                        />
                      )}
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedHarmonizerRecord(null);
                    setIsEditingHarmonizerRecord(false);
                  }}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded text-2xl text-gray-500 hover:bg-gray-100"
                  aria-label="Close review resource"
                >
                  ×
                </button>
              </div>
              <div className="flex-none overflow-visible p-4">
                {isEditingHarmonizerRecord ? (
                  <>
                    <FriendlyHarmonizerEditor
                      resource={harmonizerRecordDraftObject}
                      onChange={(resource) => {
                        setHarmonizerRecordDraftObject(resource);
                        setHarmonizerRecordDraft(
                          JSON.stringify(resource, null, 2),
                        );
                      }}
                    />
                  </>
                ) : (
                  <ResourceSummaryContent
                    resource={
                      (selectedHarmonizerRecord.resource ||
                        selectedHarmonizerRecord) as any
                    }
                  />
                )}
              </div>
              <div className="flex flex-col gap-2 border-t border-gray-200 px-4 py-3">
                <div className="flex w-full flex-wrap items-center gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {!isAddingHarmonizerRecord &&
                      selectedHarmonizerRecord.recordId && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              void resolveSelectedDuplicate(
                                isHarmonizerDuplicate(selectedHarmonizerRecord)
                                  ? 'CREATE_NEW'
                                  : 'SKIP',
                              )
                            }
                            className="rounded-md border border-red-300 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                          >
                            {isHarmonizerDuplicate(selectedHarmonizerRecord)
                              ? 'Mark as non-duplicate'
                              : 'Mark as duplicate'}
                          </button>
                          {getHarmonizerDisposition(
                            selectedHarmonizerRecord,
                          ) ? (
                            <button
                              type="button"
                              onClick={() =>
                                void setSelectedRecordDisposition('INCLUDE')
                              }
                              className="rounded-md border border-emerald-300 bg-white px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                            >
                              Include record
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  void setSelectedRecordDisposition('EXCLUDE')
                                }
                                className="rounded-md border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-50"
                              >
                                Mark as excluded
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void setSelectedRecordDisposition('IGNORE')
                                }
                                disabled={!harmonizerIgnoreReason.trim()}
                                className="rounded-md border border-gray-400 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                Mark as ignored
                              </button>
                            </>
                          )}
                        </>
                      )}
                  </div>
                </div>
                {!isAddingHarmonizerRecord &&
                  selectedHarmonizerRecord.recordId &&
                  !getHarmonizerDisposition(selectedHarmonizerRecord) && (
                    <label className="flex w-full items-center gap-2 text-xs font-semibold text-gray-600">
                      <span className="shrink-0">Ignore reason</span>
                      <input
                        type="text"
                        value={harmonizerIgnoreReason}
                        onChange={(event) => {
                          setHarmonizerIgnoreReason(event.target.value);
                          if (harmonizerReviewActionError) {
                            setHarmonizerReviewActionError(null);
                          }
                        }}
                        placeholder="Explain why this record should not have been generated"
                        className="min-w-0 flex-1 rounded-md border border-gray-300 px-3 py-2 text-xs font-normal text-gray-800 placeholder:text-gray-400 focus:border-gray-500 focus:outline-none focus:ring-2 focus:ring-gray-500/20"
                      />
                    </label>
                  )}
                <div className="ml-auto flex w-full flex-wrap items-center justify-end gap-2">
                  {!isEditingHarmonizerRecord ? (
                    <button
                      type="button"
                      onClick={() => setIsEditingHarmonizerRecord(true)}
                      className="rounded-md bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700"
                    >
                      Edit resource
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setIsEditingHarmonizerRecord(false)}
                        className="rounded-md border border-gray-300 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                      >
                        Cancel edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void saveHarmonizerRecord()}
                        disabled={isSavingHarmonizerRecord}
                        className="rounded-md bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                      >
                        {isSavingHarmonizerRecord ? 'Saving…' : 'Save resource'}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedHarmonizerRecord(null);
                      setIsEditingHarmonizerRecord(false);
                    }}
                    className="rounded-md bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {harmonizerPanelTab === 'upload' && noteUploadSummary && (
          <div className="text-xs bg-emerald-50 border border-emerald-200 rounded-lg px-2 py-1.5 text-emerald-900">
            <p className="font-medium">Summary</p>
            <p className="mt-0.5">Status: {noteUploadSummary.status || '—'}</p>
            {noteUploadSummary.summary && (
              <pre className="mt-0.5 text-xs bg-white border border-emerald-100 rounded p-1 overflow-auto max-h-32 whitespace-pre-wrap break-words">
                {toDisplayJson(noteUploadSummary.summary)}
              </pre>
            )}
          </div>
        )}

        {harmonizerPanelTab === 'upload' && noteUploadError && (
          <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-2 py-1.5">
            <div className="mb-1">{noteUploadError}</div>
            {noteUploadJobId && (
              <button
                onClick={handleCheckNoteUploadStatus}
                disabled={isNoteUploadPolling}
                className="text-xs font-medium bg-red-200 hover:bg-red-300 text-red-800 rounded px-2 py-0.5 transition-colors disabled:opacity-50"
              >
                {isNoteUploadPolling ? 'Checking...' : 'Retry'}
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
};

const HarmonizerWorkflow: React.FC<HarmonizerWorkflowProps> = (props) =>
  props.canUploadReview ? (
    <HarmonizerSession key={props.patientId} {...props} />
  ) : null;

export default HarmonizerWorkflow;
