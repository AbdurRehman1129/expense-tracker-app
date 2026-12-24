import { exportCsv, exportPdf } from './export';
import { formatMoney } from './money';

export type Report = {
  title: string;
  subtitle: string;
  summary: [label: string, amount: number][];
  headers: string[];
  /** The last column is the amount. */
  rows: (string | number)[][];
};

export const escapeHtml = (value: string | number) =>
  String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export async function shareReport(format: 'pdf' | 'csv', report: Report): Promise<void> {
  const file = `${report.title} ${report.subtitle}`.replace(/[^\p{L}\p{N}-]+/gu, '_') + '.' + format;
  if (format === 'csv') return exportCsv(file, report.headers, report.rows);

  const row = (cells: (string | number)[], tag: 'td' | 'th') =>
    `<tr>${cells.map((c) => `<${tag}>${escapeHtml(c)}</${tag}>`).join('')}</tr>`;
  const summary = report.summary
    .map(([label, amount]) => `<div class="summary-box"><div class="summary-label">${escapeHtml(label)}</div><div class="summary-amount">${formatMoney(amount)}</div></div>`)
    .join('');
  const body = report.rows.map((r) => row([...r.slice(0, -1), formatMoney(Number(r[r.length - 1]))], 'td')).join('');
  const html = `<div class="summary">${summary}</div><table>${row(report.headers, 'th')}${body}</table>`;
  await exportPdf(file, escapeHtml(report.title), escapeHtml(report.subtitle), html);
}
