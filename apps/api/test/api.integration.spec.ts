import { describe, expect, it } from 'vitest';

const base = process.env.API_PUBLIC_URL ?? 'http://localhost:3000';

async function healthy() {
  try {
    const response = await fetch(`${base}/api/v1/health`);
    return response.ok;
  } catch {
    return false;
  }
}

describe('api health', () => {
  it('reports health when the API is running', async ({ skip }) => {
    if (!(await healthy())) {
      skip('Start the API to run integration checks');
      return;
    }
    const response = await fetch(`${base}/api/v1/health`);
    const body = await response.json();
    expect(body.status).toBe('ok');
  });

  it('rejects unauthenticated evidence access when the API is running', async ({ skip }) => {
    if (!(await healthy())) {
      skip('Start the API to run integration checks');
      return;
    }
    const response = await fetch(`${base}/api/v1/evidence`);
    expect(response.status).toBe(401);
  });
});
