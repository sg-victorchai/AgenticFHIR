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
  onExpand: () => void;
  onCollapse: () => void;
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
  onExpand,
  onCollapse,
  onClose,
}: RecordsConversationPanelProps) {
  return (
    <div
      className="bg-indigo-50 border-l border-indigo-200 overflow-auto shrink-0
              fixed md:static bottom-0 left-0 right-0 md:bottom-auto md:left-auto md:right-auto
              w-screen md:w-auto md:h-auto max-h-screen z-40 md:z-auto
              border-t md:border-t-0 rounded-t-2xl md:rounded-none overflow-y-auto md:overflow-auto"
      style={{
        height: window.matchMedia('(min-width: 768px)').matches
          ? 'auto'
          : `${height}vh`,
        ...(window.matchMedia('(min-width: 768px)').matches
          ? { width: `${width}%` }
          : {}),
        userSelect: 'auto',
      }}
    >
      <div className="sticky top-0 md:top-0 bg-indigo-50 border-b border-indigo-200 p-4 z-10 flex items-start justify-between gap-2">
        <div className="flex-1">
          <h2 className="text-sm font-semibold text-indigo-900">{title}</h2>
          <p className="text-xs text-indigo-800 mt-1">{description}</p>
        </div>
        {/* Mobile expand/collapse buttons */}
        <div className="md:hidden flex items-center gap-3 shrink-0">
          <button
            onClick={onExpand}
            className="text-indigo-600 hover:text-indigo-800 hover:bg-indigo-100 rounded p-1 transition-colors"
            title="Expand panel"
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
            onClick={onCollapse}
            className="text-indigo-600 hover:text-indigo-800 hover:bg-indigo-100 rounded p-1 transition-colors"
            title="Collapse panel"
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
          <button
            onClick={() => onClose()}
            className="text-indigo-600 hover:text-indigo-800 hover:bg-indigo-100 rounded p-1 transition-colors"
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
      </div>

      <div className="p-4">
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
    </div>
  );
}
