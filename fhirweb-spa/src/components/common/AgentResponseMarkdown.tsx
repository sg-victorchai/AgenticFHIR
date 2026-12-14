import React from 'react';

const FHIR_RESOURCE_TYPES = [
  'Patient',
  'Encounter',
  'Condition',
  'Observation',
  'DiagnosticReport',
  'MedicationRequest',
  'MedicationDispense',
  'MedicationStatement',
  'Procedure',
  'CarePlan',
  'ServiceRequest',
  'AllergyIntolerance',
  'ImmunizationRecommendation',
  'Immunization',
  'FamilyMemberHistory',
  'Appointment',
  'DocumentReference',
  'CareTeam',
];
const TYPE_ALTERNATION = FHIR_RESOURCE_TYPES.join('|');
const UUID_SOURCE =
  '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';
const UUID_PATTERN = new RegExp(`^${UUID_SOURCE}$`);
const TYPED_REFERENCE_PATTERN = new RegExp(
  `^(${TYPE_ALTERNATION})/(${UUID_SOURCE})$`,
);
const LAST_TYPE_PATTERN = new RegExp(`\\b(${TYPE_ALTERNATION})\\b`, 'g');

const findPrecedingResourceType = (text: string): string | null => {
  let found: string | null = null;
  for (const match of text.matchAll(LAST_TYPE_PATTERN)) found = match[1];
  return found;
};

const ResourceLink: React.FC<{
  resourceType: string;
  resourceId: string;
  label: string;
  onResourceLink?: (resourceType: string, resourceId: string) => void;
}> = ({ resourceType, resourceId, label, onResourceLink }) => {
  if (!onResourceLink) {
    return <code className="rounded bg-gray-100 px-1 text-xs">{label}</code>;
  }
  return (
    <button
      type="button"
      onClick={() => onResourceLink(resourceType, resourceId)}
      className="rounded bg-blue-50 px-1 font-mono text-xs text-blue-700 underline decoration-blue-300 underline-offset-2 hover:bg-blue-100 hover:text-blue-900"
      title={`View ${resourceType}/${resourceId}`}
    >
      {label}
    </button>
  );
};

const renderInlineMarkdown = (
  text: string,
  keyPrefix: string,
  onResourceLink?: (resourceType: string, resourceId: string) => void,
): React.ReactNode[] => {
  const parts: React.ReactNode[] = [];
  const regex = new RegExp(
    `\\*\\*(.+?)\\*\\*|\`([^\`]+)\`|\\b(${TYPE_ALTERNATION})/(${UUID_SOURCE})|\\*(.+?)\\*`,
    'g',
  );
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let partIndex = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const key = `${keyPrefix}-${partIndex++}`;
    if (match[1] !== undefined) {
      parts.push(
        <strong key={key}>
          {renderInlineMarkdown(match[1], `${key}-b`, onResourceLink)}
        </strong>,
      );
    } else if (match[2] !== undefined) {
      const code = match[2].trim();
      const typed = code.match(TYPED_REFERENCE_PATTERN);
      const precedingType = UUID_PATTERN.test(code)
        ? findPrecedingResourceType(text.slice(0, match.index))
        : null;
      if (typed) {
        parts.push(
          <ResourceLink
            key={key}
            resourceType={typed[1]}
            resourceId={typed[2]}
            label={code}
            onResourceLink={onResourceLink}
          />,
        );
      } else if (precedingType) {
        parts.push(
          <ResourceLink
            key={key}
            resourceType={precedingType}
            resourceId={code}
            label={code}
            onResourceLink={onResourceLink}
          />,
        );
      } else {
        parts.push(
          <code key={key} className="rounded bg-gray-100 px-1 text-xs">
            {code}
          </code>,
        );
      }
    } else if (match[3] !== undefined) {
      parts.push(
        <ResourceLink
          key={key}
          resourceType={match[3]}
          resourceId={match[4]}
          label={`${match[3]}/${match[4]}`}
          onResourceLink={onResourceLink}
        />,
      );
    } else {
      parts.push(<em key={key}>{match[5]}</em>);
    }
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
};

const isTableSeparatorRow = (line: string): boolean =>
  /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test(line.trim());

const parseMarkdownTableRow = (line: string): string[] =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((cell) => cell.trim());

