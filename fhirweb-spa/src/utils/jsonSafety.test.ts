import { describe, expect, it } from 'vitest';
import { assertNoExecutableMarkup } from './jsonSafety';

describe('assertNoExecutableMarkup', () => {
  it.each([
    '<script>alert(1)</script>',
    '<img src=x onerror=alert(1)>',
    '<a href="javascript:alert(1)">open</a>',
    '<iframe src="https://example.test"></iframe>',
    '<div style="background: url(javascript:alert(1))">text</div>',
  ])('rejects executable markup: %s', (value) => {
    expect(() =>
      assertNoExecutableMarkup({ resource: { text: value } }),
    ).toThrow(
      'XSS-like executable markup is not allowed in JSON input at resource.text',
    );
  });

  it('allows ordinary clinical text and non-executable markup', () => {
    expect(() =>
      assertNoExecutableMarkup({
        note: 'Patient reports a rash after taking the medication.',
        narrative: '<div><p>Medication reconciliation completed.</p></div>',
        code: 'javascript is mentioned in historical documentation',
      }),
    ).not.toThrow();
  });
});
