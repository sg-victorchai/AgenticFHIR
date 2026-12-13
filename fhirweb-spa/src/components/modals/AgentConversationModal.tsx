import React, { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { useDispatch } from 'react-redux';
import { AgentConversationTranscript } from './AgentConversationTranscript';
import {
  ConversationMessage,
  AgentEndpointConfig,
  MissionExecutionResult,
  ProposedPlanStep,
} from '../../types/agent';
import {
  parseAgentResponse,
} from '../../utils/agentResponseParser';
import { fetchWithTimeout } from '../../utils/fetchWithTimeout';
import {
  useAgentMissionLifecycle,
  type MissionInterventionResolution,
  type MissionLifecycleEvent,
} from '../../hooks/useAgentMissionLifecycle';
import { useInterventionDecision } from '../../hooks/useInterventionDecision';
import { useAgentMissionRequest } from '../../hooks/useAgentMissionRequest';
import { useMissionRecordRefresh } from '../../hooks/useMissionRecordRefresh';
import { fhirApi } from '../../services/fhir/client';
import { useAgentConversationSpeech } from '../../hooks/useAgentConversationSpeech';
import { ASSISTANT_NAME } from '../../utils/voiceSendCommand';

export { ASSISTANT_NAME } from '../../utils/voiceSendCommand';

const PATIENT_RECORD_TAGS = [
  'Encounter',
  'Condition',
  'Observation',
  'DiagnosticReport',
  'ServiceRequest',
  'MedicationRequest',
  'MedicationDispense',
  'MedicationStatement',
  'Procedure',
  'CarePlan',
] as const;

interface AgentConversationModalProps {
  isOpen: boolean;
  onClose: () => void;
  agentConfig: AgentEndpointConfig;
  patientId: string;
  tenantId?: string;
  accessToken?: string;
  title?: string;
  mode?: 'modal' | 'panel';
}

interface PendingIntervention {
  id: string;
  missionId: string;
  question?: string;
  options: string[];
  steps: ProposedPlanStep[];
}

const DECISION_LABELS: Record<string, string> = {
  approve: 'Approve & save',
  'request-changes': 'Request changes',
  reject: 'Reject',
};

const newConversationId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `conv-${Date.now()}-${Math.random().toString(36).slice(2)}`;

export const AgentConversationModal: React.FC<AgentConversationModalProps> = ({
  isOpen,
  onClose,
  agentConfig,
  patientId,
  tenantId = 'default',
  accessToken,
  title = 'Ask About Your Health',
  mode = 'modal',
}) => {
  const [conversations, setConversations] = useState<ConversationMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hitlReason, setHitlReason] = useState<string | null>(null);
  const [currentMissionId, setCurrentMissionId] = useState<string | null>(null);
  const [pendingIntervention, setPendingIntervention] =
    useState<PendingIntervention | null>(null);
  const [interventionNotes, setInterventionNotes] = useState('');
  const isClinician = agentConfig.audience === 'clinician';
  // Scopes backend conversation memory to this widget session.
  const conversationIdRef = useRef(newConversationId());
  const {
    agentApiUrl,
    buildAgentHeaders,
    submitMissionRequest,
    fetchMissionStatus,
  } = useAgentMissionRequest({
    agentConfig,
    patientId,
    tenantId,
    accessToken,
    isClinician,
    conversationId: conversationIdRef.current,
  });
  // Backdated to tolerate client/server clock skew when matching meta.lastUpdated.
  const sessionStartedAtRef = useRef(
    new Date(Date.now() - 2 * 60 * 1000).toISOString(),
  );
  const speech = useAgentConversationSpeech({
    enabled: isOpen,
    paused: loading || !!pendingIntervention,
    tenantId,
    accessToken,
    input,
    setInput,
    onSendMessage: sendMessage,
    onVoiceStart: () => setError(null),
  });
  const dispatch = useDispatch();
  const { markApprovedWrite, refreshIfWritten } = useMissionRecordRefresh(() => {
    dispatch(fhirApi.util.invalidateTags([...PATIENT_RECORD_TAGS]));
  });
  const [isDragging, setIsDragging] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const dragOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const modalPositionRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const applyModalPosition = (x: number, y: number) => {
    modalPositionRef.current = { x, y };
    if (!modalRef.current) return;
    modalRef.current.style.left = `${x}px`;
    modalRef.current.style.top = `${y}px`;
  };

  const parseJsonSafely = (text: string): any => {
    if (!text || !text.trim()) return {};
    try {
      return JSON.parse(text);
    } catch {
      return { message: text };
    }
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [conversations]);

  useLayoutEffect(() => {
    const element = inputRef.current;
    if (!element) return;
    const maxHeight = Math.round(window.innerHeight * 0.4);
    element.style.height = 'auto';
    const overflowing = element.scrollHeight > maxHeight;
    element.style.height = `${overflowing ? maxHeight : element.scrollHeight}px`;
    element.style.overflowY = overflowing ? 'auto' : 'hidden';
    // Keep the newest dictated words in view once the box stops growing.
    if (overflowing && speech.listening) element.scrollTop = element.scrollHeight;
  }, [input, speech.listening]);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    if (window.innerWidth < 640) {
      if (modalRef.current) {
        modalRef.current.style.left = '';
        modalRef.current.style.top = '';
      }
      return;
    }

    const defaultWidthPx = Math.min(window.innerWidth * 0.95, 739.2);
    const x = Math.max(16, window.innerWidth - defaultWidthPx - 24);
    const y = Math.max(16, Math.round(window.innerHeight * 0.14));
    applyModalPosition(x, y);
  }, [isOpen]);

  useEffect(() => {
    if (!isDragging || typeof window === 'undefined') return;

    const onMouseMove = (event: MouseEvent) => {
      if (!modalRef.current) return;

      const modalWidth = modalRef.current.offsetWidth;
      const modalHeight = modalRef.current.offsetHeight;
      const nextX = event.clientX - dragOffsetRef.current.x;
      const nextY = event.clientY - dragOffsetRef.current.y;

      const clampedX = Math.min(
        Math.max(0, nextX),
        Math.max(0, window.innerWidth - modalWidth),
      );
      const clampedY = Math.min(
        Math.max(0, nextY),
        Math.max(0, window.innerHeight - modalHeight),
      );

      applyModalPosition(clampedX, clampedY);
    };

    const onMouseUp = () => setIsDragging(false);

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);

    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [isDragging]);

  const handleHeaderMouseDown = (e: React.MouseEvent) => {
    if (typeof window === 'undefined' || window.innerWidth < 640) return;
    if (!modalRef.current) return;
    if ((e.target as HTMLElement).closest('button')) return;

    const rect = modalRef.current.getBoundingClientRect();
    dragOffsetRef.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
    setIsDragging(true);
  };

  const addAgentMessage = (responseText: string, metadata?: any) => {
    const parsed = agentConfig.parser
      ? agentConfig.parser({ text: responseText, metadata })
      : parseAgentResponse({ text: responseText, metadata });

    const agentMessage: ConversationMessage = {
      role: 'agent',
      content: parsed.text,
      timestamp: new Date(),
      metadata: {
        confidence: parsed.confidence,
        sources: parsed.sources,
        disclaimer: parsed.disclaimer,
        executionTimeMs: parsed.executionTimeMs,
        tokensUsed: parsed.tokensUsed,
        costBreakdown: parsed.costBreakdown,
        groundingEvidence: parsed.groundingEvidence,
        reasoningTrace: parsed.reasoningTrace,
        createdResourceIds: Array.isArray(metadata?.createdResourceIds)
          ? metadata.createdResourceIds.map(String)
          : undefined,
      },
    };

    setConversations((prev) => [...prev, agentMessage]);
  };

  const loadPendingIntervention = async (
    missionId: string,
  ): Promise<PendingIntervention | null> => {
    const headers = await buildAgentHeaders();
    const response = await fetchWithTimeout(
      agentApiUrl(
        `/api/agent/AgentInterventionRequest?missionId=${encodeURIComponent(missionId)}&status=PENDING`,
      ),
      { headers, timeout: 10000 },
    );
    if (!response.ok) {
      throw new Error(`Unable to load pending approval (${response.status})`);
    }
    const payload = parseJsonSafely(await response.text());
    const first = Array.isArray(payload.entry) ? payload.entry[0] : undefined;
    const entry = first?.resource ?? first;
    if (!entry?.id) return null;
    const steps = entry.context?.proposedPlan?.steps ?? entry.context?.steps;
    return {
      id: String(entry.id),
      missionId,
      question: typeof entry.question === 'string' ? entry.question : undefined,
      options:
        Array.isArray(entry.options) && entry.options.length
          ? entry.options.map(String)
          : ['approve', 'request-changes', 'reject'],
      steps: Array.isArray(steps) ? steps : [],
    };
  };

  const resolveMissionIntervention = async (
    mission: MissionExecutionResult,
  ): Promise<MissionInterventionResolution<PendingIntervention>> => {
    if (!isClinician) return { outcome: 'suspend' };

    let intervention: PendingIntervention | null;
    try {
      intervention = await loadPendingIntervention(mission.missionId);
    } catch {
      return { outcome: 'continue' };
    }
    // No pending row yet means a submitted decision is still resuming the mission.
    if (!intervention) return { outcome: 'continue' };
    return {
      outcome: 'suspend',
      value: {
        ...intervention,
        steps: intervention.steps.length
          ? intervention.steps
          : mission.outputs?.proposedPlan?.steps ?? [],
      },
    };
  };

  const handleMissionLifecycleEvent = (event: MissionLifecycleEvent) => {
    switch (event.type) {
      case 'submitting':
        setConversations((prev) => [
          ...prev,
          { role: 'user', content: event.goal, timestamp: new Date() },
        ]);
        setInput('');
        setLoading(true);
        setError(null);
        setHitlReason(null);
        break;
      case 'started':
        setCurrentMissionId(event.mission.missionId);
        break;
      case 'completed':
        refreshIfWritten(event.mission);
        if (event.mission.outputs?.response) {
          addAgentMessage(event.mission.outputs.response, event.mission.outputs);
        } else {
          addAgentMessage(
            'Mission completed, but no response body was returned.',
          );
        }
        setLoading(false);
        break;
      case 'intervention':
        if (isClinician) {
          setPendingIntervention(event.value as PendingIntervention);
        } else {
          // HITL suspends patient assessment until a human review is complete.
          setHitlReason(
            event.mission.failureReason || 'Assessment under review',
          );
        }
        setLoading(false);
        break;
      case 'failed':
      case 'request-error':
        setError(event.message);
        setLoading(false);
        break;
      case 'timeout':
        setError('Request timed out. Please try again.');
        setLoading(false);
        break;
    }
  };

  const missionLifecycle = useAgentMissionLifecycle<PendingIntervention>({
    enabled: isOpen,
    missionTimeoutMs: agentConfig.missionTimeoutMs,
    submitMission: submitMissionRequest,
    fetchMissionStatus,
    onAwaitingIntervention: resolveMissionIntervention,
    onEvent: handleMissionLifecycleEvent,
  });

  const interventionDecision = useInterventionDecision({
    intervention: pendingIntervention,
    notes: interventionNotes,
    buildUrl: (id) =>
      agentApiUrl(
        `/api/agent/AgentInterventionRequest/${encodeURIComponent(id)}`,
      ),
    buildHeaders: () => buildAgentHeaders({ 'Content-Type': 'application/json' }),
    onSuccess: ({ decision, notes, missionId }) => {
      setConversations((prev) => [
        ...prev,
        {
          role: 'user',
          content: `${DECISION_LABELS[decision] || decision}${notes ? `: ${notes}` : ''}`,
          timestamp: new Date(),
        },
      ]);
      if (decision === 'approve' || decision === 'retry') {
        markApprovedWrite();
      }
      setPendingIntervention(null);
      setInterventionNotes('');
      setLoading(true);
      missionLifecycle.watch(missionId);
    },
  });
  const displayError = error || interventionDecision.error || speech.error;

  useEffect(() => {
    return () => {
      missionLifecycle.cancel();
    };
  }, [missionLifecycle.cancel]);

  useEffect(() => {
    if (!isOpen) {
      speech.abort();
      setConversations([]);
      setError(null);
      interventionDecision.clearError();
      setHitlReason(null);
      setCurrentMissionId(null);
      setPendingIntervention(null);
      setInterventionNotes('');
      conversationIdRef.current = newConversationId();
      sessionStartedAtRef.current = new Date(
        Date.now() - 2 * 60 * 1000,
      ).toISOString();
      setIsDragging(false);
      if (modalRef.current) {
        modalRef.current.style.left = '';
        modalRef.current.style.top = '';
      }
      missionLifecycle.cancel();
    }
  }, [
    speech.abort,
    interventionDecision.clearError,
    isOpen,
    missionLifecycle.cancel,
  ]);

  const submitInterventionDecision = interventionDecision.submitDecision;

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    speech.stop(true);
    await sendMessage(input);
  };

  async function sendMessage(text: string) {
    const message = text.trim();
    if (!message) return;
    await missionLifecycle.submit(message);
  }

  if (!isOpen) return null;

  const content = (
    <div
      ref={modalRef}
      className={
        mode === 'panel'
          ? 'h-full flex flex-col'
          : 'bg-white rounded-t-xl sm:rounded-xl shadow-xl w-full sm:absolute sm:w-[46.2rem] sm:min-w-[36rem] sm:max-w-[95vw] sm:resize sm:overflow-auto max-h-[90vh] sm:max-h-[85vh] flex flex-col'
      }
    >
      {mode === 'modal' && (
        <div
          className={`flex items-center justify-between px-6 py-4 border-b border-gray-200 sm:cursor-move ${isDragging ? 'select-none' : ''}`}
          onMouseDown={handleHeaderMouseDown}
        >
          <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
          <button
            onClick={onClose}
            className="p-1 hover:bg-gray-100 rounded-lg transition-colors"
            aria-label="Close"
          >
            <svg
              className="w-6 h-6 text-gray-500"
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
      )}

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
        <AgentConversationTranscript
          conversations={conversations}
          mode={mode}
          isClinician={isClinician}
          editableSince={sessionStartedAtRef.current}
        />

        {loading && (
          <div className="flex justify-start">
            <div className="bg-gray-100 rounded-lg px-4 py-2">
              <div className="flex gap-1">
                <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" />
                <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce animation-delay-100" />
                <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce animation-delay-200" />
              </div>
            </div>
          </div>
        )}

        {displayError && (
          <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-2">
            <p className="text-sm text-red-800">{displayError}</p>
          </div>
        )}

        {hitlReason && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3">
            <div className="flex gap-2">
              <div className="text-amber-600 mt-0.5">⏳</div>
              <div className="flex-1">
                <p className="text-sm font-medium text-amber-900">
                  Assessment Under Review
                </p>
                <p className="text-sm text-amber-800 mt-1">
                  Your assessment needs a quick human review before it can be
                  shared.
                </p>
                {hitlReason !== 'Assessment under review' && (
                  <p className="text-xs text-amber-700 mt-2 italic">
                    Reason: {hitlReason}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {currentMissionId && (
          <p className="text-xs text-gray-400">
            Mission ID: {currentMissionId}
          </p>
        )}

        {isClinician && pendingIntervention && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3">
            <p className="text-sm font-semibold text-amber-900">
              Approval required before saving to the patient record
            </p>
            {pendingIntervention.question && (
              <p className="mt-1 whitespace-pre-wrap text-sm text-amber-900">
                {pendingIntervention.question}
              </p>
            )}
            {pendingIntervention.steps.length > 0 && (
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-gray-800">
                {pendingIntervention.steps.map((step, index) => (
                  <li key={index}>
                    {step.description || 'Proposed action'}
                    {step.riskClass && (
                      <span className="ml-2 rounded bg-white px-1.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
                        {step.riskClass}
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            )}
            <textarea
              value={interventionNotes}
              onChange={(event) => setInterventionNotes(event.target.value)}
              rows={2}
              placeholder="Notes for the AI (required when requesting changes)"
              className="mt-3 w-full rounded-md border border-amber-300 bg-white px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
            />
            <div className="mt-2 flex flex-wrap gap-2">
              {pendingIntervention.options.map((option) => (
                <button
                  key={option}
                  type="button"
                  disabled={interventionDecision.isSubmitting}
                  onClick={() => void submitInterventionDecision(option)}
                  className={`rounded-md px-3 py-2 text-xs font-semibold disabled:opacity-50 ${
                    option === 'approve'
                      ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                      : option === 'reject' || option === 'cancel'
                        ? 'border border-red-200 bg-white text-red-700 hover:bg-red-50'
                        : 'border border-amber-300 bg-white text-amber-900 hover:bg-amber-100'
                  }`}
                >
                  {DECISION_LABELS[option] ||
                    option.charAt(0).toUpperCase() + option.slice(1)}
                </button>
              ))}
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      <div className="border-t border-gray-200 px-4 py-3 bg-gray-50">
        <form onSubmit={handleSendMessage} className="flex gap-2">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            rows={1}
            placeholder={
              pendingIntervention
                ? 'Respond to the pending approval above first'
                : isClinician
                  ? 'Ask about this patient, or type S/O/A/P notes (Shift+Enter for a new line)'
                  : 'Type your question...'
            }
            disabled={
              loading ||
              !!pendingIntervention ||
              speech.realtimeProvider &&
              (speech.listening || speech.finalizing)
            }
            // min-h matches the stacked mic + Send buttons (2 × h-10 + gap-2).
            className="min-h-[5.5rem] flex-1 resize-none px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 text-sm"
          />
          <div className="flex w-24 shrink-0 flex-col justify-end gap-2 self-end">
            {speech.speechSupported && (
              <button
                type="button"
                onClick={speech.toggle}
                disabled={
                  speech.config.loading ||
                  Boolean(speech.config.error) ||
                  speech.finalizing ||
                  (!speech.voiceMode && (loading || !!pendingIntervention))
                }
                className={`flex h-10 w-full items-center justify-center rounded-lg border transition-colors disabled:opacity-50 ${
                  speech.listening
                    ? 'animate-pulse border-red-300 bg-red-600 text-white hover:bg-red-700'
                    : speech.voiceMode
                      ? 'border-amber-300 bg-amber-100 text-amber-800 hover:bg-amber-200'
                      : 'border-gray-300 bg-white text-gray-600 hover:border-blue-400 hover:text-blue-600'
                }`}
                title={
                  speech.realtimeProvider
                    ? speech.connecting
                      ? 'Connecting to voice input'
                      : speech.finalizing
                        ? 'Finishing voice transcription'
                        : speech.listening
                          ? 'Stop voice input'
                          : 'Start voice input'
                    : speech.voiceMode
                      ? 'End voice mode'
                      : 'Start voice input'
                }
                aria-label={
                  speech.realtimeProvider
                    ? speech.connecting
                      ? 'Connecting to voice input'
                      : speech.finalizing
                        ? 'Finishing voice transcription'
                        : speech.listening
                          ? 'Stop voice input'
                          : 'Start voice input'
                    : speech.voiceMode
                      ? 'End voice mode'
                      : 'Start voice input'
                }
                aria-pressed={speech.realtimeProvider ? speech.listening : speech.voiceMode}
              >
                {speech.connecting || speech.finalizing ? (
                  <svg
                    className="h-5 w-5 animate-spin"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 0 1 8-8V0C5.373 0 0 5.373 0 12h4Z"
                    />
                  </svg>
                ) : (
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
                      d="M12 18.75a6 6 0 0 0 6-6v-1.5m-6 7.5a6 6 0 0 1-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 0 1-3-3V4.5a3 3 0 1 1 6 0v8.25a3 3 0 0 1-3 3Z"
                    />
                  </svg>
                )}
              </button>
            )}
            <button
              type="submit"
              disabled={loading || !input.trim() || !!pendingIntervention}
              className="h-10 w-full bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 font-medium text-sm transition-colors"
            >
              {loading ? 'Thinking...' : 'Send'}
            </button>
          </div>
        </form>

        {(speech.config.error || speech.error) && (
          <p role="alert" className="mt-2 text-xs text-red-700">
            {speech.config.error || speech.error}
            {speech.config.error && (
              <button
                type="button"
                onClick={speech.config.retry}
                className="ml-2 font-semibold underline"
              >
                Retry voice configuration
              </button>
            )}
          </p>
        )}
        {speech.connecting && speech.realtimeProvider ? (
          <p role="status" className="mt-2 text-xs font-medium text-blue-700">
            Connecting to voice transcription…
          </p>
        ) : speech.finalizing && speech.realtimeProvider ? (
          <p role="status" className="mt-2 text-xs font-medium text-blue-700">
            Finishing voice transcription…
          </p>
        ) : speech.listening && speech.realtimeProvider ? (
          <p className="mt-2 text-xs font-medium text-red-600">
            Listening... Tap the microphone to stop. Review the transcript, then
            press Send.
          </p>
        ) : speech.listening ? (
          <p className="mt-2 text-xs font-medium text-red-600">
            Listening… say “{ASSISTANT_NAME}, over to you” to send. Tap the
            microphone to end voice mode and review the text first.
          </p>
        ) : speech.voiceMode ? (
          <p className="mt-2 text-xs font-medium text-amber-700">
            Voice paused —{' '}
            {pendingIntervention
              ? 'listening resumes after you respond to the approval above.'
              : 'listening resumes when the AI replies.'}{' '}
            Tap the microphone to end voice mode.
          </p>
        ) : null}

        <p className="text-xs text-gray-500 mt-2">
          {isClinician
            ? 'AI-generated clinical decision support. Verify against the source record; nothing is saved without your approval.'
            : 'This AI assistant can help explain your health information. Always discuss important health decisions with your doctor.'}
        </p>
      </div>
    </div>
  );

  if (mode === 'panel') {
    return content;
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-40 flex items-end sm:items-start justify-center">
      {content}
    </div>
  );
};

export default AgentConversationModal;
