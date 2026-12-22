import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('aem.token', 'ui-test'));
  await page.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname;
    const fixtures: Record<string, unknown> = {
      '/api/v1/auth/me': {
        id: 'tester',
        displayName: 'Test reviewer',
        organization: { name: 'Test organization' },
        permissions: ['audit.read', 'workflow.manage', 'risk.read', 'risk.manage', 'search.read', 'ops.read'],
      },
      '/api/v1/risks': {
        items: [{ id: 'r1', title: 'Recovery', code: 'R-1', status: 'OPEN', assessments: [] }],
        page: 1,
        pageCount: 1,
        total: 1,
      },
      '/api/v1/risks/heatmap': { cells: {}, total: 1, drilldown: [] },
    };
    await route.fulfill({ json: fixtures[path] ?? [] });
  });
});

test('saves the approval steps in the order selected by the user', async ({ page }) => {
  await page.goto('/workflows');
  await page.getByRole('button', { name: 'Add workflow' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Code').fill('REV');
  await dialog.getByLabel('Name').fill('Review');
  await dialog.getByRole('button', { name: 'Add step' }).click();
  await dialog.getByLabel('Role 2').fill('Audit Manager');
  await dialog.getByRole('button', { name: 'Move up' }).last().click();
  const post = page.waitForRequest(request => request.method() === 'POST' && request.url().endsWith('/workflow-definitions'));
  await dialog.getByRole('button', { name: 'Save workflow' }).click();
  const steps = (await post).postDataJSON().graph.steps;
  expect(steps.map((step: { assignee?: string }) => step.assignee).filter(Boolean)).toEqual(['Audit Manager', 'Reviewer']);
  await expect(dialog).toBeHidden();
});

test('mobile risk assessment submits the entered values and keeps the language toggle', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/risks');
  await page.getByRole('button', { name: 'Assess risk' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Likelihood').fill('2');
  await dialog.getByLabel('Impact').fill('3');
  await dialog.locator('textarea').fill('Reviewed controls');
  const post = page.waitForRequest(request => request.url().endsWith('/risks/r1/assessments'));
  await dialog.getByRole('button', { name: 'Save assessment' }).click();
  expect((await post).postDataJSON()).toMatchObject({ likelihood: 2, impact: 3, justification: 'Reviewed controls' });
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'فارسی' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('button', { name: 'English' })).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('operations handles an empty license response and refreshes an installed license', async ({ page }) => {
  await page.route('**/api/v1/ready', route => route.fulfill({ json: { dependencies: {} } }));
  await page.route('**/api/v1/ops/license', route => route.fulfill({ status: 200, body: '' }));
  await page.goto('/operations');
  await expect(page.getByText('No license installed.')).toBeVisible();
  await page.route('**/api/v1/ops/license', route => route.fulfill({ json: { status: 'ACTIVE', validUntil: '2028-01-01' } }));
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect(page.getByText(/ACTIVE ·/)).toBeVisible();
});

test('clearing an unsuccessful search restores accessible results without submitting', async ({ page }) => {
  await page.route('**/api/v1/search?*', route => {
    const params = new URL(route.request().url()).searchParams;
    const items = params.get('q') ? [] : [{ documentTitle: 'Evidence policy', content: 'Policy text', page: 1 }];
    return route.fulfill({ json: { items, total: items.length, page: Number(params.get('page')), pageCount: 1 } });
  });
  await page.goto('/search?q=absent');
  const input = page.locator('#global-search');
  await expect(input).toHaveValue('absent');
  await expect(page.getByText('No matching evidence text.')).toBeVisible();
  await input.clear();
  await expect(page).toHaveURL(/\/search$/);
  await expect(page.getByText('Policy text')).toBeVisible();
  await input.fill('missing');
  await input.press('Enter');
  await expect(page.getByText('No matching evidence text.')).toBeVisible();
  await page.goBack();
  await expect(input).toHaveValue('');
  await expect(page.getByText('Policy text')).toBeVisible();
});
