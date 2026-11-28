import { useEffect, useRef, useState } from 'react';
import {
  deleteEmailTemplate,
  EmailTemplate,
  EmailTemplateContent,
  EmailTemplateError,
  EmailTemplatePreview,
  EmailTemplateProblem,
  getEmailTemplateExample,
  listEmailTemplates,
  previewEmailTemplate,
  saveEmailTemplate,
  validateEmailTemplate,
} from '../../services/emailTemplateService';
import type { ChangeSetItem } from '../../services/serviceChangeSetService';

interface Props {
  changeSetId: string;
  canEdit: boolean;
  allowPlatformOverride?: boolean;
  items?: ChangeSetItem[];
  onChanged?: () => void;
}

type Editor = {
  templateId: string;
  subject: string;
  bodyText: string;
  bodyHtml: string;
  mode: 'new' | 'edit' | 'view' | 'override';
};

const emptyEditor = (): Editor => ({
  templateId: '',
  subject: '',
  bodyText: '',
  bodyHtml: '',
  mode: 'new',
});
const contentOf = (editor: Editor): EmailTemplateContent => ({
  subject: editor.subject,
  bodyText: editor.bodyText,
  bodyHtml: editor.bodyHtml,
});

function errorText(error: unknown): string {
  if (error instanceof EmailTemplateError) {
    return [
      error.message,
      ...error.problems.map(
        (problem) =>
          `${problem.path ? `${problem.path}: ` : ''}${problem.message}`,
      ),
    ]
      .filter(Boolean)
      .join('\n');
  }
  return error instanceof Error
    ? error.message
    : 'Email template request failed.';
}

