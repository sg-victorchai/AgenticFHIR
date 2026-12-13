import { useRef, type FormEvent } from 'react';

export default function OnboardingComposer({
  draft,
  height,
  busy,
  sending,
  onDraft,
  onResize,
  onSend,
}: {
  draft: string;
  height: number;
  busy: boolean;
  sending: boolean;
  onDraft: (message: string) => void;
  onResize: (height: number) => void;
  onSend: (event: FormEvent) => void;
}) {
  const origin = useRef({ pointerY: 0, height });
  const resize = (next: number) => onResize(Math.min(480, Math.max(84, next)));
  return (
    <form onSubmit={onSend} className="relative">
      <label className="block min-w-0">
        <span className="sr-only">Type your message</span>
        <textarea
          value={draft}
          onChange={(event) => onDraft(event.target.value)}
          disabled={busy || sending}
          rows={2}
          style={{ height }}
          placeholder="Describe the service asset you want to configure…"
          className="min-h-[84px] w-full resize-none rounded border border-slate-300 px-3 py-5 pb-12 pr-14 text-sm disabled:bg-slate-100"
        />
      </label>
      <div
        role="separator"
        aria-label="Resize message input"
        aria-orientation="horizontal"
        aria-valuemin={84}
        aria-valuemax={480}
        aria-valuenow={height}
        tabIndex={0}
        title="Drag to resize message input"
        className="absolute inset-x-3 top-0 flex h-3 touch-none cursor-ns-resize items-center justify-center rounded focus:outline-none focus:ring-2 focus:ring-cyan-500"
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          origin.current = { pointerY: event.clientY, height };
          event.currentTarget.setPointerCapture(event.pointerId);
          event.preventDefault();
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId))
            resize(
              origin.current.height + origin.current.pointerY - event.clientY,
            );
        }}
        onPointerUp={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId))
            event.currentTarget.releasePointerCapture(event.pointerId);
        }}
        onPointerCancel={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId))
            event.currentTarget.releasePointerCapture(event.pointerId);
        }}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
          event.preventDefault();
          resize(height + (event.key === 'ArrowUp' ? 16 : -16));
        }}
      >
        <span className="h-0.5 w-10 rounded-full bg-slate-300" />
      </div>
      <button
        type="submit"
        aria-label={sending ? 'Sending message' : 'Send message'}
        title={sending ? 'Sending message' : 'Send message'}
        disabled={busy || sending || !draft.trim()}
        className="absolute bottom-[13px] right-2 flex h-9 w-10 items-center justify-center rounded-xl bg-[#262626] text-white transition-colors hover:bg-[#404040] focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
      >
        <svg
          className="h-5 w-5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m9 10-5 5 5 5M4 15h11a4 4 0 0 0 4-4V4" />
        </svg>
      </button>
    </form>
  );
}
