import { useCallback, useRef } from 'react';
import type { MissionExecutionResult } from '../types/agent';

export function useMissionRecordRefresh(invalidateRecords: () => void) {
  const approvedWriteRef = useRef(false);

  const markApprovedWrite = useCallback(() => {
    approvedWriteRef.current = true;
  }, []);

  const refreshIfWritten = useCallback(
    (mission: MissionExecutionResult) => {
      const wroteRecords =
        (mission.outputs?.createdResourceIds?.length ?? 0) > 0 ||
        approvedWriteRef.current;
      approvedWriteRef.current = false;
      if (wroteRecords) invalidateRecords();
      return wroteRecords;
    },
    [invalidateRecords],
  );

  return { markApprovedWrite, refreshIfWritten };
}
