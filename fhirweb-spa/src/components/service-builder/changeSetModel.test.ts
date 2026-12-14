import { describe, expect, it } from 'vitest';
import type { ChangeSetItem } from '../../services/serviceChangeSetService';
import {
  changeActionLabel,
  changeItemName,
  changeSetStatusLabel,
  changeSetTitle,
  changeTimestamp,
  formatTimestamp,
  linkedJsonParts,
  onboardingSessionId,
  safeHttpUrl,
} from './changeSetModel';

const sessionId = '123e4567-e89b-12d3-a456-426614174000';

const item = (overrides: Partial<ChangeSetItem> = {}): ChangeSetItem => ({
  type: 'RESOURCE_CONFIG',
  key: 'PatientProfile',
  action: 'CREATE',
  appliesToWhenLive: 'TENANT',
  ...overrides,
});

describe('change-set display model', () => {
  it('resolves session titles from names, resource items, or existing titles', () => {
    const title = `Onboarding session ${sessionId}`;

    expect(onboardingSessionId(title)).toBe(sessionId);
    expect(onboardingSessionId('A named set')).toBeUndefined();
    expect(changeSetTitle(title, { [sessionId]: 'PatientProfile' })).toBe(
      'Patient Profile Onboarding Set',
    );
    expect(changeSetTitle(title, {}, [item({ key: 'CarePlan' })])).toBe(
      'Care Plan Onboarding Set',
    );
    expect(changeSetTitle(title, {})).toBe('Onboarding Set');
    expect(changeSetTitle('Existing title', {})).toBe('Existing title');
    expect(changeSetTitle('', {})).toBe('New Onboarding Set');
  });

  it('formats status labels and valid or unavailable timestamps', () => {
    expect(changeSetStatusLabel('PENDING_REVIEW')).toBe('Pending Review');
    expect(changeSetStatusLabel('DRAFT')).toBe('Draft');
    expect(formatTimestamp(null)).toBe('Not available');
    expect(formatTimestamp('not-a-date')).toBe('Not available');
    const timestamp = '2026-12-13T10:30:00.000Z';
    expect(formatTimestamp(timestamp)).toBe(
      new Date(timestamp).toLocaleString(),
    );
    expect(changeTimestamp(item({ changedAt: timestamp }))).toBe(timestamp);
    expect(changeTimestamp(item({ changedAt: 'not-a-date' }))).toBeUndefined();
  });

  it('labels change actions and derives resource names from definitions and keys', () => {
    expect(changeActionLabel(item())).toBe('Add resource configuration');
    expect(
      changeItemName(
        item({
          type: 'CONFORMANCE',
          key: '/StructureDefinition/customPatient',
          proposedContent: { title: 'Patient profile' },
        }),
      ),
    ).toBe('Patient profile');
    expect(
      changeItemName(
        item({
          type: 'CONFORMANCE',
          key: '/SearchParameter/encounter-subject',
          proposedContent: {
            base: ['http://hl7.org/fhir/StructureDefinition/Encounter'],
            code: 'subject',
          },
        }),
      ),
    ).toBe('Encounter · subject');
    expect(
      changeItemName(
        item({
          type: 'CONFORMANCE',
          key: 'https://example.test/fhir/StructureDefinition/Patient',
        }),
      ),
    ).toBe('Patient');
    expect(
      changeItemName(item({ type: 'BUSINESS_RULE', key: 'check_patient_age' })),
    ).toBe('check patient age');
  });

  it('returns safe HTTP link descriptors while retaining other JSON as text', () => {
    expect(safeHttpUrl('https://example.test/resource')).toBe(
      'https://example.test/resource',
    );
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull();
    expect(linkedJsonParts('visit https://example.test/resource')).toEqual([
      '"visit ',
      {
        href: 'https://example.test/resource',
        text: 'https://example.test/resource',
      },
      '"',
    ]);
  });
});
