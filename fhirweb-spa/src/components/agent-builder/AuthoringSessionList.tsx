import type { AuthoringSession } from '../../services/agentBuilderService';
import { Button, Icon, StatusBadge } from './ui';
import { sessionDisplayName, editableSession, dateTime } from './helpers';

interface AuthoringSessionListProps {
  sessions: AuthoringSession[];
  busy: boolean;
  onResume: (session: AuthoringSession) => Promise<void>;
  onHistory: (session: AuthoringSession) => Promise<void>;
  onAbandon: (id: string) => void;
  onNewPersona: () => void;
}
export function AuthoringSessionList({
  sessions,
  busy,
  onResume: resumeSession,
  onHistory: viewSessionHistory,
  onAbandon,
  onNewPersona,
}: AuthoringSessionListProps) {
  return (
    <div className="p-5">
      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        {sessions.map((session) => (
          <article
            key={session.session_id}
            className="rounded-xl border border-slate-200 p-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm font-semibold">
                  {sessionDisplayName(session)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {session.authoring_mode.replace(/_/g, ' ')} · Phase{' '}
                  {session.current_phase}
                </p>
              </div>
              <StatusBadge value={session.status} />
            </div>
            {session.description && (
              <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-600">
                {session.description}
              </p>
            )}
            <p className="mt-2 text-[10px] text-slate-400">
              Updated {dateTime(session.updated_at)}
            </p>
            <p className="mt-2 text-xs text-slate-600">
              {session.status === 'AWAITING_REVIEW'
                ? 'Draft ready: review or edit it, then approve content.'
                : session.status === 'QUALITY_REVIEW'
                  ? 'Next: verify scope and guardrails, then approve the quality gate.'
                  : session.status === 'SANDBOX_EXPERIMENT'
                    ? 'Next: evaluate in the sandbox before production approval.'
                    : session.status === 'COMPLETE'
                      ? 'Authoring closed after production promotion.'
                      : 'Continue authoring the draft.'}
            </p>
            <div className="mt-3 flex gap-2">
              {editableSession(session.status) ? (
                <>
                  <Button
                    tone="dark"
                    disabled={busy}
                    onClick={() =>
                      session.status === 'AWAITING_REVIEW'
                        ? void viewSessionHistory(session)
                        : void resumeSession(session)
                    }
                  >
                    {session.status === 'AWAITING_REVIEW'
                      ? 'Review & edit draft'
                      : 'Resume'}
                  </Button>
                  <Button
                    tone="danger"
                    disabled={busy}
                    onClick={() => onAbandon(session.session_id)}
                  >
                    Abandon
                  </Button>
                </>
              ) : (
                <Button
                  disabled={busy}
                  onClick={() => void viewSessionHistory(session)}
                >
                  {session.status === 'QUALITY_REVIEW'
                    ? 'Review quality'
                    : session.status === 'SANDBOX_EXPERIMENT'
                      ? 'Open sandbox'
                      : 'View history'}
                </Button>
              )}
            </div>
          </article>
        ))}
      </div>
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-white text-cyan-700 shadow-sm">
          <Icon name="chat" className="h-5 w-5" />
        </div>
        <h2 className="mt-3 text-sm font-semibold">
          Start a guided authoring session
        </h2>
        <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
          Work with the builder to define intent, tools, prompts, guardrails,
          and validation criteria.
        </p>
        <Button tone="dark" className="mt-4" onClick={() => onNewPersona()}>
          <Icon name="plus" />
          Create Persona
        </Button>
      </div>
    </div>
  );
}
