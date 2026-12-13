import { useRef } from 'react';
import type { AuthoringSession } from '../../services/agentBuilderService';
import Phase0Authoring, {
  type AuthoringTheme,
  Phase0Progress,
} from './Phase0Authoring';
import AuthoringSendButton from './AuthoringSendButton';
import AuthoringAudienceRoles from './AuthoringAudienceRoles';
import { Button, Icon } from './ui';
import { editableSession } from './helpers';
import type { useAgentAuthoring } from './useAgentAuthoring';
import { AuthoringSessionList } from './AuthoringSessionList';

interface AuthoringWorkspaceProps {
  authoring: ReturnType<typeof useAgentAuthoring>;
  sessions: AuthoringSession[];
  busy: boolean;
  onNewPersona: () => void;
  onRefresh: () => Promise<void>;
  onAbandon: (id: string) => void;
}
export function AuthoringWorkspace({
  authoring,
  sessions,
  busy,
  onNewPersona,
  onRefresh,
  onAbandon,
}: AuthoringWorkspaceProps) {
  const {
    sessionId,
    sessionReadOnly,
    activeSession,
    conversationModels,
    activeModelId,
    modelSwitchBusy,
    sessionTurns,
    authoringStep,
    intakeDescription,
    chatInput,
    chatBusy,
    chatError,
    activeModelName,
    authoringTheme,
    chatInputHeight,
  } = authoring.state;
  const {
    resumeSession,
    viewSessionHistory,
    sendAuthoringMessage,
    switchSessionModel,
    streamAuthoringTurn,
  } = authoring;
  const chatResizeOrigin = useRef({ pointerY: 0, height: 112 });
  const chatTheme = {
    professional: {
      transcript: 'bg-white',
      userBubble: 'border-[#ededed] bg-[#f0f0f0] text-[#171717]',
      assistantText: 'text-[#171717]',
      composer: 'border-[#cbd5e1] bg-[#f1f5f9]',
      input:
        'border-[#d4d4d4] bg-white text-[#171717] placeholder:text-[#8a8a8a] focus:border-[#a3a3a3] focus:ring-slate-200',
      send: 'bg-[#262626] hover:bg-[#404040]',
    },
    'blue-horizon': {
      transcript: 'bg-[#edf4fd]',
      userBubble: 'border-[#e1e9f6] bg-[#f8faff] text-[#263858]',
      assistantText: 'text-[#263858]',
      composer: 'border-[#86a9f2] bg-[#eaf1ff]',
      input:
        'border-[#d4def0] bg-white text-[#263858] placeholder:text-[#7e8ca5] focus:border-[#86a9f2] focus:ring-[#dbe7ff]',
      send: 'bg-[#477bea] hover:bg-[#3568d4]',
    },
  }[authoringTheme];

  return (
    <div
      className={`overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm ${sessionId ? 'flex min-h-0 flex-1 flex-col' : ''}`}
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-3 border-b px-4 ${sessionId ? 'border-blue-700 bg-blue-600 py-2 text-white' : 'border-slate-200 bg-white py-4 sm:px-5'}`}
      >
        <div>
          {!sessionId && (
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-cyan-700">
              Persona workbench
            </p>
          )}
          <h1 className={`${sessionId ? '' : 'mt-1'} text-lg font-semibold`}>
            {sessionId ? 'Authoring session' : 'Create a persona'}
          </h1>
          {sessionId && (
            <p className="mt-0.5 truncate text-[11px] text-white/80">
              Session {sessionId} · Powered by {activeModelName}
              {sessionReadOnly ? ' · View-only history' : ''}
            </p>
          )}
        </div>
        <div
          className={`flex items-center gap-1.5 sm:gap-2 ${sessionId ? 'w-full justify-between sm:w-auto sm:justify-end' : 'flex-wrap justify-end'}`}
        >
          {sessionId && (
            <label className="flex min-w-0 items-center gap-1 text-xs text-white/90 sm:gap-2">
              <span className="hidden sm:inline">Theme</span>
              <select
                aria-label="Authoring theme"
                value={authoringTheme}
                onChange={(event) =>
                  authoring.changeTheme(event.target.value as AuthoringTheme)
                }
                className="max-w-[112px] rounded-lg border border-slate-200 bg-white px-1.5 py-2 text-[11px] font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-cyan-200 sm:max-w-none sm:px-2 sm:text-xs"
              >
                <option value="professional">Professional</option>
                <option value="blue-horizon">Blue Horizon</option>
              </select>
            </label>
          )}
          {!sessionId && (
            <Button onClick={() => onNewPersona()}>
              <Icon name="plus" />
              New Persona
            </Button>
          )}
          <Button
            disabled={busy}
            onClick={() => void onRefresh()}
            className={
              sessionId ? 'shrink-0 px-2 text-xs sm:px-3 sm:text-sm' : ''
            }
          >
            Refresh
          </Button>
          {sessionId && (
            <Button
              className="shrink-0 px-2 text-xs sm:px-3 sm:text-sm"
              onClick={() => {
                authoring.closeSession();
              }}
            >
              Close session
            </Button>
          )}
        </div>
      </div>
      {sessionId ? (
        <>
          {authoringStep && (
            <Phase0Progress step={authoringStep} theme={authoringTheme} />
          )}
          <div
            className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 ${chatTheme.transcript}`}
            style={
              authoringTheme === 'blue-horizon'
                ? {
                    backgroundImage:
                      'linear-gradient(to right, rgba(71, 123, 234, 0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(71, 123, 234, 0.045) 1px, transparent 1px)',
                    backgroundSize: '112px 112px',
                  }
                : undefined
            }
          >
            {sessionTurns.length ? (
              <div className="space-y-5" aria-live="polite">
                {sessionTurns.map((turn, index) => (
                  <div
                    key={index}
                    className={`flex ${turn.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`rounded-lg px-4 py-3 text-sm leading-relaxed ${turn.role === 'user' ? `max-w-[85%] border text-left sm:max-w-[75%] ${chatTheme.userBubble}` : `w-full text-left ${chatTheme.assistantText}`}`}
                    >
                      <p className="mb-1 text-[11px] font-semibold text-slate-500">
                        {turn.role === 'user' ? 'You' : 'Agent'}
                      </p>
                      <p className="whitespace-pre-wrap break-words">
                        {turn.content || (chatBusy ? 'Thinking…' : '')}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-600">
                The authoring assistant is ready. Describe the clinical workflow
                or the persona you want to build.
              </p>
            )}
          </div>
          {!sessionReadOnly && (
            <div
              className={`relative shrink-0 border-t-4 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_-4px_12px_rgba(15,23,42,0.08)] ${chatTheme.composer}`}
            >
              {chatError && (
                <div
                  role="alert"
                  className="mb-3 flex items-start justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800"
                >
                  <span className="min-w-0 break-words">{chatError}</span>
                  <button
                    type="button"
                    onClick={() => authoring.dismissError()}
                    aria-label="Dismiss authoring error"
                    className="shrink-0 text-rose-700 hover:text-rose-900"
                  >
                    ×
                  </button>
                </div>
              )}
              {!authoringStep && (
                <AuthoringAudienceRoles
                  key={sessionId}
                  disabled={chatBusy || busy || !sessionId}
                  onSend={(message) => {
                    if (sessionId && !sessionReadOnly && !chatBusy && !busy)
                      void streamAuthoringTurn(sessionId, message);
                  }}
                />
              )}
              {authoringStep ? (
                <Phase0Authoring
                  key={`${sessionId}:${authoringStep}`}
                  step={authoringStep}
                  description={intakeDescription}
                  lastAssistantMessage={
                    [...sessionTurns]
                      .reverse()
                      .find(
                        (turn) =>
                          turn.role === 'assistant' && turn.content.trim(),
                      )?.content || ''
                  }
                  busy={chatBusy || busy}
                  theme={authoringTheme}
                  onSubmit={async (message, displayMessage) => {
                    if (!sessionId || sessionReadOnly || chatBusy || busy)
                      return;
                    await streamAuthoringTurn(
                      sessionId,
                      message,
                      displayMessage,
                    );
                  }}
                />
              ) : (
                <form onSubmit={sendAuthoringMessage}>
                  <div className="relative">
                    <textarea
                      value={chatInput}
                      onChange={(event) =>
                        authoring.changeInput(event.target.value)
                      }
                      rows={1}
                      style={{ height: chatInputHeight }}
                      placeholder="Describe the persona, its users, workflow, tools, and success criteria…"
                      className={`block w-full resize-none rounded-xl border p-3 pb-16 text-sm outline-none focus:ring-2 ${chatTheme.input}`}
                    />
                    <AuthoringSendButton
                      type="submit"
                      label={chatBusy ? 'Generating response' : 'Send message'}
                      disabled={chatBusy || !chatInput.trim()}
                      theme={authoringTheme}
                    />
                    <div className="absolute bottom-[14px] right-14 max-w-[calc(100%-4.5rem)]">
                      {conversationModels &&
                      conversationModels.models.length > 1 ? (
                        <label className="min-w-0 text-xs text-slate-600">
                          <span className="sr-only">
                            Model for this session
                          </span>
                          <select
                            aria-label="Model for this session"
                            title="Switch the model for this authoring session"
                            disabled={
                              modelSwitchBusy ||
                              chatBusy ||
                              busy ||
                              sessionReadOnly ||
                              !editableSession(activeSession?.status ?? '')
                            }
                            value={
                              activeModelId &&
                              conversationModels.models.some(
                                (model) => model.id === activeModelId,
                              )
                                ? activeModelId
                                : ''
                            }
                            onChange={(event) => {
                              void switchSessionModel(event.target.value);
                            }}
                            className="max-w-full rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-cyan-200"
                          >
                            {!conversationModels.models.some(
                              (model) => model.id === activeModelId,
                            ) && <option value="">Server default</option>}
                            {conversationModels.models.map((model) => (
                              <option key={model.id} value={model.id}>
                                {model.displayName}
                              </option>
                            ))}
                          </select>
                        </label>
                      ) : (
                        <span
                          className="truncate text-xs text-slate-600"
                          title={activeModelId}
                        >
                          {activeModelName}
                        </span>
                      )}
                    </div>
                  </div>
                  <div
                    role="separator"
                    aria-label="Resize message input"
                    aria-orientation="horizontal"
                    aria-valuemin={96}
                    aria-valuemax={480}
                    aria-valuenow={chatInputHeight}
                    tabIndex={0}
                    title="Drag to resize message input"
                    className="absolute inset-x-3 top-0 flex h-3 touch-none cursor-ns-resize items-center justify-center rounded focus:outline-none focus:ring-2 focus:ring-cyan-500"
                    onPointerDown={(event) => {
                      if (event.button !== 0) return;
                      chatResizeOrigin.current = {
                        pointerY: event.clientY,
                        height: chatInputHeight,
                      };
                      event.currentTarget.setPointerCapture(event.pointerId);
                      event.preventDefault();
                    }}
                    onPointerMove={(event) => {
                      if (
                        !event.currentTarget.hasPointerCapture(event.pointerId)
                      )
                        return;
                      authoring.resizeInput(
                        Math.min(
                          480,
                          Math.max(
                            96,
                            chatResizeOrigin.current.height +
                              chatResizeOrigin.current.pointerY -
                              event.clientY,
                          ),
                        ),
                      );
                    }}
                    onPointerUp={(event) => {
                      if (
                        event.currentTarget.hasPointerCapture(event.pointerId)
                      )
                        event.currentTarget.releasePointerCapture(
                          event.pointerId,
                        );
                    }}
                    onKeyDown={(event) => {
                      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')
                        return;
                      event.preventDefault();
                      authoring.resizeInput((height) =>
                        Math.min(
                          480,
                          Math.max(
                            96,
                            height + (event.key === 'ArrowUp' ? 16 : -16),
                          ),
                        ),
                      );
                    }}
                  >
                    <span className="h-0.5 w-10 rounded-full bg-slate-300" />
                  </div>
                </form>
              )}
            </div>
          )}
        </>
      ) : (
        <AuthoringSessionList
          sessions={sessions}
          busy={busy}
          onResume={resumeSession}
          onHistory={viewSessionHistory}
          onAbandon={onAbandon}
          onNewPersona={onNewPersona}
        />
      )}
    </div>
  );
}
