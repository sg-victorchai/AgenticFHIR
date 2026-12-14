import { useEffect, useMemo, useState } from 'react';
import {
  CapabilityResource,
  DataAssetDetails,
  getDataAssetDefinitionUrls,
  getDataAssetDetails,
  listDataAssets,
} from '../services/fhir/dataAssetsService';

export function useDataAssetsCatalog(selected: CapabilityResource | null) {
  const [resources, setResources] = useState<CapabilityResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [details, setDetails] = useState<DataAssetDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [definitionUrls, setDefinitionUrls] = useState<Record<
    string,
    string | undefined
  > | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void listDataAssets().then(
      (items) => {
        if (!active) return;
        setResources(items);
        setLoadError(null);
        setLoading(false);
      },
      (error: unknown) => {
        if (!active) return;
        setLoadError(
          error instanceof Error
            ? error.message
            : 'Unable to load FHIR service assets.',
        );
        setLoading(false);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selected) {
      setDetails(null);
      setDetailsLoading(false);
      return;
    }
    let active = true;
    setDetails(null);
    setDetailsLoading(true);
    void getDataAssetDetails(selected).then(
      (result) => {
        if (!active) return;
        setDetails(result);
        setDetailsLoading(false);
      },
      () => {
        if (!active) return;
        setDetailsLoading(false);
      },
    );
    return () => {
      active = false;
    };
  }, [selected]);

  const catalogResources = useMemo(
    () =>
      resources.filter(
        (resource) =>
          ![
            'StructureDefinition',
            'SearchParameter',
            'OperationDefinition',
          ].includes(resource.type),
      ),
    [resources],
  );

  useEffect(() => {
    let active = true;
    if (!catalogResources.length) return;
    setDefinitionUrls(null);
    void getDataAssetDefinitionUrls(
      catalogResources.map((resource) => resource.type),
    )
      .then((urls) => {
        if (active) setDefinitionUrls(urls);
      })
      .catch(() => {
        if (active) setDefinitionUrls({});
      });
    return () => {
      active = false;
    };
  }, [catalogResources]);

  return {
    resources,
    loading,
    loadError,
    details,
    detailsLoading,
    definitionUrls,
  };
}
