import { useState } from 'react';
import {
  CapabilitySearchParameter,
  StructureDefinitionData,
  StructureDefinitionElement,
} from '../../services/fhir/dataAssetsService';

export interface StructureTreeNode {
  key: string;
  name: string;
  element?: StructureDefinitionElement;
  children: StructureTreeNode[];
}

export const buildStructureTree = (
  definition: StructureDefinitionData | undefined,
  resourceType: string,
): StructureTreeNode => {
  const elements =
    definition?.snapshot?.element ?? definition?.differential?.element ?? [];
  const rootName = definition?.type || resourceType;
  const root: StructureTreeNode = {
    key: rootName,
    name: rootName,
    element: elements.find((element) => element.path === rootName),
    children: [],
  };

  elements.forEach((element) => {
    const segments = element.path.split('.').slice(1);
    if (!segments.length) return;
    let parent = root;
    segments.forEach((segment, index) => {
      const isLeaf = index === segments.length - 1;
      const slice = isLeaf ? element.sliceName : undefined;
      const key = `${parent.key}.${segment}${slice ? `:${slice}` : ''}`;
      let child = parent.children.find((item) => item.key === key);
      if (!child) {
        child = {
          key,
          name: slice ? `${segment} (${slice})` : segment,
          children: [],
        };
        parent.children.push(child);
      }
      if (isLeaf) child.element = element;
      parent = child;
    });
  });

  return root;
};

interface StructureTreeRow {
  node: StructureTreeNode;
  depth: number;
  ancestorContinuations: boolean[];
  isLastSibling: boolean;
}

const collectVisibleStructureRows = (
  node: StructureTreeNode,
  expanded: Set<string>,
  depth = 0,
  ancestorContinuations: boolean[] = [],
  isLastSibling = true,
): StructureTreeRow[] => [
  { node, depth, ancestorContinuations, isLastSibling },
  ...(expanded.has(node.key)
    ? node.children.flatMap((child, index) =>
        collectVisibleStructureRows(
          child,
          expanded,
          depth + 1,
          depth === 0
            ? ancestorContinuations
            : [...ancestorContinuations, !isLastSibling],
          index === node.children.length - 1,
        ),
      )
    : []),
];

const collectStructureKeys = (node: StructureTreeNode): string[] => [
  node.key,
  ...node.children.flatMap(collectStructureKeys),
];

