import React from 'react';
import { getOidcUser } from '../../services/auth/oidc';
import { useGetObservationsByIdsQuery } from '../../services/fhir/client';
import { fmt,getInterpretationBadge,getObservationSummaryValue,parseReference,StatusBadge } from './ResourceDisplay';

const AI_PROVENANCE_EXTENSION_URL =
  'http://fhir4java.org/StructureDefinition/ai-generation-provenance';

export const AiProvenancePanel: React.FC<{ resource: any }> = ({ resource }) => {
  const provenance = resource?.extension?.find(
    (extension: any) => extension.url === AI_PROVENANCE_EXTENSION_URL,
  );
  const [currentUser, setCurrentUser] = React.useState<{
    id?: string;
    login?: string;
  }>({});

  React.useEffect(() => {
    let active = true;
    void getOidcUser().then((user) => {
      if (!active || !user) return;
      setCurrentUser({
        id: user.profile.sub,
        login: String(
          user.profile.preferred_username ||
            user.profile.email ||
            user.profile.name ||
            '',
        ),
      });
    });
    return () => {
      active = false;
    };
  }, []);

  if (!provenance) return null;

  const values = (provenance.extension || []).reduce(
    (result: Record<string, unknown>, item: any) => {
      const valueKey = Object.keys(item).find((key) => key.startsWith('value'));
      if (valueKey) result[item.url] = item[valueKey];
      return result;
    },
    {},
  );

  const reviewerName = (value: unknown) =>
    value && currentUser.id === value && currentUser.login
      ? currentUser.login
      : value;

  const reviewBy = reviewerName(values.reviewedBy);
  const approvedBy = reviewerName(values.approvedBy);
  const reviewDetails = [values.reviewedAt, reviewBy]
    .filter(Boolean)
    .join(' · ');
  const approvalDetails = [values.approvedAt, approvedBy]
    .filter(Boolean)
    .join(' · ');
  const reviewSummary = [
    values.revision !== undefined ? `Revision ${values.revision}` : '',
    typeof values.confidence === 'number'
      ? `Confidence ${Math.round(values.confidence * 100)}%`
      : '',
    values.humanEdited === true
      ? 'Human edited'
      : values.humanEdited === false
        ? 'Not human edited'
        : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const rows = [
    ['Generated at', values.generatedAt],
    ['Mission ID', values.missionId],
    [
      'Persona',
      [values.personaId, values.personaVersion].filter(Boolean).join(' · '),
    ],
    ['Review details', reviewDetails],
    ['Approval details', approvalDetails],
    ['Review summary', reviewSummary],
  ].filter(
    ([, value]) => value !== undefined && value !== null && value !== '',
  );

  return (
    <div className="mt-3 w-full min-w-0 rounded-lg border-2 border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900">
      <p className="font-semibold">AI-generated resource provenance</p>
      <dl className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label} className="min-w-0 py-1">
            <dt className="font-medium text-red-800">{label}</dt>
            <dd
              className={`${label === 'Mission ID' ? 'break-all' : 'break-words'} min-w-0 text-red-900`}
            >
              {String(value)}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
};

// Review payload fields may arrive as strings, arrays or objects; React cannot render objects.

export const ObservationReferencedResources: React.FC<{ observation: any }> = ({
  observation,
}) => {
  const groupedReferences = React.useMemo(() => {
    const grouped = new Map<
      string,
      Array<{ ref: any; resourceId: string; resource?: any }>
    >();
    const containedById = new Map<string, any>(
      (observation.contained ?? [])
        .filter((c: any) => c?.id)
        .map((c: any) => [String(c.id), c]),
    );

    // Process both hasMember and derivedFrom
    const allRefs = [
      ...(observation.hasMember ?? []).map((r: any) => ({
        ...r,
        refType: 'hasMember',
      })),
      ...(observation.derivedFrom ?? []).map((r: any) => ({
        ...r,
        refType: 'derivedFrom',
      })),
    ];

    for (const ref of allRefs) {
      const rawReference = String(ref.reference ?? '');
      const parsed = parseReference(rawReference);
      const containedRefId = rawReference.startsWith('#')
        ? rawReference.slice(1)
        : '';
      const refId = parsed?.id ?? containedRefId;
      const contained = refId ? containedById.get(refId) : undefined;
      const resourceType = contained?.resourceType || parsed?.type || 'Unknown';
      const bucket = grouped.get(resourceType) ?? [];
      bucket.push({
        ref,
        resourceId: refId,
        resource: contained,
      });
      grouped.set(resourceType, bucket);
    }

    return grouped;
  }, [observation.contained, observation.hasMember, observation.derivedFrom]);

  const observationRefs = groupedReferences.get('Observation') ?? [];
  const questionnaireResponseRefs =
    groupedReferences.get('QuestionnaireResponse') ?? [];
  const otherReferenceTypes = Array.from(groupedReferences.keys()).filter(
    (type) => type !== 'Observation' && type !== 'QuestionnaireResponse',
  );

  // Fetch external observation references
  const observationIdsToFetch = React.useMemo(
    () =>
      observationRefs
        .filter((r) => !r.resource && r.resourceId)
        .map((r) => r.resourceId),
    [observationRefs],
  );

  const { data: referencedObservationsBundle } = useGetObservationsByIdsQuery(
    observationIdsToFetch,
    { skip: observationIdsToFetch.length === 0 },
  );

  const referencedObservationsById = React.useMemo(
    () =>
      new Map<string, any>(
        (referencedObservationsBundle?.entry ?? [])
          .map((e: any) => e.resource)
          .filter((r: any) => r?.resourceType === 'Observation' && r?.id)
          .map((r: any) => [String(r.id), r]),
      ),
    [referencedObservationsBundle],
  );

  const resolvedObservationResources = observationRefs
    .map((r) => r.resource || referencedObservationsById.get(r.resourceId))
    .filter(Boolean);

  if (
    !resolvedObservationResources.length &&
    !questionnaireResponseRefs.length &&
    !otherReferenceTypes.length
  )
    return null;

  return (
    <div className="space-y-3">
      {resolvedObservationResources.length ? (
        <div>
          <p className="font-medium mb-2">Referenced Observations:</p>
          <div className="overflow-auto border border-gray-200 rounded bg-white">
            <table className="min-w-full divide-y divide-gray-200 text-xs">
              <thead className="bg-gray-50">
                <tr>
                  {[
                    'Date',
                    'Code',
                    'Category',
                    'Value',
                    'Status',
                    'Last Updated',
                  ].map((h) => (
                    <th
                      key={h}
                      className="px-3 py-2 text-left font-medium text-gray-500 uppercase tracking-wider"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {resolvedObservationResources.map((r: any) => (
                  <tr key={r.id}>
                    <td className="px-3 py-2">
                      {fmt(r.effectiveDateTime || r.effectivePeriod?.start)}
                    </td>
                    <td className="px-3 py-2">
                      {r.code?.coding?.[0]?.display ||
                        r.code?.text ||
                        r.code?.coding?.[0]?.code ||
                        '—'}
                    </td>
                    <td className="px-3 py-2">
                      {r.category?.[0]?.coding?.[0]?.display ||
                        r.category?.[0]?.coding?.[0]?.code ||
                        '—'}
                    </td>
                    <td className="px-3 py-2">
                      {getObservationSummaryValue(r)}
                    </td>
                    <td className="px-3 py-2">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="px-3 py-2">{fmt(r.meta?.lastUpdated)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {questionnaireResponseRefs.length ? (
        <div>
          <p className="font-medium mb-2">
            Referenced Questionnaire Responses:
          </p>
          <div className="space-y-2">
            {questionnaireResponseRefs.map((r: any) =>
              r.resource ? (
                <div
                  key={r.resource.id}
                  className="border border-gray-200 rounded bg-white p-3"
                >
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <span className="font-medium">
                        {r.resource.questionnaire?.split('/')[1] || '—'}
                      </span>
                      <span className="text-gray-500 ml-2">
                        ({r.resource.id})
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      <div>
                        <StatusBadge status={r.resource.status} />
                      </div>
                      <div className="text-gray-500">
                        {fmt(r.resource.meta?.lastUpdated)}
                      </div>
                    </div>
                  </div>
                  {r.resource.item?.length ? (
                    <div className="mt-2 space-y-1 text-xs">
                      {r.resource.item.map((item: any, idx: number) => {
                        const answer = item.answer?.[0];
                        const answerValue = answer
                          ? answer.valueBoolean !== undefined
                            ? String(answer.valueBoolean)
                            : answer.valueInteger !== undefined
                              ? String(answer.valueInteger)
                              : answer.valueString ||
                                answer.valueDate ||
                                answer.valueDecimal ||
                                answer.valueCoding?.display ||
                                answer.valueCoding?.code ||
                                '—'
                          : '(no answer)';
                        return (
                          <div key={idx} className="text-gray-700">
                            <span className="font-medium">
                              {item.text || item.linkId || `Item ${idx + 1}`}
                            </span>
                            :{' '}
                            <span className="text-gray-600">{answerValue}</span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="text-xs text-gray-500 mt-2">
                      No items found.
                    </div>
                  )}
                </div>
              ) : null,
            )}
          </div>
        </div>
      ) : null}

      {otherReferenceTypes.map((resourceType) => (
        <div key={resourceType}>
          <p className="font-medium mb-2">Referenced {resourceType}s:</p>
          <div className="overflow-auto border border-gray-200 rounded bg-white">
            <table className="min-w-full divide-y divide-gray-200 text-xs">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-3 py-2 text-left font-medium text-gray-500 uppercase tracking-wider">
                    Reference
                  </th>
                  <th className="px-3 py-2 text-left font-medium text-gray-500 uppercase tracking-wider">
                    Display
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(groupedReferences.get(resourceType) ?? []).map((r, i) => (
                  <tr key={`${resourceType}-${r.resourceId || i}`}>
                    <td className="px-3 py-2">
                      {r.ref.reference ||
                        `${resourceType}/${r.resourceId}` ||
                        '—'}
                    </td>
                    <td className="px-3 py-2">
                      {r.resource?.code?.text ||
                        r.resource?.code?.coding?.[0]?.display ||
                        r.ref.display ||
                        '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
};

export const DiagnosticReportReferencedResources: React.FC<{ report: any }> = ({
  report,
}) => {
  const groupedReferences = React.useMemo(() => {
    const grouped = new Map<
      string,
      Array<{ ref: any; resourceId: string; resource?: any }>
    >();
    const containedById = new Map<string, any>(
      (report.contained ?? [])
        .filter((c: any) => c?.id)
        .map((c: any) => [String(c.id), c]),
    );

    for (const ref of report.result ?? []) {
      const rawReference = String(ref.reference ?? '');
      const parsed = parseReference(rawReference);
      const containedRefId = rawReference.startsWith('#')
        ? rawReference.slice(1)
        : '';
      const refId = parsed?.id ?? containedRefId;
      const contained = refId ? containedById.get(refId) : undefined;
      const resourceType = contained?.resourceType || parsed?.type || 'Unknown';
      const bucket = grouped.get(resourceType) ?? [];
      bucket.push({
        ref,
        resourceId: refId,
        resource: contained,
      });
      grouped.set(resourceType, bucket);
    }

    return grouped;
  }, [report.contained, report.result]);

  const observationRefs = groupedReferences.get('Observation') ?? [];
  const observationIdsToFetch = React.useMemo(
    () =>
      observationRefs
        .filter((r) => !r.resource && r.resourceId)
        .map((r) => r.resourceId),
    [observationRefs],
  );

  const { data: referencedObservationsBundle } = useGetObservationsByIdsQuery(
    observationIdsToFetch,
    { skip: observationIdsToFetch.length === 0 },
  );

  const referencedObservationsById = React.useMemo(
    () =>
      new Map<string, any>(
        (referencedObservationsBundle?.entry ?? [])
          .map((e: any) => e.resource)
          .filter((r: any) => r?.resourceType === 'Observation' && r?.id)
          .map((r: any) => [String(r.id), r]),
      ),
    [referencedObservationsBundle],
  );

  const resolvedObservationResources = observationRefs
    .map((r) => r.resource || referencedObservationsById.get(r.resourceId))
    .filter(Boolean);

  const otherReferenceTypes = Array.from(groupedReferences.keys()).filter(
    (type) => type !== 'Observation',
  );

  if (!observationRefs.length && !otherReferenceTypes.length) return null;

  return (
    <div className="space-y-3">
      {observationRefs.length ? (
        <div>
          <p className="font-medium mb-2">Included Observations:</p>
          {!resolvedObservationResources.length ? (
            <div className="text-xs text-gray-500">
              No observation details found.
            </div>
          ) : (
            <div className="border border-gray-200 rounded bg-white">
              {/* Mobile Card Layout */}
              <div className="md:hidden space-y-2 p-3">
                {resolvedObservationResources.map((obs: any) => {
                  const interpretation = getInterpretationBadge(obs);
                  return (
                    <div
                      key={obs.id}
                      className="border border-gray-300 rounded-lg p-3 bg-gray-50 hover:bg-gray-100 transition-colors"
                    >
                      <div className="flex justify-between items-start mb-2">
                        <div className="flex-1">
                          <div className="text-xs text-gray-500 mb-1">
                            {fmt(obs.effectiveDateTime)}
                          </div>
                          <div className="font-medium text-sm text-gray-900">
                            {obs.code?.coding?.[0]?.display ||
                              obs.code?.text ||
                              obs.code?.coding?.[0]?.code ||
                              '—'}
                          </div>
                        </div>
                        <div>
                          <StatusBadge status={obs.status} />
                        </div>
                      </div>
                      <div className="border-t border-gray-300 pt-2 mt-2">
                        <div className="mb-2">
                          <div className="text-xs font-medium text-gray-600 mb-1">
                            Value
                          </div>
                          <div className="text-sm font-semibold text-gray-900">
                            {getObservationSummaryValue(obs)}
                          </div>
                        </div>
                        {interpretation && (
                          <div>
                            <span
                              className={`inline-block text-xs font-medium px-2 py-1 rounded ${interpretation.bgColor}`}
                            >
                              {interpretation.text}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table Layout */}
              <div className="hidden md:block overflow-auto">
                <table className="min-w-full divide-y divide-gray-200 text-xs">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium text-gray-500 uppercase tracking-wider">
                        Date
                      </th>
                      <th className="px-3 py-2 text-left font-medium text-gray-500 uppercase tracking-wider">
                        Code
                      </th>
                      <th className="px-3 py-2 text-left font-medium text-gray-500 uppercase tracking-wider">
                        Value
                      </th>
                      <th className="px-3 py-2 text-left font-medium text-gray-500 uppercase tracking-wider">
                        Interpretation
                      </th>
                      <th className="px-3 py-2 text-left font-medium text-gray-500 uppercase tracking-wider">
                        Category
                      </th>
                      <th className="px-3 py-2 text-left font-medium text-gray-500 uppercase tracking-wider">
                        Status
                      </th>
                      <th className="px-3 py-2 text-left font-medium text-gray-500 uppercase tracking-wider">
                        Last Updated
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {resolvedObservationResources.map((obs: any) => {
                      const interpretation = getInterpretationBadge(obs);
                      return (
                        <tr key={obs.id}>
                          <td className="px-3 py-2">
                            {fmt(obs.effectiveDateTime)}
                          </td>
                          <td className="px-3 py-2">
                            {obs.code?.coding?.[0]?.display ||
                              obs.code?.text ||
                              obs.code?.coding?.[0]?.code ||
                              '—'}
                          </td>
                          <td className="px-3 py-2 font-medium">
                            {getObservationSummaryValue(obs)}
                          </td>
                          <td className="px-3 py-2">
                            {interpretation ? (
                              <span
                                className={`inline-block text-xs font-medium px-2 py-1 rounded ${interpretation.bgColor}`}
                              >
                                {interpretation.text}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="px-3 py-2">
                            {obs.category?.[0]?.coding?.[0]?.display ||
                              obs.category?.[0]?.coding?.[0]?.code ||
                              '—'}
                          </td>
                          <td className="px-3 py-2">
                            <StatusBadge status={obs.status} />
                          </td>
                          <td className="px-3 py-2">
                            {fmt(obs.meta?.lastUpdated)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : null}

      {otherReferenceTypes.map((resourceType) => (
        <div key={resourceType}>
          <p className="font-medium mb-2">Included {resourceType}s:</p>
          <div className="overflow-auto border border-gray-200 rounded bg-white">
            <table className="min-w-full divide-y divide-gray-200 text-xs">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-3 py-2 text-left font-medium text-gray-500 uppercase tracking-wider">
                    Reference
                  </th>
                  <th className="px-3 py-2 text-left font-medium text-gray-500 uppercase tracking-wider">
                    Display
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(groupedReferences.get(resourceType) ?? []).map((r, i) => (
                  <tr key={`${resourceType}-${r.resourceId || i}`}>
                    <td className="px-3 py-2">
                      {r.ref.reference ||
                        `${resourceType}/${r.resourceId}` ||
                        '—'}
                    </td>
                    <td className="px-3 py-2">
                      {r.resource?.code?.text ||
                        r.resource?.code?.coding?.[0]?.display ||
                        r.ref.display ||
                        '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
};

// ─── Sort & Filter UI components ─────────────────────────────────────────────

// ─── Search Result Card ───────────────────────────────────────────────────────

