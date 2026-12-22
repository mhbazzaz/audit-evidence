import { createHash } from 'crypto';

export type AdapterBatch = 'A' | 'B' | 'C' | 'D';

export type AdapterRecord = {
  source: string;
  sourceRevision: string;
  sourceTimestamp: string;
  title: string;
  payload: Record<string, unknown>;
};

export type AdapterPage = {
  records: AdapterRecord[];
  nextCursor: string | null;
  complete: boolean;
};

export type AdapterConfig = {
  organizationId?: string;
  fixtureMode: boolean;
  destinations: string[];
  credentialRef: string;
  failLive?: boolean;
};

export type CollectorAdapter = {
  code: string;
  name: string;
  batch: AdapterBatch;
  version: string;
  evidence: string;
  validate(config: AdapterConfig): void;
  test(config: AdapterConfig): Promise<{ ok: boolean; health: string }>;
  collect(config: AdapterConfig, cursor: string | null): Promise<AdapterPage>;
};

const FIXTURES: Record<string, AdapterRecord[]> = {
  'active-directory': [
    rec('ad/password-policy', '1', 'Password policy', { minLength: 14, lockout: 5 }),
    rec('ad/privileged-accounts', '1', 'Privileged accounts', { accounts: [{ id: 'adm-1', mfa: true, stale: false }] }),
  ],
  keycloak: [
    rec('keycloak/mfa', '1', 'MFA configuration', { otpRequired: true, enrolled: 12, privilegedEnrolled: 12, privilegedTotal: 12 }),
  ],
  gitlab: [rec('gitlab/protected-branches', '1', 'Protected branches', { branch: 'main', reviewsRequired: 2 })],
  github: [rec('github/review-records', '1', 'Review records', { requiredReviews: 2, lastMerged: '2026-12-01' })],
  vcenter: [rec('vcenter/inventory', '1', 'VM inventory', { vms: 18, snapshotPolicy: 'approved' })],
  kubernetes: [rec('k8s/access-policies', '1', 'Access policies', { rbac: 'restricted', privilegedPods: 0 })],
  splunk: [rec('splunk/saved-report', '1', 'Monitoring report', { rangeHours: 24, complete: true })],
  elastic: [rec('elastic/saved-report', '1', 'Monitoring report', { rangeHours: 24, complete: true })],
  nessus: [rec('nessus/assessment', '1', 'Assessment report', { criticalOpen: 0, slaBreaches: 0 })],
  qualys: [rec('qualys/assessment', '1', 'Assessment report', { criticalOpen: 0, slaBreaches: 0 })],
  fortigate: [rec('fortigate/config', '1', 'Firewall snapshot', { rulesReviewed: true })],
  paloalto: [rec('paloalto/config', '1', 'Firewall snapshot', { rulesReviewed: true })],
  veeam: [rec('veeam/jobs', '1', 'Backup jobs', { criticalSucceeded: true, restoreTested: true })],
  jira: [rec('jira/changes', '1', 'Approved changes', { openRemediations: 1 })],
  servicenow: [rec('servicenow/changes', '1', 'Approved changes', { openRemediations: 1 })],
  postgresql: [rec('postgres/access', '1', 'Read-only access report', { superusers: 1 })],
  sqlserver: [rec('sqlserver/access', '1', 'Read-only access report', { sysadmins: 1 })],
  m365: [rec('m365/identity', '1', 'Tenant identity settings', { mfa: 'enforced' })],
};

function rec(source: string, revision: string, title: string, payload: Record<string, unknown>): AdapterRecord {
  return { source, sourceRevision: revision, sourceTimestamp: '2026-12-21T00:00:00.000Z', title, payload };
}

function adapter(code: string, name: string, batch: AdapterBatch, evidence: string): CollectorAdapter {
  return {
    code,
    name,
    batch,
    version: '1.0.0',
    evidence,
    validate(config) {
      if (!config.credentialRef?.trim()) throw new Error('A credential reference is required');
      if (!config.destinations?.length) throw new Error('At least one permitted destination is required');
      if (config.destinations.some((item) => item.includes('://') && !item.startsWith('https://') && !item.startsWith('fixture://'))) {
        throw new Error('Only fixture or HTTPS destinations are allowed');
      }
    },
    async test(config) {
      this.validate(config);
      if (!config.fixtureMode) {
        await readFeed(code, config, null); return { ok: true, health: 'Feed reachable' };
      }
      return { ok: true, health: 'Fixture adapter healthy' };
    },
    async collect(config, cursor) {
      this.validate(config);
      if (!config.fixtureMode) {
        return readFeed(code, config, cursor);
      }
      const records = FIXTURES[code] ?? [];
      const pageSize = 1;
      const start = cursor ? Number(cursor) : 0;
      const slice = records.slice(start, start + pageSize);
      const next = start + slice.length;
      return {
        records: slice,
        nextCursor: next < records.length ? String(next) : null,
        complete: next >= records.length,
      };
    },
  };
}

