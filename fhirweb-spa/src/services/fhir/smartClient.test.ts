import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isSMARTContext } from './smartClient';

vi.mock('fhirclient/browser', () => ({ ready: vi.fn() }));

// Mirrors how fhirclient persists a launch: every value is JSON encoded,
// SMART_KEY names the state entry.
const store = (key: string, value: unknown) =>
  sessionStorage.setItem(key, JSON.stringify(value));
const visit = (url: string) => window.history.replaceState({}, '', url);
const launched = { serverUrl: 'https://ehr.test/fhir', tokenResponse: {} };
const authorized = {
  ...launched,
  tokenResponse: { access_token: 'synthetic-token' },
};

beforeEach(() => {
  sessionStorage.clear();
  visit('/smartapp/');
});

afterEach(() => vi.restoreAllMocks());

describe('isSMARTContext', () => {
  it('rejects a state parameter that matches no stored launch', () => {
    visit('/smartapp/?state=anything');
    expect(isSMARTContext()).toBe(false);
  });

  it('rejects unrelated session entries that mention a server or token', () => {
    store('something-else', authorized);
    expect(isSMARTContext()).toBe(false);
  });

  it('accepts the authorization redirect for a stored launch', () => {
    store('SMART_KEY', 'abc');
    store('abc', launched);
    visit('/smartapp/?code=synthetic&state=abc');
    expect(isSMARTContext()).toBe(true);
  });

  it('accepts an authorized session after the URL is cleaned up', () => {
    store('SMART_KEY', 'abc');
    store('abc', authorized);
    expect(isSMARTContext()).toBe(true);
  });

  it('rejects an abandoned launch that never received a token', () => {
    store('SMART_KEY', 'abc');
    store('abc', launched);
    expect(isSMARTContext()).toBe(false);
  });

  it('never treats the OIDC callback as a SMART launch', () => {
    store('abc', launched);
    visit('/smartapp/callback?state=abc');
    expect(isSMARTContext()).toBe(false);
  });

  it('logs nothing about the URL or session storage', () => {
    const log = vi.spyOn(console, 'log');
    store('SMART_KEY', 'abc');
    store('abc', authorized);
    visit('/smartapp/?code=synthetic&state=abc');
    isSMARTContext();
    expect(log).not.toHaveBeenCalled();
  });
});
