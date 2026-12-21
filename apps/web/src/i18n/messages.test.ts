import { describe, expect, it } from 'vitest';
import { en, fa } from './messages';

describe('language dictionaries', () => {
  it('keeps English and Persian keys aligned', () => {
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  });

  it('keeps Playwright English labels', () => {
    expect(en.username).toBe('Username');
    expect(en.password).toBe('Password');
    expect(en.signIn).toBe('Sign in');
    expect(en.auditReadiness).toBe('Audit readiness');
    expect(en.question).toBe('Question');
    expect(en.askAssistant).toBe('Ask assistant');
    expect(en.searchEvidence).toBe('Search evidence');
  });
});
