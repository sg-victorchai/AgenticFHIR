import {
  changeSetAction,
  ChangeSetError,
} from '../services/serviceChangeSetService';

export type ServiceChangeSetReviewAction =
  | 'promote'
  | 'submit'
  | 'approve'
  | 'reject'
  | 'retract';

interface ReviewNotes {
  note?: string;
  items?: string[];
  elementRef?: string;
}

interface Callbacks {
  onBusy: (busy: boolean) => void;
  onError: (message: string) => void;
  onNotice: (message: string) => void;
  onRefresh: () => void;
  onSuccess: () => void;
  onConflict: () => void;
}

export default function useServiceChangeSetReviewActions(
  callbacks: Callbacks,
) {
  return async (
    id: string,
    action: ServiceChangeSetReviewAction,
    etag: string | null,
    review: ReviewNotes = {},
  ) => {
    if (!etag) {
      callbacks.onError(
        'This onboarding set has no ETag. Reload before continuing.',
      );
      return;
    }

    const note = review.note?.trim() || '';
    if (action === 'reject' && !note) return;

    callbacks.onBusy(true);
    callbacks.onError('');
    callbacks.onNotice('');
    try {
      await changeSetAction(
        id,
        action,
        etag,
        action === 'reject'
          ? {
              note,
              ...(review.items?.length ? { items: review.items } : {}),
              ...(review.elementRef?.trim()
                ? { elementRef: review.elementRef.trim() }
                : {}),
            }
          : undefined,
      );
      callbacks.onNotice(
        `Onboarding set ${action === 'submit' ? 'submitted for review' : action === 'reject' ? 'returned to draft with a change request' : action === 'retract' ? 'retracted and returned to draft' : `${action} completed`}.`,
      );
      callbacks.onSuccess();
      callbacks.onRefresh();
    } catch (failure) {
      if (failure instanceof ChangeSetError && failure.status === 412) {
        callbacks.onConflict();
        callbacks.onError(
          'Someone changed this onboarding set. Review the refreshed version before continuing.',
        );
        callbacks.onRefresh();
      } else if (failure instanceof ChangeSetError)
        callbacks.onError(
          [
            failure.message,
            ...failure.problems.map((problem) =>
              [problem.item, problem.path, problem.message]
                .filter(Boolean)
                .join(': '),
            ),
          ].join('\n'),
        );
      else
        callbacks.onError(
          failure instanceof Error
            ? failure.message
            : 'Unable to update the onboarding set.',
        );
    } finally {
      callbacks.onBusy(false);
    }
  };
}