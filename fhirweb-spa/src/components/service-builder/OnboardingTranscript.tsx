import { MarkdownMessageContent } from '../common/AgentResponseFormatter';
import { type ChatMessage, isInternalToolMessage } from './onboardingModel';

export default function OnboardingTranscript({
  messages,
  sending,
}: {
  messages: ChatMessage[];
  sending: boolean;
}) {
  return (
    <>
      {messages
        .filter((message) => !isInternalToolMessage(message.content))
        .map((message, index) => (
          <div
            key={`${index}-${message.role}`}
            className={`max-w-[92%] break-words px-3 py-2 ${message.role === 'user' ? 'ml-auto whitespace-pre-wrap border border-cyan-100 bg-cyan-50 text-sm text-slate-800' : message.role === 'system' ? 'mx-auto whitespace-pre-wrap text-center text-xs text-slate-500' : 'border-l-2 border-cyan-600 bg-white text-slate-800 shadow-[0_1px_3px_rgba(15,23,42,0.08)]'}`}
          >
            {message.role === 'assistant' ? (
              <strong className="mr-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-cyan-800 px-1 text-[9px] font-bold uppercase text-white">
                AI
              </strong>
            ) : message.role === 'user' ? (
              <strong className="mr-2 text-[10px] font-semibold uppercase text-cyan-900">
                You
              </strong>
            ) : null}
            {message.role === 'assistant' ? (
              <MarkdownMessageContent text={message.content} />
            ) : (
              message.content
            )}
          </div>
        ))}
      {sending && (
        <div
          role="status"
          aria-label="AI is thinking"
          className="flex w-fit items-center gap-2 border-l-2 border-cyan-600 bg-cyan-50/70 px-3 py-2 text-xs text-cyan-900"
        >
          <span className="inline-flex gap-1" aria-hidden="true">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-700" />
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-700 [animation-delay:120ms]" />
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-700 [animation-delay:240ms]" />
          </span>
          AI is thinking
        </div>
      )}
    </>
  );
}
