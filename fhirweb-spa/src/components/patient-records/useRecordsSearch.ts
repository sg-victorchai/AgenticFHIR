import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { getAuthenticatedHeaders } from '../../services/auth/oidc';
import { extractOperationOutcomeText } from '../../utils/fhirError';
import { getResourceTypesFromQuery } from './RecordsQuery';
import type { HybridSearchResponse } from './RecordsSearchTypes';

export function useRecordsSearch({
  patientId,
  baseUrl,
  apiKey,
}: {
  patientId?: string;
  baseUrl: string;
  apiKey?: string;
}) {
  const [visible, setVisible] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<HybridSearchResponse | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultsVisible, setResultsVisible] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    const trimmedQuery = query.trim();
    if (trimmedQuery.length < 3) return;
    setIsSearching(true);
    setError(null);
    setResultsVisible(true);
    try {
      const resourceTypes = getResourceTypesFromQuery(trimmedQuery);
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (apiKey) headers['x-api-key'] = apiKey;
      const authenticatedHeaders = await getAuthenticatedHeaders(headers);
      const response = await fetch(`${baseUrl}/api/ai/hybrid-search`, {
        method: 'POST',
        headers: authenticatedHeaders,
        body: JSON.stringify({
          query: trimmedQuery,
          scope: 'PATIENT',
          patientId: patientId!,
          resourceTypes,
          structuredFilters: { subject: `Patient/${patientId}` },
          limit: 10,
          explain: true,
        }),
      });
      if (!response.ok) {
        const errorPayload = await response
          .clone()
          .json()
          .catch(() => null);
        throw new Error(
          extractOperationOutcomeText(errorPayload) ||
            `Search failed (${response.status})`,
        );
      }
      setResults(await response.json());
    } catch (searchError: unknown) {
      setError(
        searchError instanceof Error
          ? searchError.message
          : 'Search failed. Please try again.',
      );
    } finally {
      setIsSearching(false);
    }
  };

  const clear = () => {
    setQuery('');
    setResults(null);
    setError(null);
    setResultsVisible(false);
  };
  const toggle = () => {
    clear();
    setVisible((previous) => !previous);
  };
  const revealResults = () => {
    if (results || error) setResultsVisible(true);
  };
  const closeResults = () => setResultsVisible(false);

  useEffect(() => {
    if (!resultsVisible) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (!boxRef.current?.contains(event.target as Node))
        setResultsVisible(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setResultsVisible(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [resultsVisible]);

  return {
    visible,
    query,
    results,
    isSearching,
    error,
    resultsVisible,
    boxRef,
    inputRef,
    submit,
    editQuery: (value: string) => setQuery(value),
    clear,
    toggle,
    revealResults,
    closeResults,
  };
}

export type RecordsSearchController = ReturnType<typeof useRecordsSearch>;
