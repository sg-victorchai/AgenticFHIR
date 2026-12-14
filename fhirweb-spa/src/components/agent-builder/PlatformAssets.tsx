import { useEffect, useState } from 'react';
import { agentBuilderService } from '../../services/agentBuilderService';
import { Button } from './ui';

interface PlatformAssetsProps {
  active: boolean; busy: boolean; onBusyChange: (busy: boolean) => void;
  onNotify: (kind: 'success' | 'error', message: string) => void;
}
export function PlatformAssets({ active, busy, onBusyChange, onNotify }: PlatformAssetsProps) {
  const [skills, setSkills] = useState<any[]>([]);
  const [formatters, setFormatters] = useState<Record<string, any> | null>(
    null,
  );
  const loadAdminAssets = async () => {
    try {
      const [skillList, formatterList] = await Promise.all([
        agentBuilderService.listSkills(),
        agentBuilderService.listFormatters(),
      ]);
      setSkills(skillList);
      setFormatters(formatterList);
    } catch (error) {
      onNotify(
        'error',
        error instanceof Error
          ? error.message
          : 'Unable to load platform assets.',
      );
    }
  };

  useEffect(() => {
    if (active) void loadAdminAssets();
  }, [active]);
  const syncSkills = async () => {
    onBusyChange(true);
    try {
      const result = await agentBuilderService.syncSkills();
      onNotify(
        'success',
        `Skill sync complete · ${result.skillsUpdated ?? 0} updated.`,
      );
      await loadAdminAssets();
    } catch (error) {
      onNotify(
        'error',
        error instanceof Error ? error.message : 'Unable to sync skills.',
      );
    } finally {
      onBusyChange(false);
    }
  };


  if (!active) return null;
  return (              <section>
                <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-cyan-700">
                      Operations
                    </p>
                    <h1 className="mt-1 text-2xl font-semibold">
                      Platform assets
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                      Inspect skills and formatter coverage used by the persona
                      runtime.
                    </p>
                  </div>
                  <Button
                    tone="dark"
                    disabled={busy}
                    onClick={() => void syncSkills()}
                  >
                    {busy ? 'Syncing…' : 'Sync skills'}
                  </Button>
                </div>
                <div className="grid gap-4 xl:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <h2 className="text-sm font-semibold">
                      Skill library{' '}
                      <span className="ml-1 text-xs font-normal text-slate-400">
                        {skills.length}
                      </span>
                    </h2>
                    <div className="mt-3 space-y-2">
                      {skills.map((skill) => (
                        <div
                          key={skill.id}
                          className="rounded-lg border border-slate-100 px-3 py-2.5"
                        >
                          <div className="flex justify-between gap-2">
                            <p className="text-xs font-semibold">
                              {skill.name}
                            </p>
                            <span className="text-[10px] text-slate-400">
                              {skill.stepCount} steps
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-slate-500">
                            {skill.description}
                          </p>
                          <p className="mt-1 font-mono text-[10px] text-cyan-700">
                            {skill.id}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <h2 className="text-sm font-semibold">
                      Formatter coverage
                    </h2>
                    {formatters ? (
                      <div className="mt-3 space-y-3">
                        {[
                          formatters.default,
                          ...(formatters.personaSpecific ?? []),
                        ]
                          .filter(Boolean)
                          .map((group: any) => (
                            <div
                              key={group.personaId}
                              className="rounded-lg border border-slate-100 p-3"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-semibold">
                                  {group.personaId}
                                </p>
                                <span className="text-[10px] text-slate-400">
                                  {group.formatters?.length ?? 0} formatters
                                </span>
                              </div>
                              <div className="mt-2 flex flex-wrap gap-1">
                                {(group.resourceTypes ?? []).map(
                                  (type: string) => (
                                    <span
                                      key={type}
                                      className="rounded bg-slate-100 px-2 py-1 text-[10px] text-slate-600"
                                    >
                                      {type}
                                    </span>
                                  ),
                                )}
                              </div>
                              <details className="mt-2">
                                <summary className="cursor-pointer text-[11px] font-medium text-cyan-700">
                                  Inspect YAML
                                </summary>
                                <div className="mt-2 max-h-48 space-y-2 overflow-auto">
                                  {(group.formatters ?? []).map(
                                    (formatter: any) => (
                                      <pre
                                        key={formatter.resourceType}
                                        className="overflow-auto rounded-lg bg-slate-950 p-3 text-[10px] leading-relaxed text-emerald-100"
                                      >
                                        {formatter.yamlContent}
                                      </pre>
                                    ),
                                  )}
                                </div>
                              </details>
                            </div>
                          ))}
                      </div>
                    ) : (
                      <p className="mt-3 text-xs text-slate-400">
                        Loading formatter definitions…
                      </p>
                    )}
                  </div>
                </div>
              </section>);
}
