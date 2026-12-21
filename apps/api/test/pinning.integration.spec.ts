import { describe, expect, it } from 'vitest';

const api = process.env.API_PUBLIC_URL ?? 'http://localhost:3000';
const keycloak = process.env.KEYCLOAK_URL ?? 'http://localhost:8080';

async function healthy() {
  try {
    const response = await fetch(`${api}/api/v1/health`);
    return response.ok;
  } catch {
    return false;
  }
}

async function token(username: string, password: string) {
  const body = new URLSearchParams({
    client_id: process.env.KEYCLOAK_CLIENT_ID ?? 'aem-web',
    grant_type: 'password',
    username,
    password,
  });
  const response = await fetch(`${keycloak}/realms/${process.env.KEYCLOAK_REALM ?? 'aem'}/protocol/openid-connect/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  if (!response.ok) throw new Error(`Token request failed for ${username}`);
  const payload = await response.json() as { access_token: string };
  return payload.access_token;
}

async function apiJson(path: string, access: string, init?: RequestInit) {
  const response = await fetch(`${api}/api/v1${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${access}`,
      ...(init?.body && !(init.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  });
  const text = await response.text();
  const body = text ? JSON.parse(text) as Record<string, unknown> : {};
  return { status: response.status, body };
}

describe('F08 replacement against a live API', () => {
  it('keeps the submitted version after a later upload and approval', async ({ skip }) => {
    if (!(await healthy())) {
      skip('Start the API to run the replacement check');
      return;
    }
    const admin = await token('admin', 'Admin123!');
    const reviewer = await token('reviewer', 'Reviewer123!');
    const stamp = Date.now();
    const form = new FormData();
    form.set('title', `Pinning policy ${stamp}`);
    form.set('file', new Blob(['version one policy text'], { type: 'text/plain' }), 'pin-v1.txt');
    const uploaded = await fetch(`${api}/api/v1/documents`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${admin}` },
      body: form,
    });
    expect(uploaded.ok).toBe(true);
    const document = await uploaded.json() as { id: string };

    let ready = false;
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const current = await apiJson(`/documents/${document.id}`, admin);
      if (current.body.status === 'READY') {
        ready = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    expect(ready).toBe(true);

    const controls = await apiJson('/controls?pageSize=1', admin);
    const controlId = ((controls.body.items as Array<{ id: string }>)[0]).id;
    const created = await apiJson('/evidence', admin, {
      method: 'POST',
      body: JSON.stringify({
        title: `Pinning pack ${stamp}`,
        controlIds: [controlId],
        documentIds: [document.id],
      }),
    });
    expect(created.status).toBeLessThan(300);
    const evidenceId = created.body.id as string;

    const submitted = await apiJson(`/evidence/${evidenceId}/submit`, admin, { method: 'POST' });
    expect(submitted.status).toBeLessThan(300);
    const pinned = submitted.body.currentSubmission as { documents: Array<{ version: number; checksum: string }> };
    expect(pinned.documents[0].version).toBe(1);
    const originalChecksum = pinned.documents[0].checksum;

    const replacement = new FormData();
    replacement.set('file', new Blob(['version two policy text'], { type: 'text/plain' }), 'pin-v2.txt');
    const versioned = await fetch(`${api}/api/v1/documents/${document.id}/versions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${admin}` },
      body: replacement,
    });
    expect(versioned.ok).toBe(true);

    const afterReplace = await apiJson(`/evidence/${evidenceId}`, admin);
    const submission = afterReplace.body.currentSubmission as { documents: Array<{ version: number; checksum: string }> };
    expect(submission.documents[0].version).toBe(1);
    expect(submission.documents[0].checksum).toBe(originalChecksum);
    expect(afterReplace.body.versionDifference).toBe(true);

    const selfApprove = await apiJson(`/evidence/${evidenceId}/approve`, admin, {
      method: 'POST',
      body: JSON.stringify({ comment: 'Pinned review' }),
    });
    expect(selfApprove.status).toBe(403);
    const approved = await apiJson(`/evidence/${evidenceId}/approve`, reviewer, {
      method: 'POST',
      body: JSON.stringify({ comment: 'Pinned review' }),
    });
    expect(approved.status).toBeLessThan(300);
    const exported = await apiJson(`/evidence/${evidenceId}/export`, admin);
    const exportedDocs = (exported.body.submission as { documents: Array<{ version: number; checksum: string }> }).documents;
    expect(exportedDocs[0].version).toBe(1);
    expect(exportedDocs[0].checksum).toBe(originalChecksum);

    const missing = await apiJson(`/evidence/${evidenceId}/submissions`, 'invalid');
    expect(missing.status).toBe(401);

    const other = await apiJson(`/evidence/00000000-0000-4000-8000-000000000099/submissions`, admin);
    expect(other.status).toBe(404);
  });
});
