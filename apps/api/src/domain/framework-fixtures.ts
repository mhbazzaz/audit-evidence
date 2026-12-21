export type FrameworkFixture = {
  code: string;
  version: string;
  name: string;
  provenance: string;
  edition: string;
  effectiveDate: string;
  requirements: Array<{ code: string; title: string; description: string }>;
  controls: Array<{ code: string; title: string; description: string; requirement: string }>;
};

const SYNTHETIC = 'Synthetic fixture. Official or licensed framework text is not bundled.';

export const FRAMEWORK_FIXTURES: FrameworkFixture[] = [
  fixture('ISO27001', '2022-SYN', 'ISO/IEC 27001', '2022', [
    ['A.5.15', 'Access control', 'Access to information is restricted.'],
    ['A.8.2', 'Privileged access rights', 'Privileged access is allocated and reviewed.'],
  ]),
  fixture('ISO27002', '2022-SYN', 'ISO/IEC 27002', '2022', [
    ['5.15', 'Access control', 'Rules to control physical and logical access are established.'],
    ['8.2', 'Privileged access rights', 'Allocation of privileged access is restricted and managed.'],
  ]),
  fixture('ISO22301', '2019-SYN', 'ISO 22301', '2019', [
    ['8.4', 'Business continuity plans', 'Documented procedures restore critical services.'],
  ]),
  fixture('ISO27701', '2019-SYN', 'ISO/IEC 27701', '2019', [
    ['7.2.2', 'Identify lawful basis', 'The organization records the basis for processing personal data.'],
  ]),
  fixture('NIST-CSF', '2.0-SYN', 'NIST Cybersecurity Framework', '2.0', [
    ['PR.AA-05', 'Access permissions', 'Access permissions are managed and reviewed.'],
  ]),
  fixture('NIST-800-53', 'REV5-SYN', 'NIST SP 800-53', 'Rev 5', [
    ['AC-2', 'Account management', 'The organization manages system accounts.'],
    ['AC-6', 'Least privilege', 'The organization employs least privilege.'],
  ]),
  fixture('PCI-DSS', '4.0-SYN', 'PCI DSS', '4.0', [
    ['7.2.1', 'Access control model', 'An access control model is defined for system components.'],
  ]),
  fixture('CIS', '8.1-SYN', 'CIS Controls', '8.1', [
    ['5.4', 'Restrict administrator privileges', 'Administrator privileges are dedicated and reviewed.'],
  ]),
  fixture('COBIT', '2019-SYN', 'COBIT', '2019', [
    ['DSS05.04', 'Manage user identity and access', 'User access rights are maintained.'],
  ]),
  fixture('SWIFT-CSCF', '2024-SYN', 'SWIFT CSCF', '2024', [
    ['1.2', 'Privileged account control', 'Privileged accounts are controlled. Synthetic control title only.'],
  ]),
  fixture('AFTA', 'SYN', 'AFTA', 'synthetic', [
    ['AFTA-AC-1', 'Access governance', 'Synthetic AFTA-style access governance requirement. Official text is not bundled.'],
  ]),
  fixture('CBI-BANK', 'SYN', 'Iranian banking regulations', 'synthetic', [
    ['CBI-IT-7', 'Privileged access review', 'Synthetic banking circular requirement. Official text is not bundled.'],
  ]),
  fixture('INTERNAL', '1.0-SYN', 'Internal standard', '1.0', [
    ['INT-AC-1', 'Internal privileged review', 'The organization reviews privileged access each quarter.'],
  ]),
];

function fixture(
  code: string,
  version: string,
  name: string,
  edition: string,
  rows: Array<[string, string, string]>,
): FrameworkFixture {
  return {
    code,
    version,
    name,
    provenance: SYNTHETIC,
    edition,
    effectiveDate: '2026-01-01',
    requirements: rows.map(([req, title, description]) => ({ code: req, title, description })),
    controls: rows.map(([req, title, description]) => ({
      code: `${code}-${req}`,
      title,
      description,
      requirement: req,
    })),
  };
}

export function fixtureByCode(code: string, version?: string) {
  return FRAMEWORK_FIXTURES.find((item) => item.code === code && (!version || item.version === version));
}