export default function EmailTemplateManager({
  changeSetId,
  canEdit,
  allowPlatformOverride = false,
  items,
  onChanged,
}: Props) {
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [showAvailable, setShowAvailable] = useState(false);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [problems, setProblems] = useState<EmailTemplateProblem[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [listLoaded, setListLoaded] = useState(false);
  const [revision, setRevision] = useState(0);
  const [pendingDelete, setPendingDelete] = useState<EmailTemplate | null>(
    null,
  );
  const [sampleMode, setSampleMode] = useState<'json' | 'example' | 'stored'>(
    'json',
  );
  const [sample, setSample] = useState('{\n  "resourceType": "Patient"\n}');
  const [resourceType, setResourceType] = useState('');
  const [resourceId, setResourceId] = useState('');
  const [preview, setPreview] = useState<EmailTemplatePreview | null>(null);
  const validationVersion = useRef(0);
  const sandboxAvailable = Boolean(changeSetId?.trim());
  const tenantIsPlatform =
    (import.meta.env.VITE_TENANT_ID || 'default') === 'default';
  const editable = canEdit && sandboxAvailable && listLoaded;
  const templateItems = items?.filter((item) => item.type === 'EMAIL_TEMPLATE');
  const itemById = new Map(templateItems?.map((item) => [item.key, item]));
  const visibleTemplates = templateItems
    ? templates.filter((template) => {
        const item = itemById.get(template.templateId);
        return showAvailable
          ? !item
          : Boolean(item) && item?.action !== 'DELETE';
      })
    : templates;
  const missingItems =
    templateItems && !showAvailable
      ? templateItems.filter(
          (item) =>
            item.action === 'DELETE' ||
            !templates.some((template) => template.templateId === item.key),
        )
      : [];

  useEffect(() => {
    let active = true;
    setTemplates([]);
    setEditor(null);
    setPendingDelete(null);
    setPreview(null);
    setError('');
    setProblems([]);
    setListLoaded(false);
    validationVersion.current += 1;
    if (!sandboxAvailable) {
      setLoading(false);
      return;
    }
    setLoading(true);
    void listEmailTemplates(changeSetId)
      .then((result) => {
        if (active) {
          setTemplates(result);
          setListLoaded(true);
        }
      })
      .catch((failure: unknown) => {
        if (active) setError(errorText(failure));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [changeSetId, sandboxAvailable, revision]);

  const open = (template: EmailTemplate, mode: Editor['mode']) => {
    validationVersion.current += 1;
    setEditor({
      templateId: template.templateId,
      subject: template.subject || '',
      bodyText: template.bodyText || '',
      bodyHtml: template.bodyHtml || '',
      mode,
    });
    setProblems([]);
    setError('');
    setNotice('');
    setPreview(null);
    setPendingDelete(null);
  };

  const update = (
    field: keyof Pick<
      Editor,
      'templateId' | 'subject' | 'bodyText' | 'bodyHtml'
    >,
    value: string,
  ) => {
    validationVersion.current += 1;
    setEditor((current) =>
      current ? { ...current, [field]: value } : current,
    );
    setProblems([]);
    setPreview(null);
  };

  const validate = async () => {
    if (
      !editor ||
      editor.mode === 'view' ||
      !editable ||
      !editor.templateId.trim()
    )
      return;
    const version = ++validationVersion.current;
    try {
      const result = await validateEmailTemplate(
        changeSetId,
        editor.templateId,
        contentOf(editor),
      );
      if (version === validationVersion.current)
        setProblems(result.problems || []);
    } catch (failure) {
      if (version === validationVersion.current) setError(errorText(failure));
    }
  };

  const save = async () => {
    if (!editor || !editable || editor.mode === 'view' || busy) return;
    if (
      editor.mode === 'new' &&
      templates.some((template) => template.templateId === editor.templateId)
    ) {
      setError('A template with this ID already exists.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await saveEmailTemplate(
        changeSetId,
        editor.templateId,
        contentOf(editor),
      );
      setNotice('Template saved to the service change set.');
      setRevision((value) => value + 1);
      onChanged?.();
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!pendingDelete || pendingDelete.platform || !editable || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await deleteEmailTemplate(changeSetId, pendingDelete.templateId);
      setPendingDelete(null);
      setNotice('Template deletion added to the service change set.');
      setRevision((value) => value + 1);
      onChanged?.();
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  };

  const renderPreview = async () => {
    if (!editor || !sandboxAvailable || busy) return;
    setBusy(true);
    setError('');
    setPreview(null);
    try {
      let resourceSample:
        | { resource: Record<string, unknown> }
        | { resourceType: string; resourceId: string };
      if (sampleMode === 'json') {
        const resource: unknown = JSON.parse(sample);
        if (
          !resource ||
          typeof resource !== 'object' ||
          Array.isArray(resource)
        )
          throw new Error('Sample resource must be a JSON object.');
        resourceSample = { resource: resource as Record<string, unknown> };
      } else if (sampleMode === 'example') {
        if (!resourceType.trim()) throw new Error('Enter a resource type.');
        const result = await getEmailTemplateExample(
          changeSetId,
          resourceType.trim(),
        );
        resourceSample = { resource: result.example };
      } else {
        if (!resourceType.trim() || !resourceId.trim())
          throw new Error('Enter a resource type and ID.');
        resourceSample = {
          resourceType: resourceType.trim(),
          resourceId: resourceId.trim(),
        };
      }
      setPreview(
        await previewEmailTemplate(
          changeSetId,
          contentOf(editor),
          resourceSample,
        ),
      );
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  };

  const fieldClass =
    'mt-1 block w-full rounded border border-slate-300 p-2 text-sm';
  const buttonClass =
    'rounded border border-cyan-700 px-3 py-2 text-sm text-cyan-900 disabled:opacity-50';
  const problemField = (problem: EmailTemplateProblem) => {
    const fields = ['templateId', 'subject', 'bodyText', 'bodyHtml'];
    return fields.find(
      (field) =>
        problem.path === field ||
        (!problem.path && problem.message.startsWith(field)),
    );
  };
  const fieldProblems = (field: string) =>
    problems
      .filter((problem) => problemField(problem) === field)
      .map((problem, index) => (
        <p key={index} className="text-sm text-rose-800">
          {problem.message}
        </p>
      ));

  return (
    <section
      aria-label="Email templates"
      className="space-y-4 border-t border-slate-200 pt-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Email templates</h3>
        {editable && (
          <button
            type="button"
            className={buttonClass}
            onClick={() => {
              validationVersion.current += 1;
              setEditor(emptyEditor());
              setProblems([]);
              setError('');
              setNotice('');
              setPreview(null);
              setPendingDelete(null);
            }}
          >
            New template
          </button>
        )}
      </div>
      {!sandboxAvailable && (
        <p role="status">A service change set is required.</p>
      )}
      {sandboxAvailable && tenantIsPlatform && (
        <p className="text-sm">Platform templates are read-only.</p>
      )}
      {templateItems && (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={showAvailable}
            onChange={(event) => setShowAvailable(event.target.checked)}
          />
          Show other available templates (read-only)
        </label>
      )}
      {error && (
        <p
          role="alert"
          className="whitespace-pre-wrap border-l-4 border-rose-500 bg-rose-50 p-3 text-sm"
        >
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm text-cyan-800">
          {notice}
        </p>
      )}
      {loading ? (
        <p role="status">Loading templates...</p>
      ) : (
        sandboxAvailable && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <th scope="col">Template</th>
                  <th scope="col">Subject</th>
                  <th scope="col">Owner</th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleTemplates.map((template) => (
                  <tr
                    key={template.templateId}
                    className="border-t border-slate-200"
                  >
                    <td className="py-2">{template.templateId}</td>
                    <td>{template.subject}</td>
                    <td>{template.platform ? 'Platform' : 'This tenant'}</td>
                    <td>{template.changeStatus || '-'}</td>
                    <td>
                      <div className="flex flex-wrap gap-2 py-1">
                        <button
                          type="button"
                          className={buttonClass}
                          onClick={() =>
                            open(
                              template,
                              editable && !template.platform && !showAvailable
                                ? 'edit'
                                : 'view',
                            )
                          }
                        >
                          {editable && !template.platform && !showAvailable
                            ? 'Edit'
                            : 'View'}{' '}
                          <span className="sr-only">{template.templateId}</span>
                        </button>
                        {editable &&
                          !showAvailable &&
                          template.platform &&
                          allowPlatformOverride &&
                          !tenantIsPlatform && (
                            <button
                              type="button"
                              className={buttonClass}
                              onClick={() => open(template, 'override')}
                            >
                              Override{' '}
                              <span className="sr-only">
                                {template.templateId}
                              </span>
                            </button>
                          )}
                        {editable &&
                          !showAvailable &&
                          !template.platform &&
                          template.changeStatus !== 'DELETED' && (
                            <button
                              type="button"
                              className={buttonClass}
                              onClick={() => setPendingDelete(template)}
                            >
                              Delete{' '}
                              <span className="sr-only">
                                {template.templateId}
                              </span>
                            </button>
                          )}
                      </div>
                    </td>
                  </tr>
                ))}
                {missingItems.map((item) => (
                  <tr key={item.key} className="border-t border-slate-200">
                    <td className="py-2">{item.key}</td>
                    <td>-</td>
                    <td>-</td>
                    <td>
                      {item.action === 'DELETE'
                        ? 'Pending deletion'
                        : `${item.action} (details unavailable)`}
                    </td>
                    <td>-</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!visibleTemplates.length && !missingItems.length && (
              <p className="py-2 text-sm">
                {templateItems && !showAvailable
                  ? 'No templates found in this onboarding set.'
                  : 'No templates found.'}
              </p>
            )}
          </div>
        )
      )}
      {pendingDelete && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="email-delete-title"
          className="border border-rose-300 p-3"
        >
          <p id="email-delete-title">
            Delete {pendingDelete.templateId} from the tenant? Triggers using it
            may be affected.
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              className={buttonClass}
              disabled={busy || !editable}
              onClick={() => void remove()}
            >
              Confirm delete
            </button>
            <button
              type="button"
              className={buttonClass}
              disabled={busy}
              onClick={() => setPendingDelete(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      {editor && (
        <section
          aria-label="Template editor"
          className="space-y-3 border-t border-slate-200 pt-4"
        >
          <h4 className="font-semibold">
            {editor.mode === 'new'
              ? 'New template'
              : editor.mode === 'override'
                ? 'Override template'
                : editor.mode === 'view'
                  ? 'View template'
                  : 'Edit template'}
          </h4>
          <label className="block text-sm">
            Template ID
            <input
              className={fieldClass}
              value={editor.templateId}
              readOnly={editor.mode !== 'new' || !editable}
              onChange={(event) => update('templateId', event.target.value)}
              onBlur={() => void validate()}
            />
          </label>
          {fieldProblems('templateId')}
          <label className="block text-sm">
            Subject
            <input
              className={fieldClass}
              value={editor.subject}
              readOnly={editor.mode === 'view' || !editable}
              onChange={(event) => update('subject', event.target.value)}
              onBlur={() => void validate()}
            />
          </label>
          {fieldProblems('subject')}
          <label className="block text-sm">
            Text body
            <textarea
              className={fieldClass}
              rows={4}
              value={editor.bodyText}
              readOnly={editor.mode === 'view' || !editable}
              onChange={(event) => update('bodyText', event.target.value)}
              onBlur={() => void validate()}
            />
          </label>
          {fieldProblems('bodyText')}
          <label className="block text-sm">
            HTML body
            <textarea
              className={fieldClass}
              rows={4}
              value={editor.bodyHtml}
              readOnly={editor.mode === 'view' || !editable}
              onChange={(event) => update('bodyHtml', event.target.value)}
              onBlur={() => void validate()}
            />
          </label>
          {fieldProblems('bodyHtml')}
          <p className="text-sm text-slate-600">
            Placeholders: {'{{resourceId}}'}, {'{{scopeRef}}'}, {'{{topicId}}'},{' '}
            {"{{resource['field']}}"},{' '}
            {"{{#yearsSince(resource['birthDate'])}}"}
          </p>
          {problems.length > 0 && (
            <ul role="alert" className="list-disc pl-5 text-sm text-rose-800">
              {problems.map((problem, index) => (
                <li key={index}>
                  {problem.path ? `${problem.path}: ` : ''}
                  {problem.message}
                </li>
              ))}
            </ul>
          )}
          {editable && editor.mode !== 'view' && (
            <div className="flex gap-2">
              <button
                type="button"
                className={buttonClass}
                disabled={busy}
                onClick={() => void validate()}
              >
                Validate
              </button>
              <button
                type="button"
                className={buttonClass}
                disabled={busy}
                onClick={() => void save()}
              >
                Save to change set
              </button>
            </div>
          )}
          <section
            aria-label="Preview"
            className="space-y-3 border-t border-slate-200 pt-4"
          >
            <h4 className="font-semibold">Preview</h4>
            <label className="block text-sm">
              Sample source
              <select
                className={fieldClass}
                value={sampleMode}
                onChange={(event) => {
                  setSampleMode(
                    event.target.value as 'json' | 'example' | 'stored',
                  );
                  setPreview(null);
                }}
              >
                <option value="json">FHIR JSON</option>
                <option value="example">Example resource</option>
                <option value="stored">Stored resource</option>
              </select>
            </label>
            {sampleMode === 'json' ? (
              <label className="block text-sm">
                Sample resource JSON
                <textarea
                  className={fieldClass}
                  rows={5}
                  value={sample}
                  onChange={(event) => {
                    setSample(event.target.value);
                    setPreview(null);
                  }}
                />
              </label>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm">
                  Resource type
                  <input
                    className={fieldClass}
                    value={resourceType}
                    onChange={(event) => {
                      setResourceType(event.target.value);
                      setPreview(null);
                    }}
                  />
                </label>
                {sampleMode === 'stored' && (
                  <label className="block text-sm">
                    Resource ID
                    <input
                      className={fieldClass}
                      value={resourceId}
                      onChange={(event) => {
                        setResourceId(event.target.value);
                        setPreview(null);
                      }}
                    />
                  </label>
                )}
              </div>
            )}
            <button
              type="button"
              className={buttonClass}
              disabled={busy || !sandboxAvailable}
              onClick={() => void renderPreview()}
            >
              Preview template
            </button>
            {preview && (
              <div className="space-y-2 text-sm">
                <div>
                  <strong>Subject</strong>
                  <pre className="whitespace-pre-wrap break-words">
                    {preview.subject}
                  </pre>
                </div>
                {preview.text != null && (
                  <div>
                    <strong>Text</strong>
                    <pre className="whitespace-pre-wrap break-words">
                      {preview.text}
                    </pre>
                  </div>
                )}
                {preview.html != null && (
                  <div>
                    <strong>HTML source</strong>
                    <pre className="whitespace-pre-wrap break-words">
                      {preview.html}
                    </pre>
                  </div>
                )}
                <div>
                  <strong>Variables</strong>
                  <pre className="whitespace-pre-wrap break-words">
                    {JSON.stringify(preview.variables, null, 2)}
                  </pre>
                </div>
              </div>
            )}
          </section>
        </section>
      )}
    </section>
  );
}
