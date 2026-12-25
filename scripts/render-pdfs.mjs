import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = path.resolve(import.meta.dirname, '..');
const outDir = path.join(root, 'docs/pdf');
const jobs = [
  ['proposal-fa.html', 'Audit-Evidence-Founder-Proposal-FA.pdf'],
  ['guide-fa.html', 'Audit-Evidence-Guide-FA.pdf'],
  ['guide-en.html', 'Audit-Evidence-Guide-EN.pdf'],
];

await mkdir(outDir, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();

for (const [source, target] of jobs) {
  await page.goto(pathToFileURL(path.join(outDir, source)).href, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  const proposal = source === 'proposal-fa.html';
  await page.pdf({
    path: path.join(outDir, target),
    format: 'A4',
    printBackground: true,
    displayHeaderFooter: proposal,
    headerTemplate: proposal
      ? '<div></div>'
      : undefined,
    footerTemplate: proposal
      ? `<div style="width:100%;font-size:9px;color:#576966;padding:0 14mm;direction:rtl;font-family:Tahoma,sans-serif;display:flex;justify-content:space-between;">
          <span>پیشنهاد محصول · سامانه مدیریت شواهد ممیزی</span>
          <span class="pageNumber"></span>
        </div>`
      : undefined,
    margin: proposal
      ? { top: '14mm', bottom: '16mm', left: '12mm', right: '12mm' }
      : { top: '12mm', bottom: '14mm', left: '10mm', right: '10mm' },
  });
  console.log(target);
}

await browser.close();
