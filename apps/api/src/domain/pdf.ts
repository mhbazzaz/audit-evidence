export function simplePdf(title: string, lines: string[]) {
  const text = [title, ...lines].map((line) => line.replace(/[()\\]/g, ' ')).join(' | ');
  const stream = `BT /F1 12 Tf 50 750 Td (${text.slice(0, 180)}) Tj ET`;
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
    `4 0 obj << /Length ${stream.length} >> stream\n${stream}\nendstream endobj`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
  ];
  let offset = 9;
  const xref = ['0000000000 65535 f '];
  const body = objects
    .map((object) => {
      const current = offset;
      offset += object.length + 1;
      xref.push(`${String(current).padStart(10, '0')} 00000 n `);
      return object;
    })
    .join('\n');
  return Buffer.from(`%PDF-1.4\n${body}\nxref\n0 6\n${xref.join('\n')}\ntrailer << /Size 6 /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF`);
}

export function simpleDocx(title: string, lines: string[]) {
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
<w:p><w:r><w:t>${escapeXml(title)}</w:t></w:r></w:p>
${lines.map((line) => `<w:p><w:r><w:t>${escapeXml(line)}</w:t></w:r></w:p>`).join('')}
</w:body></w:document>`;
  return document;
}

function escapeXml(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}
