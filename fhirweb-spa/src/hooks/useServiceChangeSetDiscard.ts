import { useState } from 'react';
import {
  changeSetAction,
  ChangeSetError,
  getServiceChangeSet,
  type ServiceChangeSet,
} from '../services/serviceChangeSetService';
import { changeSetTitle } from '../components/service-builder/changeSetModel';

export interface ServiceChangeSetDiscardTarget {
  id: string;
  name: string;
  etag: string;
}

interface Callbacks {
  isBusy: boolean;
  onBusy: (busy: boolean) => void;
  onError: (message: string) => void;
  onNotice: (message: string) => void;
  onRefresh: () => void;
  onClearSelection: () => void;
}

const conflictMessage =
  'Someone changed this onboarding set. Review the refreshed version before continuing.';

export function useServiceChangeSetDiscard(callbacks: Callbacks) {
  const [target, setTarget] = useState<ServiceChangeSetDiscardTarget | null>(
    null,
  );

  const prepare = async (
    item: ServiceChangeSet,
    sessionNames: Record<string, string>,
  ) => {
    if (callbacks.isBusy) return;
    callbacks.onBusy(true);
    callbacks.onError('');
    try {
      const result = await getServiceChangeSet(item.serviceChangeSetId);
      if (!result.etag)
        throw new Error(
          'This onboarding set has no ETag. Reload before continuing.',
        );
      if (!result.data.permissions?.canDiscard)
        throw new Error(
          'You do not have permission to discard this onboarding set.',
        );
      if (result.data.title !== item.title) {
        callbacks.onRefresh();
        throw new Error(
          'The onboarding set name changed. Review the refreshed set before discarding it.',
        );
      }
      setTarget({
        id: item.serviceChangeSetId,
        name: changeSetTitle(item.title, sessionNames, item.items),
        etag: result.etag,
      });
    } catch (failure) {
      callbacks.onError(
        failure instanceof Error
          ? failure.message
          : 'Unable to load onboarding set.',
      );
    } finally {
      callbacks.onBusy(false);
    }
  };

  const discard = async () => {
    if (!target || callbacks.isBusy) return;
    callbacks.onBusy(true);
    callbacks.onError('');
    callbacks.onNotice('');
    try {
      await changeSetAction(target.id, 'discard', target.etag);
      setTarget(null);
      callbacks.onClearSelection();
      callbacks.onNotice(
        'Onboarding set discarded. Its record remains available for history.',
      );
      callbacks.onRefresh();
    } catch (failure) {
      setTarget(null);
      if (failure instanceof ChangeSetError && failure.status === 412) {
        callbacks.onError(conflictMessage);
        callbacks.onRefresh();
      } else {
        callbacks.onError(
          failure instanceof Error
            ? failure.message
            : 'Unable to discard the onboarding set.',
        );
      }
    } finally {
      callbacks.onBusy(false);
    }
  };

  return {
    target,
    prepare,
    discard,
    cancel: () => setTarget(null),
  };
}
