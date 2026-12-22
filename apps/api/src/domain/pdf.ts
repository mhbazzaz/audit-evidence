import PDFDocument from 'pdfkit';

export function simplePdf(title: string, lines: string[]) {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 56 });
    const chunks: Buffer[] = [];
    doc.on('data', chunk => chunks.push(chunk));
    doc.on('error', reject);
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    const rtl = /[\u0600-\u06ff]/.test(title);
    const font = rtl ? require.resolve('@fontsource/vazirmatn/files/vazirmatn-arabic-400-normal.woff') : 'Helvetica';
    const align = rtl ? 'right' : 'left';
    doc.font(font).fontSize(22).fillColor('#16334a').text(title, { align }).moveDown();
    for (const line of lines) {
      const [label, value] = line.split('\t');
      doc.font(font).fontSize(13).fillColor('#385969').text(label, { align });
      if (value) doc.font('Helvetica').fontSize(17).fillColor('#16334a').text(value, { align });
      doc.moveDown();
    }
    doc.end();
  });
}

export function simpleDocx(title: string, lines: string[]) {
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
<w:p><w:r><w:t>${escapeXml(title)}</w:t></w:r></w:p>
${lines.map((line) => `<w:p><w:r><w:t>${escapeXml(line)}</w:t></w:r></w:p>`).join('')}
</w:body></w:document>`;
  return /[\u0600-\u06ff]/.test(title) ? document.replaceAll('<w:p>', '<w:p><w:pPr><w:bidi/></w:pPr>') : document;
}

function escapeXml(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}
