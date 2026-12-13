import React, { useEffect, useState } from 'react';
import {
  agentBuilderService,
  type AuthoringSession,
  type AuthoringTurn,
  type AuthoringStep,
  type ConversationModels,
} from '../../services/agentBuilderService';
import { editableSession } from './helpers';
import type { AuthoringTheme } from './Phase0Authoring';

interface AuthoringOptions {
  busy: boolean;
  onBusyChange: (busy: boolean) => void;
  onNotify: (kind: 'success' | 'error', text: string) => void;
  onOpen: () => void;
  onRefreshWorkspace: () => Promise<void>;
}

export function useAgentAuthoring({
  busy,
  onBusyChange,
  onNotify,
  onOpen,
  onRefreshWorkspace,
}: AuthoringOptions) {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessionReadOnly, setSessionReadOnly] = useState(false);
  const [activeSession, setActiveSession] = useState<AuthoringSession | null>(
    null,
  );
  const [conversationModels, setConversationModels] =
    useState<ConversationModels | null>(null);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [chosenModelId, setChosenModelId] = useState('');
  const [activeModelId, setActiveModelId] = useState('');
  const [modelSwitchBusy, setModelSwitchBusy] = useState(false);
  const [sessionTurns, setSessionTurns] = useState<AuthoringTurn[]>([]);
  const [authoringStep, setAuthoringStep] = useState<AuthoringStep>(null);
  const [intakeDescription, setIntakeDescription] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [authoringTheme, setAuthoringTheme] =
    useState<AuthoringTheme>('professional');
  const [chatInputHeight, setChatInputHeight] = useState(112);

  useEffect(() => {
    void agentBuilderService.getModels().then(
      (available) => {
        setConversationModels(available);
        setChosenModelId(
          available.models.find((model) => model.default)?.id ||
            available.defaultModelId,
        );
        setModelsError(null);
      },
      (error: unknown) =>
        setModelsError(
          error instanceof Error ? error.message : 'Unable to load models.',
        ),
    );
  }, []);

  const activeModelName =
    conversationModels?.models.find((model) => model.id === activeModelId)
      ?.displayName ||
    activeModelId ||
    'Server default';

  const startSession = async (
    config: Parameters<typeof agentBuilderService.createSession>[0],
  ) => {
    const description = config.description?.trim() || '';
    if (!description) return;
    onBusyChange(true);
    try {
      const created = await agentBuilderService.createSession({
        ...config,
        description,
        ...(chosenModelId ? { modelId: chosenModelId } : {}),
      });
      setSessionId(created.sessionId);
      setSessionReadOnly(false);
      setAuthoringStep(created.authoring_step ?? null);
      setIntakeDescription(created.description || description);
      setActiveSession(await agentBuilderService.getSession(created.sessionId));
      setActiveModelId(created.selectedModelId || chosenModelId || '');
      setSessionTurns([]);
      setChatError(null);
      onOpen();
      await onRefreshWorkspace();
      if (!created.authoring_step) {
        await streamAuthoringTurn(
          created.sessionId,
          `Persona description: ${description}\n\nUse this description to begin authoring the persona. Include a meaningful, non-empty description in the saved persona definition.`,
        );
      }
      return true;
    } catch (error) {
      onNotify(
        'error',
        error instanceof Error
          ? error.message
          : 'Unable to start authoring session.',
      );
    } finally {
      onBusyChange(false);
    }
  };

  const resumeSession = async (session: AuthoringSession) => {
    onBusyChange(true);
    try {
      const metadata = await agentBuilderService.getSession(session.session_id);
      setAuthoringStep(metadata.authoring_step ?? null);
      setIntakeDescription(metadata.description || '');
      const resumed = await agentBuilderService.resumeSession(
        session.session_id,
      );
      setSessionId(resumed.session_id);
      setSessionReadOnly(!editableSession(resumed.status));
      setActiveSession({ ...metadata, status: resumed.status });
      setChatError(null);
      setChatInput('');
      setActiveModelId(
        resumed.selected_model_id ||
          metadata.selected_model_id ||
          metadata.selectedModelId ||
          '',
      );
      setSessionTurns(resumed.conversation ?? []);
      onOpen();
    } catch (error) {
      onNotify(
        'error',
        error instanceof Error ? error.message : 'Unable to resume session.',
      );
    } finally {
      onBusyChange(false);
    }
  };

  const viewSessionHistory = async (session: AuthoringSession) => {
    onBusyChange(true);
    try {
      const metadata = await agentBuilderService.getSession(session.session_id);
      const history = await agentBuilderService.getSessionMessages(
        session.session_id,
      );
      setSessionId(session.session_id);
      setSessionReadOnly(!editableSession(metadata.status));
      setActiveSession(metadata);
      setAuthoringStep(metadata.authoring_step ?? null);
      setIntakeDescription(metadata.description || '');
      setChatError(null);
      setChatInput('');
      setActiveModelId(
        metadata.selected_model_id ||
          metadata.selectedModelId ||
          metadata.model_id ||
          metadata.modelId ||
          '',
      );
      setSessionTurns(history.messages ?? []);
      onOpen();
    } catch (error) {
      onNotify(
        'error',
        error instanceof Error
          ? error.message
          : 'Unable to load session history.',
      );
    } finally {
      onBusyChange(false);
    }
  };

  const sendAuthoringMessage = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!sessionId || sessionReadOnly || chatBusy || !chatInput.trim()) return;
    const text = chatInput.trim();
    setChatInput('');
    await streamAuthoringTurn(sessionId, text);
  };

  const switchSessionModel = async (modelId: string) => {
    if (
      !sessionId ||
      !modelId ||
      modelId === activeModelId ||
      modelSwitchBusy ||
      chatBusy ||
      busy ||
      sessionReadOnly ||
      !editableSession(activeSession?.status ?? '')
    )
      return;

    setModelSwitchBusy(true);
    setChatError(null);
    try {
      const result = await agentBuilderService.updateSessionModel(
        sessionId,
        modelId,
      );
      const selectedModelId = result.selectedModelId || modelId;
      setActiveModelId(selectedModelId);
      setChosenModelId(selectedModelId);
      setActiveSession((previous) =>
        previous
          ? {
              ...previous,
              selected_model_id: selectedModelId,
              selectedModelId,
            }
          : previous,
      );
      onNotify(
        'success',
        result.message ||
          'Model updated. It will be used for the next message.',
      );
    } catch (error) {
      setChatError(
        error instanceof Error ? error.message : 'Unable to switch model.',
      );
    } finally {
      setModelSwitchBusy(false);
    }
  };

  const streamAuthoringTurn = async (
    targetSessionId: string,
    text: string,
    displayText = text,
  ) => {
    if (chatBusy) return;
    let receivedStep = false;
    setChatBusy(true);
    setChatError(null);
    setSessionTurns((previous) => [
      ...previous,
      { role: 'user', content: displayText },
      { role: 'assistant', content: '' },
    ]);
    try {
      if (
        activeSession?.session_id === targetSessionId &&
        activeSession.status === 'AWAITING_REVIEW'
      ) {
        await agentBuilderService.reviewSession(
          targetSessionId,
          'reject',
          text,
        );
        setActiveSession({ ...activeSession, status: 'IN_PROGRESS' });
      }
      await agentBuilderService.streamMessage(
        targetSessionId,
        text,
        (token) => {
          setSessionTurns((previous) => {
            const turns = [...previous];
            const last = turns[turns.length - 1];
            if (last?.role === 'assistant') {
              turns[turns.length - 1] = {
                ...last,
                content: last.content + token,
              };
            }
            return turns;
          });
        },
        (step) => {
          receivedStep = true;
          setAuthoringStep(step);
        },
      );
      await onRefreshWorkspace();
      try {
        const updated = await agentBuilderService.getSession(targetSessionId);
        setSessionReadOnly(!editableSession(updated.status));
        setActiveSession(updated);
        if (!receivedStep && updated.authoring_step !== undefined) {
          setAuthoringStep(updated.authoring_step);
        }
      } catch {
        // The response is already in the chat; status refresh can wait until the next visit.
      }
    } catch (error) {
      setChatError(
        error instanceof Error ? error.message : 'Authoring stream failed.',
      );
    } finally {
      setChatBusy(false);
    }
  };

  const acceptSession = (session: AuthoringSession) => {
    setActiveSession(session);
    setSessionReadOnly(!editableSession(session.status));
  };
  const closeSession = () => {
    setSessionId(null);
    setAuthoringStep(null);
    setChatError(null);
  };
  const abandonActiveSession = (id: string) => {
    if (sessionId !== id) return;
    setSessionId(null);
    setSessionTurns([]);
    setChatError(null);
  };
  return {
    state: {
      sessionId,
      sessionReadOnly,
      activeSession,
      conversationModels,
      modelsError,
      chosenModelId,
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
    },
    startSession,
    resumeSession,
    viewSessionHistory,
    sendAuthoringMessage,
    switchSessionModel,
    streamAuthoringTurn,
    acceptSession,
    closeSession,
    abandonActiveSession,
    changeInput: (text: string) => setChatInput(text),
    chooseModel: (modelId: string) => setChosenModelId(modelId),
    dismissError: () => setChatError(null),
    changeTheme: (theme: AuthoringTheme) => setAuthoringTheme(theme),
    resizeInput: (height: number | ((previous: number) => number)) =>
      setChatInputHeight(height),
  };
}
