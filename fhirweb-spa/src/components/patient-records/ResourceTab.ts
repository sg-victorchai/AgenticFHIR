import type { Resource } from 'fhir/r5';
import type { MedSubTab } from './RecordsQuery';

export interface ResourceTabData<ResourceType extends Resource> {
  resources: ResourceType[];
  pagination?: {
    total?: number;
    link?: Array<{ relation: string; url: string }>;
  };
  loading: boolean;
  error?: unknown;
}

export interface ResourceTabView {
  currentPage: number;
  sortDir: 'asc' | 'desc';
  showFilter: boolean;
  filterValues: Record<string, string>;
  expandedId: string | null;
  highlightId: string | null;
}

export type ResourceTabIntent =
  | { type: 'page'; page: number }
  | { type: 'sort' }
  | { type: 'filter'; values: Record<string, string> }
  | { type: 'expand'; id: string }
  | { type: 'medication'; subTab: MedSubTab };

export interface ResourceTabProps<ResourceType extends Resource> {
  data: ResourceTabData<ResourceType>;
  view: ResourceTabView;
  onIntent: (intent: ResourceTabIntent) => void;
}
