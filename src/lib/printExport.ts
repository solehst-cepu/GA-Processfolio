function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface PrintableSection {
  title: string;
  fields?: Array<{ label: string; value: string }>;
  table?: {
    headers: string[];
    rows: string[][];
  };
  imageDataUrl?: string;
}

export function printStructuredDocument(params: {
  docType: string;
  docCode: string;
  title: string;
  subtitle?: string;
  meta: Array<{ label: string; value: string }>;
  sections: PrintableSection[];
}) {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }

  const metaHtml = params.meta
    .map(
      (m) => `
      <div class="meta-item">
        <span class="meta-label">${escapeHtml(m.label)}</span>
        <span class="meta-val">${escapeHtml(m.value || '-')}</span>
      </div>`
    )
    .join('');

  const sectionsHtml = params.sections
    .map((sec, idx) => {
      let inner = '';
      if (sec.fields && sec.fields.length > 0) {
        inner += `<div class="fields-grid">${sec.fields
          .map(
            (f) => `
            <div class="field-box">
              <div class="field-label">${escapeHtml(f.label)}</div>
              <div class="field-value">${escapeHtml(f.value || '-').replace(/\n/g, '<br/>')}</div>
            </div>`
          )
          .join('')}</div>`;
      }
      if (sec.table) {
        inner += `
          <table>
            <thead>
              <tr>${sec.table.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr>
            </thead>
            <tbody>
              ${sec.table.rows
                .map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell || '-')}</td>`).join('')}</tr>`)
                .join('')}
            </tbody>
          </table>`;
      }
      if (sec.imageDataUrl && /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,/i.test(sec.imageDataUrl)) {
        inner += `<div class="diagram-wrap"><img src="${escapeHtml(sec.imageDataUrl)}" alt="Process Flowchart" /></div>`;
      }
      return `
        <section class="doc-section">
          <h3>${idx + 1}. ${escapeHtml(sec.title)}</h3>
          ${inner}
        </section>`;
    })
    .join('');

  doc.open();
  doc.write(`<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(params.docCode)} - ${escapeHtml(params.title)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body { font-family: "DM Sans", "Segoe UI", Arial, sans-serif; color: #0f172a; margin: 0; font-size: 11px; line-height: 1.5; }
    .header-box { border: 1.5px solid #14532d; border-radius: 6px; padding: 14px 16px; margin-bottom: 14px; }
    .header-top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1px solid #cbd5e1; padding-bottom: 8px; margin-bottom: 10px; }
    .brand { font-size: 11px; font-weight: 700; color: #14532d; letter-spacing: 0.04em; text-transform: uppercase; }
    .doc-type { font-size: 10px; font-weight: 700; color: #475569; text-transform: uppercase; }
    h1 { font-size: 16px; margin: 4px 0 2px; color: #0f172a; }
    .subtitle { font-size: 11px; color: #475569; margin: 0; }
    .meta-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px 14px; }
    .meta-item { display: flex; flex-direction: column; }
    .meta-label { font-size: 9px; text-transform: uppercase; color: #64748b; font-weight: 600; }
    .meta-val { font-size: 11px; font-weight: 600; color: #0f172a; }
    .doc-section { margin-bottom: 14px; page-break-inside: avoid; }
    .doc-section h3 { font-size: 12px; font-weight: 700; color: #14532d; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; margin: 0 0 8px; }
    .fields-grid { display: grid; grid-template-columns: 1fr; gap: 8px; }
    .field-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; padding: 7px 10px; }
    .field-label { font-size: 9.5px; font-weight: 700; color: #475569; margin-bottom: 2px; text-transform: uppercase; }
    .field-value { font-size: 11px; color: #0f172a; }
    table { width: 100%; border-collapse: collapse; margin-top: 4px; font-size: 10.5px; }
    th { background: #14532d; color: #ffffff; text-align: left; padding: 6px 8px; font-weight: 600; }
    td { border: 1px solid #cbd5e1; padding: 6px 8px; vertical-align: top; }
    tr:nth-child(even) td { background: #f8fafc; }
    .diagram-wrap { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px; text-align: center; background: #ffffff; }
    .diagram-wrap img { max-width: 100%; max-height: 480px; object-fit: contain; }
    .footer { margin-top: 18px; border-top: 1px solid #cbd5e1; padding-top: 6px; display: flex; justify-content: space-between; font-size: 9.5px; color: #64748b; }
  </style>
</head>
<body>
  <div class="header-box">
    <div class="header-top">
      <div>
        <div class="brand">Sekolah Lazuardi · General Affairs Processfolio</div>
        <h1>${escapeHtml(params.title)}</h1>
        ${params.subtitle ? `<p class="subtitle">${escapeHtml(params.subtitle)}</p>` : ''}
      </div>
      <div class="doc-type">${escapeHtml(params.docType)} · ${escapeHtml(params.docCode)}</div>
    </div>
    <div class="meta-grid">${metaHtml}</div>
  </div>
  ${sectionsHtml}
  <div class="footer">
    <span>Dokumen resmi Lazuardi GA Processfolio</span>
    <span>Dicetak pada ${escapeHtml(new Date().toLocaleString('id-ID'))}</span>
  </div>
</body>
</html>`);
  doc.close();

  const triggerPrint = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 1500);
    }
  };

  setTimeout(triggerPrint, 250);
}

