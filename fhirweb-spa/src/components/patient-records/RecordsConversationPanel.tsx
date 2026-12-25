import { useEffect, useRef } from 'react';
import type { AgentEndpointConfig } from '../../types/agent';
import AgentConversationModal from '../modals/AgentConversationModal';

interface RecordsConversationPanelProps {
  title: string;
  description: string;
  patientId?: string;
  tenantId: string;
  accessToken?: string;
  agentConfig: AgentEndpointConfig;
  width: number;
  height: number;
  onResize: (height: number) => void;
  onClose: () => void;
}

export default function RecordsConversationPanel({
  title,
  description,
  patientId,
  tenantId,
  accessToken,
  agentConfig,
  width,
  height,
  onResize,
  onClose,
}: RecordsConversationPanelProps) {
  const dragRef = useRef<{
    pointerId: number;
    startY: number;
    startHeight: number;
    bodyOverflow: string;
    bodyOverscrollBehavior: string;
  } | null>(null);

  const restorePageScroll = () => {
    const drag = dragRef.current;
    if (!drag) return;
    document.body.style.overflow = drag.bodyOverflow;
    document.body.style.overscrollBehavior = drag.bodyOverscrollBehavior;
    dragRef.current = null;
  };

  useEffect(() => restorePageScroll, []);

  const handleDragStart = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (window.matchMedia('(min-width: 768px)').matches || event.button > 0) {
      return;
    }

    event.preventDefault();
    dragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startHeight: height,
      bodyOverflow: document.body.style.overflow,
      bodyOverscrollBehavior: document.body.style.overscrollBehavior,
    };
    document.body.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handleDragMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const heightChange =
      ((drag.startY - event.clientY) / window.innerHeight) * 100;
    onResize(Math.max(30, Math.min(80, drag.startHeight + heightChange)));
  };

  const handleDragEnd = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    restorePageScroll();
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  };

  const handleDragKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      onResize(Math.min(80, height + 5));
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      onResize(Math.max(30, height - 5));
    }
  };

  return (
    <div
      data-testid="records-conversation-panel"
      className="bg-indigo-50 border-l border-indigo-200 grid h-[var(--agent-panel-height)] grid-rows-[auto_minmax(0,1fr)] overflow-hidden shrink-0 md:flex md:h-auto md:flex-col
              fixed md:static bottom-0 left-0 right-0 md:bottom-auto md:left-auto md:right-auto
              w-screen md:w-[var(--agent-panel-width)] max-h-screen z-40 md:z-auto
              border-t md:border-t-0 rounded-t-2xl md:rounded-none overscroll-contain"
      style={
        {
          '--agent-panel-height': `${height}vh`,
          '--agent-panel-width': `${width}%`,
          userSelect: 'auto',
        } as React.CSSProperties
      }
    >
      <div className="sticky top-0 md:top-0 shrink-0 bg-indigo-50 border-b border-indigo-200 p-4 z-10">
        <div className="relative mb-3 flex h-5 items-center justify-center md:hidden">
          <button
            type="button"
            aria-label="Resize AI assistant panel"
            title="Drag to resize panel"
            className="flex h-5 w-14 touch-none items-center justify-center rounded-full cursor-row-resize"
            onPointerDown={handleDragStart}
            onPointerMove={handleDragMove}
            onPointerUp={handleDragEnd}
            onPointerCancel={handleDragEnd}
            onKeyDown={handleDragKeyDown}
          >
            <span className="h-1 w-10 rounded-full bg-indigo-300" />
          </button>
          <button
            onClick={() => onClose()}
            className="absolute right-0 -top-1 text-indigo-600 hover:text-indigo-800 hover:bg-indigo-100 rounded p-1 transition-colors"
            title="Close AI panel"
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
        <div>
          <h2 className="text-sm font-semibold text-indigo-900">{title}</h2>
          <p className="text-xs text-indigo-800 mt-1">{description}</p>
        </div>
      </div>

      {patientId && (
        <AgentConversationModal
          isOpen={true}
          onClose={() => onClose()}
          agentConfig={agentConfig}
          patientId={patientId}
          tenantId={tenantId}
          accessToken={accessToken}
          title={title}
          mode="panel"
        />
      )}
    </div>
  );
}
