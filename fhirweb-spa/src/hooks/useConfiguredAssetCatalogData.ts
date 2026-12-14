import { useCallback, useEffect, useState } from 'react';
import {
  AssetBusinessRule,
  ConfiguredAsset,
  ConfiguredAssetDetail,
  disableConfiguredAsset,
  getAssetBusinessRules,
  getConfiguredAsset,
  getConfiguredAssetWorkflow,
  listConfiguredAssets,
  WorkflowDefinition,
} from '../services/configuredAssetsService';

const messageFor = (error: unknown) =>
  error instanceof Error ? error.message : 'Unable to load configured assets.';

export function useConfiguredAssetCatalogData(
  selected: string | null,
  changeSetId: string | undefined,
  attempt: number,
) {
  const [assets, setAssets] = useState<ConfiguredAsset[]>([]);
  const [detail, setDetail] = useState<ConfiguredAssetDetail | null>(null);
  const [rules, setRules] = useState<AssetBusinessRule[]>([]);
  const [workflow, setWorkflow] = useState<WorkflowDefinition | null>(null);
  const [workflowError, setWorkflowError] = useState<string | null>(null);
  const [workflowLoading, setWorkflowLoading] = useState(false);
  const [rulesError, setRulesError] = useState<string | null>(null);
  const [loadedDetailKey, setLoadedDetailKey] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [assetActionError, setAssetActionError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setRulesError(null);
    setDetail(null);
    setRules([]);
    setWorkflow(null);
    setWorkflowError(null);
    setWorkflowLoading(false);

    const load = async () => {
      if (!selected) {
        const result = changeSetId
          ? await listConfiguredAssets(changeSetId)
          : await listConfiguredAssets();
        if (active) setAssets(result);
        return;
      }

      const [assetResult, rulesResult] = await Promise.allSettled([
        getConfiguredAsset(selected),
        getAssetBusinessRules(selected, changeSetId),
      ]);
      if (!active) return;
      if (assetResult.status === 'fulfilled') {
        setDetail(assetResult.value);
        setLoadedDetailKey(`${selected}:${changeSetId || ''}`);
      } else {
        throw assetResult.reason;
      }
      if (rulesResult.status === 'fulfilled') setRules(rulesResult.value);
      else setRulesError(messageFor(rulesResult.reason));

      if (!assetResult.value.workflowName) return;
      setWorkflowLoading(true);
      const workflowResult = await getConfiguredAssetWorkflow(selected).then(
        (value) => ({ status: 'fulfilled' as const, value }),
        (reason: unknown) => ({ status: 'rejected' as const, reason }),
      );
      if (!active) return;
      if (workflowResult.status === 'fulfilled') {
        setWorkflow(workflowResult.value);
        setWorkflowError(null);
      } else {
        setWorkflowError(messageFor(workflowResult.reason));
      }
      setWorkflowLoading(false);
    };

    void load()
      .catch((failure) => {
        if (active) setError(messageFor(failure));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selected, changeSetId, attempt]);

  const disableAsset = useCallback(async (resourceType: string) => {
    setAssetActionError(null);
    try {
      await disableConfiguredAsset(resourceType);
      setAssets((current) =>
        current.map((item) =>
          item.resourceType === resourceType
            ? { ...item, enabled: false }
            : item,
        ),
      );
    } catch (failure) {
      setAssetActionError(
        failure instanceof Error
          ? failure.message
          : 'Unable to disable this service asset.',
      );
      throw failure;
    }
  }, []);

  return {
    assets,
    detail,
    rules,
    workflow,
    workflowError,
    workflowLoading,
    rulesError,
    loadedDetailKey,
    loading,
    error,
    assetActionError,
    disableAsset,
  };
}
