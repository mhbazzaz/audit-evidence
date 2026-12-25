import { expect, test } from '@playwright/test';

async function signIn(page: import('@playwright/test').Page, username: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Audit readiness', exact: true })).toBeVisible();
}

test('login and critical audit evidence flows', async ({ page }) => {
  test.setTimeout(240_000);
  const stamp = Date.now();
  await signIn(page, 'admin', 'Admin123!');

  await page.getByRole('link', { name: 'Standards' }).click();
  await expect(page.getByRole('heading', { name: 'Standards', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Add standard', exact: true }).click();
  await page.getByLabel('Code').fill(`INT-${stamp}`);
  await page.getByLabel('Name').fill(`Internal control standard ${stamp}`);
  await page.getByLabel('Version').fill('2026');
  await page.getByRole('button', { name: 'Save standard' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.getByLabel('Filter standards').fill(`Internal control standard ${stamp}`);
  await expect(page.getByRole('cell', { name: `Internal control standard ${stamp}` })).toBeVisible();

  await page.getByRole('link', { name: 'Controls', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Controls', exact: true })).toBeVisible();
  await page.getByLabel('Filter controls').fill('CTL-ISMS-01');
  await page.getByRole('link', { name: 'CTL-ISMS-01' }).click();
  await expect(page.getByText('Information security policy approval')).toBeVisible();

  await page.getByRole('link', { name: 'Documents' }).click();
  await expect(page.getByRole('heading', { name: 'Documents', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Upload document', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Title').fill(`Playwright policy note ${stamp}`);
  await page.getByLabel('File').setInputFiles({
    name: 'playwright-policy.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Playwright evidence text for Demo Bank information security policy review.'),
  });
  await page.getByRole('dialog').getByRole('button', { name: 'Upload document' }).click();
  await page.getByLabel('Filter documents').fill(`Playwright policy note ${stamp}`);
  await expect(page.getByRole('link', { name: `Playwright policy note ${stamp}` })).toBeVisible();
  await page.getByRole('link', { name: `Playwright policy note ${stamp}` }).click();
  await expect(page.getByText('Ready').first()).toBeVisible({ timeout: 60_000 });

  await page.getByRole('link', { name: 'Evidence', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Evidence', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Create evidence', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Title').fill(`Playwright evidence pack ${stamp}`);
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByRole('heading', { name: `Playwright evidence pack ${stamp}` })).toBeVisible();
  await page.getByRole('button', { name: 'Map control' }).click();
  await expect(page.getByRole('link', { name: /CTL-/ }).first()).toBeVisible();
  await page.getByLabel('Attach document').selectOption({ label: `Playwright policy note ${stamp}` });
  await page.getByRole('button', { name: 'Attach document' }).click();
  await expect(page.getByRole('link', { name: `Playwright policy note ${stamp}` }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Submit evidence' }).click();
  await expect(page.getByText('Under Review').first()).toBeVisible();
  await expect(page.getByText('Reviewed version 1')).toBeVisible();
  await page.getByRole('link', { name: `Playwright policy note ${stamp}` }).first().click();
  await page.getByLabel('File').setInputFiles({
    name: 'playwright-policy-v2.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Playwright evidence text version two.'),
  });
  await page.getByRole('button', { name: 'Save version' }).click();
  await expect(page.getByText('Version 2').first()).toBeVisible({ timeout: 60_000 });
  await page.getByRole('link', { name: 'Evidence', exact: true }).click();
  await page.getByLabel('Filter evidence').fill(`Playwright evidence pack ${stamp}`);
  await page.getByRole('link', { name: `Playwright evidence pack ${stamp}` }).click();
  await expect(page.getByText('Reviewed version 1')).toBeVisible();
  await expect(page.getByText('A newer version exists. Review still uses the submitted version.')).toBeVisible();
  await expect(page.getByText('You cannot approve a submission you own or submitted.')).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await signIn(page, 'reviewer', 'Reviewer123!');
  await page.getByRole('link', { name: 'Evidence', exact: true }).click();
  await page.getByLabel('Filter evidence').fill(`Playwright evidence pack ${stamp}`);
  await page.getByRole('link', { name: `Playwright evidence pack ${stamp}` }).click();
  await page.getByRole('button', { name: 'Approve evidence' }).click();
  await expect(page.getByText('Approved').first()).toBeVisible();
  await expect(page.getByText('Reviewed version 1')).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await signIn(page, 'admin', 'Admin123!');

  await page.getByRole('link', { name: 'Audits' }).click();
  await expect(page.getByRole('heading', { name: 'Audits', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Create audit', exact: true }).click();
  await page.getByLabel('Name').fill(`Playwright fieldwork audit ${stamp}`);
  await page.getByLabel('Scope').fill('Evidence collection for internet banking');
  await page.getByRole('textbox', { name: 'Start', exact: true }).fill('2026-12-01');
  await page.getByRole('textbox', { name: 'End', exact: true }).fill('2027-01-31');
  await page.getByRole('button', { name: 'Save audit' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.getByLabel('Filter audits', { exact: true }).fill(`Playwright fieldwork audit ${stamp}`);
  await expect(page.getByRole('link', { name: `Playwright fieldwork audit ${stamp}` })).toBeVisible();
  await page.getByRole('link', { name: `Playwright fieldwork audit ${stamp}` }).click();
  const requestForm = page.locator('form').filter({ has: page.getByRole('button', { name: 'Save request' }) });
  await requestForm.locator('textarea[name="evidenceNeeded"]').fill('Latest recovery test report');
  await requestForm.getByRole('textbox', { name: 'Due date', exact: true }).fill('2027-01-15');
  await page.getByRole('button', { name: 'Save request' }).click();
  await expect(page.getByText('Latest recovery test report')).toBeVisible();
  const findingForm = page.locator('form').filter({ has: page.getByRole('button', { name: 'Save finding' }) });
  await findingForm.locator('textarea[name="description"]').fill(`Recovery test report is missing ${stamp}`);
  await findingForm.locator('textarea[name="recommendation"]').fill('Attach the signed recovery report');
  await findingForm.getByRole('textbox', { name: 'Due date', exact: true }).fill('2027-01-20');
  await page.getByRole('button', { name: 'Save finding' }).click();
  await page.getByRole('link', { name: `Recovery test report is missing ${stamp}` }).click();
  await page.getByLabel('Action').fill('Collect the signed recovery report');
  await page.getByRole('textbox', { name: 'Due date', exact: true }).fill('2027-01-18');
  await page.getByRole('button', { name: 'Save remediation' }).click();
  await expect(page.getByText('Collect the signed recovery report')).toBeVisible();

  await page.getByLabel('Search evidence').fill('policy');
  await page.getByLabel('Search evidence').press('Enter');
  await expect(page.getByRole('heading', { name: 'Search', exact: true })).toBeVisible();

  await page.getByRole('link', { name: 'Assistant' }).click();
  await page.getByLabel('Question').fill('Was the information security policy approved?');
  await page.getByRole('button', { name: 'Ask assistant' }).click();
  await expect(page.locator('article').last()).toBeVisible({ timeout: 60_000 });
});

test('one language switch changes direction and survives reload', async ({ page }) => {
  await page.goto('/login');
  const toggle = page.locator('button.lang-switch');
  await expect(toggle).toHaveCount(1);
  await expect(toggle).toHaveText('فارسی');
  await toggle.click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.reload();
  await expect(toggle).toHaveText('English');
  await toggle.click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
});