function sanitizeSpreadsheetCell(raw: unknown): string {
  const val = String(raw ?? '');
  if (/^[=+\-@\t\r]/.test(val) && !/^-\d+(\.\d+)?$/.test(val)) {
    return `'${val}`;
  }
  return val;
}

export function exportCsvFile(params: {
  filename: string;
  headers: string[];
  rows: Array<Array<string | number>>;
}): void {
  const escapeCsv = (cell: unknown) => {
    const safe = sanitizeSpreadsheetCell(cell).replace(/"/g, '""');
    return `"${safe}"`;
  };
  const lines = [
    params.headers.map(escapeCsv).join(','),
    ...params.rows.map((row) => row.map(escapeCsv).join(',')),
  ];
  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = params.filename.endsWith('.csv') ? params.filename : `${params.filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportExcelWorkbook(params: {
  filename: string;
  sheetName: string;
  title: string;
  subtitle?: string;
  meta: Array<{ label: string; value: string }>;
  headers: string[];
  rows: Array<Array<string | number>>;
}): void {
  const metaRows = params.meta
    .map(
      (m) =>
        `<tr><td style="font-weight:700;background:#f8fafc;border:1px solid #cbd5e1;">${escapeHtml(
          sanitizeSpreadsheetCell(m.label)
        )}</td><td colspan="${Math.max(1, params.headers.length - 1)}" style="border:1px solid #cbd5e1;">${escapeHtml(
          sanitizeSpreadsheetCell(m.value)
        )}</td></tr>`
    )
    .join('');

  const headerHtml = `<tr>${params.headers
    .map(
      (h) =>
        `<th style="background:#14532d;color:#ffffff;font-weight:700;border:1px solid #14532d;padding:6px 8px;text-align:left;">${escapeHtml(
          sanitizeSpreadsheetCell(h)
        )}</th>`
    )
    .join('')}</tr>`;

  const bodyHtml = params.rows
    .map(
      (row, idx) =>
        `<tr>${row
          .map((cell) => {
            const safe = sanitizeSpreadsheetCell(cell);
            const isNum = typeof cell === 'number' || (/^-?\d+(\.\d+)?$/.test(safe) && safe !== '');
            const bg = idx % 2 === 1 ? '#f8fafc' : '#ffffff';
            return `<td style="border:1px solid #cbd5e1;padding:5px 8px;background:${bg};${
              isNum ? 'mso-number-format:"0.##";text-align:right;' : ''
            }">${escapeHtml(safe)}</td>`;
          })
          .join('')}</tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8" />
<!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>${escapeHtml(
    params.sheetName.slice(0, 31)
  )}</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
</head>
<body>
<table>
  <tr><td colspan="${params.headers.length}" style="font-size:14pt;font-weight:700;color:#14532d;">${escapeHtml(
    sanitizeSpreadsheetCell(params.title)
  )}</td></tr>
  ${
    params.subtitle
      ? `<tr><td colspan="${params.headers.length}" style="font-size:10pt;color:#475569;">${escapeHtml(
          sanitizeSpreadsheetCell(params.subtitle)
        )}</td></tr>`
      : ''
  }
  ${metaRows}
  <tr><td colspan="${params.headers.length}"></td></tr>
  ${headerHtml}
  ${bodyHtml}
</table>
</body>
</html>`;

  const blob = new Blob([`\uFEFF${html}`], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = params.filename.endsWith('.xls') ? params.filename : `${params.filename}.xls`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

