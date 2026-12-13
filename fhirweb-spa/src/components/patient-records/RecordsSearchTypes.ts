import type { MedSubTab, TabId } from './RecordsQuery';

export interface HybridSearchResult {
  resourceType: string;
  resourceId: string;
  score: number;
  sources: string[];
  contributions: Record<string, number>;
}

export interface HybridSearchResponse {
  query: string;
  totalResults: number;
  results: HybridSearchResult[];
}

export type NavigateToRecord = (
  tab: TabId,
  resourceId: string,
  subTab?: MedSubTab,
) => void;
