import React from 'react';
import { useGetResourceByIdQuery } from '../../services/fhir/client';
import type { MedSubTab,TabId } from './RecordsQuery';
import type { HybridSearchResult } from './RecordsSearchTypes';
import { fmt } from './ResourceDisplay';

export const SEARCH_TYPE_LABELS: Record<string, string> = {
  Observation: 'Observations',
  Condition: 'Conditions',
  Encounter: 'Encounters',
  MedicationRequest: 'Medication requests',
  MedicationDispense: 'Medication dispenses',
  MedicationStatement: 'Medication statements',
  DiagnosticReport: 'Reports',
  ServiceRequest: 'Orders',
  Procedure: 'Procedures',
  CarePlan: 'Care plans',
};

export const groupSearchResults = (results: HybridSearchResult[]) => {
  const groups = new Map<string, HybridSearchResult[]>();
  results.forEach((result) => {
    const bucket = groups.get(result.resourceType) ?? [];
    bucket.push(result);
    groups.set(result.resourceType, bucket);
  });
  return Array.from(groups.entries());
};

export const SearchResultCard: React.FC<{
  result: HybridSearchResult;
  onNavigate?: (tab: TabId, resourceId: string, medSubTab?: MedSubTab) => void;
}> = ({ result, onNavigate }) => {
  const { data: resource, isLoading } = useGetResourceByIdQuery({
    resourceType: result.resourceType,
    id: result.resourceId,
  });

  if (isLoading)
    return <div className="animate-pulse h-7 bg-gray-100 rounded" />;
  if (!resource) return null;

  const r = resource as any;

  const getSummary = (): string => {
    switch (result.resourceType) {
      case 'Encounter':
        return [
          r.type?.[0]?.text || r.class?.[0]?.coding?.[0]?.display || 'Visit',
          r.reason?.[0]?.value?.[0]?.concept?.text,
        ]
          .filter(Boolean)
          .join(' — ');
      case 'Condition':
        return `${r.code?.coding?.[0]?.display || r.code?.text || '—'} (${r.clinicalStatus?.coding?.[0]?.code || r.status || '—'})`;
      case 'MedicationRequest':
        return (
          [
            r.medication?.concept?.text ||
              r.medication?.concept?.coding?.[0]?.display,
            r.dosageInstruction?.[0]?.text,
          ]
            .filter(Boolean)
            .join(' · ') || '—'
        );
      case 'MedicationDispense':
        return `${r.medication?.concept?.text || r.medication?.concept?.coding?.[0]?.display || '—'} — dispensed`;
      case 'MedicationStatement':
        return (
          r.medication?.concept?.text ||
          r.medication?.concept?.coding?.[0]?.display ||
          '—'
        );
      case 'DiagnosticReport':
        return r.code?.text || r.code?.coding?.[0]?.display || '—';
      case 'Observation':
        return `${r.code?.coding?.[0]?.display || r.code?.text || '—'}: ${r.valueQuantity ? `${r.valueQuantity.value} ${r.valueQuantity.unit}` : r.valueString || (r.component?.length ? `${r.component.length} components` : '—')}`;
      case 'Procedure':
        return r.code?.coding?.[0]?.display || r.code?.text || '—';
      case 'CarePlan':
        return r.title || r.category?.[0]?.coding?.[0]?.display || 'Care Plan';
      default:
        return `${result.resourceType}/${result.resourceId}`;
    }
  };

  const getDate = (): string =>
    r.authoredOn ||
    r.effectiveDateTime ||
    r.issued ||
    r.actualPeriod?.start ||
    r.period?.start ||
    r.performedDateTime ||
    r.occurrenceDateTime ||
    r.onsetDateTime ||
    r.dateAsserted ||
    '';

  const getNavTarget = (): { tab: TabId; medSubTab?: MedSubTab } | null => {
    const r2 = resource as any;
    switch (result.resourceType) {
      case 'Encounter':
        return { tab: 'encounter' };
      case 'Observation':
        return { tab: 'observation' };
      case 'ServiceRequest':
        return { tab: 'orders' };
      case 'DiagnosticReport': {
        const isRad = r2?.category?.some((c: any) =>
          c.coding?.some(
            (cd: any) =>
              cd.code === 'RAD' ||
              cd.code === '4261000179101' ||
              cd.display?.toLowerCase().includes('rad') ||
              cd.display?.toLowerCase().includes('imaging'),
          ),
        );
        return { tab: isRad ? 'rad-report' : 'lab-results' };
      }
      case 'MedicationRequest':
        return { tab: 'medication', medSubTab: 'request' };
      case 'MedicationDispense':
        return { tab: 'medication', medSubTab: 'dispense' };
      case 'MedicationStatement':
        return { tab: 'medication', medSubTab: 'statement' };
      case 'Procedure':
        return { tab: 'procedure' };
      case 'CarePlan':
        return { tab: 'careplan' };
      case 'Condition':
        return { tab: 'condition' };
      default:
        return null;
    }
  };

  const navTarget = resource ? getNavTarget() : null;
  const clickable = Boolean(navTarget && onNavigate);

  return (
    <button
      type="button"
      disabled={!clickable}
      className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm transition-colors enabled:hover:bg-blue-50 disabled:cursor-default"
      title={`Matched by ${result.sources.join(' + ')} · relevance ${(result.score * 100).toFixed(0)}%`}
      onClick={() =>
        navTarget &&
        onNavigate?.(navTarget.tab, result.resourceId, navTarget.medSubTab)
      }
    >
      <span className="min-w-0 flex-1 truncate text-gray-800">
        {getSummary()}
      </span>
      {getDate() && (
        <span className="shrink-0 whitespace-nowrap text-xs text-gray-400">
          {fmt(getDate())}
        </span>
      )}
      {clickable && (
        <span className="shrink-0 text-xs text-blue-500" aria-hidden="true">
          ›
        </span>
      )}
    </button>
  );
};

// ─── Main Page ────────────────────────────────────────────────────────────────