export function StructureDefinitionTable({
  tree,
}: {
  tree: StructureTreeNode;
}) {
  const [expanded, setExpanded] = useState(
    () => new Set(collectStructureKeys(tree)),
  );
  const rows = collectVisibleStructureRows(tree, expanded);

  const toggle = (key: string) => {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <div className="max-h-[60vh] overflow-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full min-w-[940px] table-fixed border-collapse text-left text-sm">
        <colgroup>
          <col style={{ width: '17%' }} />
          <col style={{ width: '9%' }} />
          <col style={{ width: '7%' }} />
          <col style={{ width: '17%' }} />
          <col style={{ width: '50%' }} />
        </colgroup>
        <thead className="sticky top-0 z-10 bg-white text-xs font-semibold text-sky-700 shadow-[0_1px_0_#e2e8f0]">
          <tr>
            <th className="px-2 py-1.5">Name</th>
            <th className="px-2 py-1.5">Flags</th>
            <th className="px-2 py-1.5">Card.</th>
            <th className="px-2 py-1.5">Type</th>
            <th className="px-2 py-1.5">Description &amp; Constraints</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row) => {
            const { node, depth, ancestorContinuations, isLastSibling } = row;
            const element = node.element;
            const hasChildren = node.children.length > 0;
            const flags = [
              ...(element?.isSummary ? ['Σ'] : []),
              ...(element?.mustSupport ? ['Must support'] : []),
              ...(element?.isModifier ? ['Modifier'] : []),
            ];

            return (
              <tr key={node.key} className="align-top even:bg-slate-50/70">
                <td className="relative px-2 py-1.5">
                  <div
                    className="pointer-events-none absolute inset-y-0 left-3 z-0"
                    aria-hidden="true"
                  >
                    {ancestorContinuations.map(
                      (continues, index) =>
                        continues && (
                          <span
                            key={`ancestor-${index}`}
                            className="absolute inset-y-0 border-l border-dotted border-slate-500"
                            style={{ left: `${index * 18 + 9}px` }}
                          />
                        ),
                    )}
                    {depth === 0 && hasChildren && expanded.has(node.key) && (
                      <span
                        className="absolute bottom-0 border-l border-dotted border-slate-500"
                        style={{ left: `${depth * 18 + 9}px`, top: '24px' }}
                      />
                    )}
                    {depth > 0 && (
                      <>
                        <span
                          className={`absolute top-0 border-l border-dotted border-slate-500 ${isLastSibling ? 'h-1/2' : 'bottom-0'}`}
                          style={{ left: `${(depth - 1) * 18 + 9}px` }}
                        />
                        <span
                          className="absolute top-1/2 border-t border-dotted border-slate-500"
                          style={{
                            left: `${(depth - 1) * 18 + 9}px`,
                            width: '18px',
                          }}
                        />
                      </>
                    )}
                  </div>
                  <div
                    className="relative z-10 flex min-w-0 items-start gap-1.5"
                    style={{ paddingLeft: `${depth * 18}px` }}
                  >
                    {hasChildren ? (
                      <button
                        type="button"
                        aria-label={`${expanded.has(node.key) ? 'Collapse' : 'Expand'} ${node.name}`}
                        aria-expanded={expanded.has(node.key)}
                        onClick={() => toggle(node.key)}
                        className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded text-slate-500 hover:bg-slate-200"
                      >
                        <svg
                          viewBox="0 0 16 16"
                          className={`h-3 w-3 transition-transform ${expanded.has(node.key) ? 'rotate-90' : ''}`}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          aria-hidden="true"
                        >
                          <path d="m5 3 5 5-5 5" />
                        </svg>
                      </button>
                    ) : (
                      <span className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                    <span
                      className={`min-w-0 break-words ${depth === 0 ? 'font-semibold text-slate-800' : 'text-sky-700'}`}
                    >
                      {node.name}
                    </span>
                  </div>
                </td>
                <td className="px-2 py-1.5">
                  <div className="flex flex-wrap gap-1">
                    {flags.map((flag) => (
                      <span
                        key={flag}
                        className={`rounded border px-1 py-0.5 text-[10px] font-semibold ${flag === 'Modifier' ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-slate-300 bg-slate-50 text-slate-700'}`}
                      >
                        {flag}
                      </span>
                    ))}
                  </div>
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 font-mono text-xs text-slate-600">
                  {element ? `${element.min ?? 0}..${element.max || '1'}` : '—'}
                </td>
                <td className="break-words px-2 py-1.5 text-xs text-sky-700">
                  {element?.type?.length
                    ? element.type
                        .map((type) => type.code)
                        .filter(Boolean)
                        .join(' | ')
                    : '—'}
                </td>
                <td className="break-words px-2 py-1.5 text-xs leading-relaxed text-slate-700">
                  {element?.short && <p>{element.short}</p>}
                  {element?.definition &&
                    element.definition !== element.short && (
                      <p className="mt-0.5 text-slate-500">
                        {element.definition}
                      </p>
                    )}
                  {element?.binding && (
                    <p className="mt-0.5 text-slate-500">
                      Binding: {element.binding.strength || 'unspecified'}
                      {element.binding.valueSet
                        ? ` · ${element.binding.valueSet}`
                        : ''}
                    </p>
                  )}
                  {element?.constraint?.map((constraint) => (
                    <p
                      key={constraint.key || constraint.human}
                      className="mt-0.5 text-slate-600"
                    >
                      {constraint.key && <strong>{constraint.key}: </strong>}
                      {constraint.human}
                    </p>
                  ))}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function SearchParametersTable({
  parameters,
}: {
  parameters: CapabilitySearchParameter[];
}) {
  return parameters.length ? (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] border-collapse text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase text-slate-500">
          <tr>
            <th className="px-4 py-2 font-semibold">Name</th>
            <th className="px-4 py-2 font-semibold">Type</th>
            <th className="px-4 py-2 font-semibold">Description</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {parameters.map((parameter, index) => (
            <tr key={`${parameter.name}-${index}`}>
              <td className="px-4 py-2 font-mono text-xs font-medium text-slate-800">
                {parameter.name}
              </td>
              <td className="px-4 py-2 text-xs text-slate-600">
                {parameter.type || '—'}
              </td>
              <td className="max-w-xl px-4 py-2 text-xs leading-relaxed text-slate-600">
                {parameter.documentation || '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <p className="px-4 py-5 text-sm text-slate-500">
      No search parameters are declared for this resource.
    </p>
  );
}