const renderMarkdownBlocks = (
  text: string,
  onResourceLink?: (resourceType: string, resourceId: string) => void,
): React.ReactNode[] => {
  const lines = text.split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let blockIndex = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (/^```/.test(trimmed)) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i].trim())) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      blocks.push(
        <div
          key={`block-${blockIndex++}`}
          className="overflow-x-auto rounded-lg border border-gray-700 bg-gray-900 p-3"
        >
          <pre className="whitespace-pre font-mono text-xs leading-relaxed text-gray-100">
            {codeLines.join('\n')}
          </pre>
        </div>,
      );
      continue;
    }

    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      blocks.push(
        <hr key={`block-${blockIndex++}`} className="my-1 border-gray-200" />,
      );
      i++;
      continue;
    }

    if (
      /^\|.*\|$/.test(trimmed) &&
      lines[i + 1] !== undefined &&
      isTableSeparatorRow(lines[i + 1])
    ) {
      const headerCells = parseMarkdownTableRow(line);
      const currentBlockIndex = blockIndex++;
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && /^\|.*\|$/.test(lines[i].trim())) {
        rows.push(parseMarkdownTableRow(lines[i]));
        i++;
      }
      blocks.push(
        <div key={`block-${currentBlockIndex}`} className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50">
              <tr>
                {headerCells.map((cell, idx) => (
                  <th
                    key={idx}
                    className="px-3 py-2 text-left font-semibold text-gray-700"
                  >
                    {renderInlineMarkdown(
                      cell,
                      `th-${currentBlockIndex}-${idx}`,
                      onResourceLink,
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((row, rowIdx) => (
                <tr key={rowIdx}>
                  {row.map((cell, cellIdx) => (
                    <td
                      key={cellIdx}
                      className="px-3 py-2 align-top text-gray-800"
                    >
                      {renderInlineMarkdown(
                        cell,
                        `td-${currentBlockIndex}-${rowIdx}-${cellIdx}`,
                        onResourceLink,
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    if (/^#{1,3}\s+/.test(line)) {
      const level = /^###/.test(line) ? 4 : /^##/.test(line) ? 3 : 2;
      const headingText = line.replace(/^#+\s+/, '');
      const currentBlockIndex = blockIndex++;
      const content = renderInlineMarkdown(
        headingText,
        `h-${currentBlockIndex}`,
        onResourceLink,
      );
      blocks.push(
        level === 4 ? (
          <h4
            key={`block-${currentBlockIndex}`}
            className="mt-2 font-bold text-gray-900"
          >
            {content}
          </h4>
        ) : level === 3 ? (
          <h3
            key={`block-${currentBlockIndex}`}
            className="mt-2 text-base font-bold text-gray-900"
          >
            {content}
          </h3>
        ) : (
          <h2
            key={`block-${currentBlockIndex}`}
            className="mt-2 text-lg font-bold text-gray-900"
          >
            {content}
          </h2>
        ),
      );
      i++;
      continue;
    }

    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*]\s+/, ''));
        i++;
      }
      const currentBlockIndex = blockIndex++;
      blocks.push(
        <ul
          key={`block-${currentBlockIndex}`}
          className="ml-5 list-disc space-y-1 text-gray-800"
        >
          {items.map((item, idx) => (
            <li key={idx}>
              {renderInlineMarkdown(
                item,
                `ul-${currentBlockIndex}-${idx}`,
                onResourceLink,
              )}
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i++;
      }
      const currentBlockIndex = blockIndex++;
      blocks.push(
        <ol
          key={`block-${currentBlockIndex}`}
          className="ml-5 list-decimal space-y-1 text-gray-800"
        >
          {items.map((item, idx) => (
            <li key={idx}>
              {renderInlineMarkdown(
                item,
                `ol-${currentBlockIndex}-${idx}`,
                onResourceLink,
              )}
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    if (!trimmed) {
      i++;
      continue;
    }

    const paraLines: string[] = [line];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^```/.test(lines[i].trim()) &&
      !/^\|.*\|$/.test(lines[i].trim()) &&
      !/^#{1,3}\s+/.test(lines[i]) &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !/^(-{3,}|\*{3,})$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    const currentBlockIndex = blockIndex++;
    blocks.push(
      <p
        key={`block-${currentBlockIndex}`}
        className="leading-relaxed text-gray-800"
      >
        {renderInlineMarkdown(
          paraLines.join(' '),
          `p-${currentBlockIndex}`,
          onResourceLink,
        )}
      </p>,
    );
  }

  return blocks;
};

export const MarkdownMessageContent: React.FC<{
  text: string;
  onResourceLink?: (resourceType: string, resourceId: string) => void;
}> = ({ text, onResourceLink }) => (
  <div className="space-y-3 text-sm leading-relaxed">
    {renderMarkdownBlocks(text, onResourceLink)}
  </div>
);
