import React from 'react';
import type { ResponseType } from '../../types/agent';
import { MarkdownMessageContent } from './AgentResponseMarkdown';

export interface AgentResponseContentProps {
  text: string;
  onResourceLink: (resourceType: string, resourceId: string) => void;
}

export const detectResponseType = (text: string): ResponseType => {
  if (!text) return 'text';

  const trimmed = text.trim();

  if (
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'))
  ) {
    try {
      JSON.parse(trimmed);
      return 'json';
    } catch {
      // Not valid JSON
    }
  }

  if (/^#+\s|__|\*\*|\*|^\-\s|^\d+\./m.test(trimmed)) {
    return 'markdown';
  }

  if (/^\|.*\|$/m.test(trimmed)) {
    return 'table';
  }

  if (/^(error|error:|failed|exception)/i.test(trimmed)) {
    return 'error';
  }

  return 'text';
};

export const AgentResponseContent: React.FC<AgentResponseContentProps> = ({
  text,
  onResourceLink,
}) => {
  switch (detectResponseType(text)) {
    case 'json':
      return <JsonResponseRenderer text={text} />;
    case 'markdown':
      return (
        <MarkdownResponseRenderer text={text} onResourceLink={onResourceLink} />
      );
    case 'table':
      return <TableResponseRenderer text={text} />;
    case 'error':
      return (
        <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">
          {text}
        </div>
      );
    case 'text':
    default:
      return <PlainTextResponseRenderer text={text} />;
  }
};

const PlainTextResponseRenderer: React.FC<{ text: string }> = ({ text }) => (
  <p className="text-sm text-gray-800 whitespace-pre-wrap leading-relaxed">
    {text}
  </p>
);

const JsonResponseRenderer: React.FC<{ text: string }> = ({ text }) => {
  try {
    const data = JSON.parse(text);

    if (Array.isArray(data) && data.length > 0 && typeof data[0] === 'object') {
      return <JsonTableRenderer data={data} />;
    }

    if (typeof data === 'object' && !Array.isArray(data)) {
      return <JsonObjectRenderer data={data} />;
    }

    return (
      <pre className="text-xs bg-gray-50 border border-gray-200 rounded p-2 overflow-auto">
        {JSON.stringify(data, null, 2)}
      </pre>
    );
  } catch {
    return <PlainTextResponseRenderer text={text} />;
  }
};

const JsonTableRenderer: React.FC<{ data: any[] }> = ({ data }) => {
  if (!data.length) return <p className="text-xs text-gray-500">Empty data</p>;

  const columns = Object.keys(data[0]);

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-xs border border-gray-200">
        <thead className="bg-gray-100 border-b border-gray-200">
          <tr>
            {columns.map((col) => (
              <th
                key={col}
                className="px-3 py-2 text-left font-medium text-gray-700"
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row, rowIdx) => (
            <tr
              key={rowIdx}
              className={rowIdx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}
            >
              {columns.map((col) => (
                <td
                  key={`${rowIdx}-${col}`}
                  className="px-3 py-2 text-gray-700"
                >
                  {String(row[col] ?? '—')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const JsonObjectRenderer: React.FC<{ data: Record<string, any> }> = ({
  data,
}) => (
  <div className="space-y-2">
    {Object.entries(data).map(([key, value]) => (
      <div key={key} className="flex gap-2">
        <span className="font-medium text-gray-700 min-w-[130px]">{key}:</span>
        <span className="text-gray-800">
          {typeof value === 'object'
            ? JSON.stringify(value)
            : String(value ?? '—')}
        </span>
      </div>
    ))}
  </div>
);

const MarkdownResponseRenderer: React.FC<AgentResponseContentProps> = ({
  text,
  onResourceLink,
}) => (
  <div className="prose prose-sm max-w-none">
    <MarkdownMessageContent text={text} onResourceLink={onResourceLink} />
  </div>
);

const TableResponseRenderer: React.FC<{ text: string }> = ({ text }) => (
  <div className="overflow-x-auto">
    <pre className="text-xs bg-gray-50 border border-gray-200 rounded p-2">
      {text}
    </pre>
  </div>
);

export default AgentResponseContent;
