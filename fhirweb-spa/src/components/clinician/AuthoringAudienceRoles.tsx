import { useState } from 'react';

const roles = [
  'PATIENT',
  'CLINICIAN',
  'CARE_COORDINATOR',
  'CARE_MANAGER',
  'RESEARCHER',
  'ADMINISTRATOR',
  'OPERATIONAL_STAFF',
  'ANALYST',
  'DEVELOPER',
  'PLATFORM_OPERATOR',
];

export default function AuthoringAudienceRoles({
  disabled,
  onSend,
}: {
  disabled: boolean;
  onSend: (message: string) => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [primary, setPrimary] = useState('');

  return (
    <details className="mb-3 text-sm">
      <summary className="cursor-pointer font-medium">
        Intended user roles
      </summary>
      <fieldset disabled={disabled} className="mt-2 space-y-3">
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {roles.map((role) => (
            <label key={role} className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={selected.includes(role)}
                onChange={(event) => {
                  const next = event.target.checked
                    ? [...selected, role]
                    : selected.filter((item) => item !== role);
                  setSelected(next);
                  if (!next.includes(primary)) setPrimary(next[0] || '');
                }}
              />
              {role.replace(/_/g, ' ')}
            </label>
          ))}
        </div>
        {selected.length > 0 && (
          <label className="flex flex-wrap items-center gap-2">
            Primary role
            <select
              value={primary}
              onChange={(event) => setPrimary(event.target.value)}
              className="rounded border border-slate-300 p-1"
            >
              {selected.map((role) => (
                <option key={role} value={role}>
                  {role.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </label>
        )}
        <button
          type="button"
          disabled={!selected.length || !primary}
          onClick={() =>
            onSend(
              `The intended user roles are: ${selected.join(', ')}. The primary role is ${primary}. Include all selected roles in intended-user-roles in the persona YAML.`,
            )
          }
          className="rounded border border-slate-300 px-3 py-1.5 font-medium disabled:opacity-50"
        >
          Send roles
        </button>
      </fieldset>
    </details>
  );
}
