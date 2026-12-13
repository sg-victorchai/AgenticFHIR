import React from 'react';
import AgentResponseFormatter from '../common/AgentResponseFormatter';
import { ConversationMessage } from '../../types/agent';

interface AgentConversationTranscriptProps {
  conversations: ConversationMessage[];
  mode: 'modal' | 'panel';
  isClinician: boolean;
  editableSince: string;
}

export const AgentConversationTranscript: React.FC<
  AgentConversationTranscriptProps
> = ({ conversations, mode, isClinician, editableSince }) => {
  if (conversations.length === 0 && mode === 'modal') {
    return (
      <div className="text-center py-8 text-gray-500">
        <p className="text-sm">
          Ask a question about your health. I&apos;ll help explain your medical
          information.
        </p>
      </div>
    );
  }

  return (
    <>
      {conversations.map((message, index) => (
        <div
          key={index}
          className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
        >
          <div
            className={
              message.role === 'user'
                ? 'max-w-xs md:max-w-md lg:max-w-lg rounded-lg px-4 py-2 bg-blue-600 text-white'
                : 'w-full min-w-0 max-w-[90%]'
            }
          >
            {message.role === 'agent' ? (
              <AgentResponseFormatter
                response={{
                  text: message.content,
                  confidence: message.metadata?.confidence || 0.5,
                  sources: message.metadata?.sources || [],
                  disclaimer: message.metadata?.disclaimer,
                  executionTimeMs: message.metadata?.executionTimeMs,
                  tokensUsed: message.metadata?.tokensUsed,
                  costBreakdown: message.metadata?.costBreakdown,
                  groundingEvidence: message.metadata?.groundingEvidence,
                  reasoningTrace: message.metadata?.reasoningTrace,
                }}
                compact={true}
                resourceActions={{
                  allowEdit: isClinician,
                  editableResourceIds: conversations.flatMap(
                    (conversationMessage) =>
                      conversationMessage.metadata?.createdResourceIds || [],
                  ),
                  editableSince,
                }}
              />
            ) : (
              <p className="text-sm">{message.content}</p>
            )}
          </div>
        </div>
      ))}
    </>
  );
};

export default AgentConversationTranscript;