export const ADAPTERS: CollectorAdapter[] = [
  adapter('active-directory', 'Active Directory', 'A', 'Password policies, stale and privileged accounts, MFA'),
  adapter('keycloak', 'Keycloak', 'A', 'MFA configuration and enrollment'),
  adapter('gitlab', 'GitLab', 'A', 'Protected branches and review requirements'),
  adapter('github', 'GitHub', 'A', 'Protected branches and review records'),
  adapter('vcenter', 'VMware vCenter', 'B', 'Inventory and configuration snapshots'),
  adapter('kubernetes', 'Kubernetes', 'B', 'Inventory and access policies'),
  adapter('splunk', 'Splunk', 'B', 'Saved monitoring reports'),
  adapter('elastic', 'Elastic', 'B', 'Saved monitoring reports'),
  adapter('nessus', 'Nessus', 'B', 'Authorized assessment reports'),
  adapter('qualys', 'Qualys', 'B', 'Authorized assessment reports'),
  adapter('fortigate', 'FortiGate', 'C', 'Firewall configuration snapshots'),
  adapter('paloalto', 'Palo Alto', 'C', 'Firewall configuration snapshots'),
  adapter('veeam', 'Veeam', 'C', 'Backup job outcomes and restoration tests'),
  adapter('jira', 'Jira', 'C', 'Approved changes and remediation links'),
  adapter('servicenow', 'ServiceNow', 'C', 'Approved changes and remediation links'),
  adapter('postgresql', 'PostgreSQL', 'D', 'Read-only configuration and access reports'),
  adapter('sqlserver', 'SQL Server', 'D', 'Read-only configuration and access reports'),
  adapter('m365', 'Microsoft 365', 'D', 'Tenant identity and security configuration'),
];

export function adapterByCode(code: string) {
  return ADAPTERS.find((item) => item.code === code);
}

export function checksumPayload(payload: unknown) {
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

export function fixtureCatalog() {
  return ADAPTERS.map((item) => ({
    code: item.code,
    name: item.name,
    batch: item.batch,
    version: item.version,
    evidence: item.evidence,
    liveVerification: 'pending',
  }));
}

// Deployment-owned bindings keep credentials and destination selection together.
async function readFeed(code: string, config: AdapterConfig, cursor: string | null): Promise<AdapterPage> {
  const bindings = JSON.parse(process.env.EVIDENCE_FEEDS ?? '{}') as Record<string, { organizationId: string; adapter: string; url: string; tokenEnv: string }>;
  const binding = bindings[config.credentialRef];
  if (!config.organizationId || !binding || binding.organizationId !== config.organizationId || binding.adapter !== code || binding.url !== config.destinations[0] || config.destinations.length !== 1) {
    throw new Error('Live collection is unavailable without an approved binding');
  }
  const url = new URL(binding.url);
  const token = process.env[binding.tokenEnv];
  if (!token || url.protocol !== 'https:' || url.username || url.password) throw new Error('Invalid feed configuration');
  if (cursor) url.searchParams.set('cursor', cursor);
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(15000), headers: { Authorization: 'Bearer ' + token } });
  if (!response.ok || !response.body) throw new Error('Feed unavailable');
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > 1024 * 1024) throw new Error('Feed page too large');
    chunks.push(Buffer.from(chunk));
  }
  const data = JSON.parse(Buffer.concat(chunks).toString()) as AdapterPage;
  if (!Array.isArray(data.records) || typeof data.complete !== 'boolean' ||
      (data.nextCursor !== null && typeof data.nextCursor !== 'string') ||
      data.records.some(row => ![row.source, row.sourceRevision, row.title].every(x => typeof x === 'string' && x.trim()) ||
        !Number.isFinite(Date.parse(row.sourceTimestamp)) || !row.payload || typeof row.payload !== 'object' || Array.isArray(row.payload))) {
    throw new Error('Invalid feed page');
  }
  return data;
}
