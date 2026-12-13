import {
  ChangeSetError,
  markChangeSetStage,
  removeChangeSetItem,
  setChangeSetItemScope,
} from '../services/serviceChangeSetService';

type StageStatus = 'DONE' | 'SKIPPED' | 'IN_PROGRESS';
type ItemScope = 'TENANT' | 'ALL_TENANTS';

interface Callbacks {
  onBusy: (busy: boolean) => void;
  onError: (message: string) => void;
  onNotice: (message: string) => void;
  onRefresh: () => void;
}

const conflictMessage =
  'Someone changed this onboarding set. Review the refreshed version before continuing.';

export default function useServiceChangeSetItemActions(callbacks: Callbacks) {
  const markStage = async (
    id: string,
    stage: number,
    status: StageStatus,
    summary?: string,
  ) => {
    callbacks.onBusy(true);
    callbacks.onError('');
    callbacks.onNotice('');
    try {
      await markChangeSetStage(id, stage, status, summary);
      callbacks.onRefresh();
    } catch (failure) {
      callbacks.onError(
        failure instanceof Error ? failure.message : 'Unable to update stage.',
      );
    } finally {
      callbacks.onBusy(false);
    }
  };

  const removeItem = async (
    id: string,
    type: string,
    key: string,
    etag: string | null,
  ) => {
    if (!etag) return;
    callbacks.onBusy(true);
    callbacks.onError('');
    callbacks.onNotice('');
    try {
      await removeChangeSetItem(id, type, key, etag);
      callbacks.onNotice('Item removed from the onboarding set.');
      callbacks.onRefresh();
    } catch (failure) {
      if (failure instanceof ChangeSetError && failure.status === 412) {
        callbacks.onError(conflictMessage);
        callbacks.onRefresh();
      } else {
        callbacks.onError(
          failure instanceof Error
            ? failure.message
            : 'Unable to remove the item.',
        );
      }
    } finally {
      callbacks.onBusy(false);
    }
  };

  const setItemScope = async (
    id: string,
    type: string,
    key: string,
    etag: string | null,
    scope: ItemScope,
  ) => {
    if (!etag) return;
    callbacks.onBusy(true);
    callbacks.onError('');
    callbacks.onNotice('');
    try {
      await setChangeSetItemScope(id, type, key, etag, scope);
      callbacks.onRefresh();
    } catch (failure) {
      if (failure instanceof ChangeSetError && failure.status === 412) {
        callbacks.onError(conflictMessage);
        callbacks.onRefresh();
      } else {
        callbacks.onError(
          failure instanceof Error
            ? failure.message
            : 'Unable to change item scope.',
        );
      }
    } finally {
      callbacks.onBusy(false);
    }
  };

  return { markStage, removeItem, setItemScope };
}
