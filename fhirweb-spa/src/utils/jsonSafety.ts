const executableMarkupPatterns = [
  /<\s*\/?\s*(?:script|iframe|object|embed|applet)\b/i,
  /<[^>]*\bon[a-z][a-z0-9_-]*\s*=/i,
  /\b(?:href|src|xlink:href|action|formaction)\s*=\s*["']?\s*(?:javascript|vbscript)\s*:/i,
  /\bjavascript\s*:/i,
  /\bvbscript\s*:/i,
  /\bsrcdoc\s*=/i,
  /\bdata\s*:\s*text\/html/i,
  /\bexpression\s*\(/i,
  /url\s*\(\s*["']?\s*(?:javascript|vbscript)\s*:/i,
];

export function assertNoExecutableMarkup(value: unknown): void {
  const visited = new WeakSet<object>();

  const visit = (current: unknown, path: string): void => {
    if (typeof current === 'string') {
      if (executableMarkupPatterns.some((pattern) => pattern.test(current))) {
        throw new Error(
          `XSS-like executable markup is not allowed in JSON input${path ? ` at ${path}` : ''}.`,
        );
      }
      return;
    }

    if (!current || typeof current !== 'object') return;
    if (visited.has(current)) return;
    visited.add(current);

    if (Array.isArray(current)) {
      current.forEach((entry, index) => visit(entry, `${path}[${index}]`));
      return;
    }

    for (const [key, entry] of Object.entries(current)) {
      visit(entry, path ? `${path}.${key}` : key);
    }
  };

  visit(value, '');
}
