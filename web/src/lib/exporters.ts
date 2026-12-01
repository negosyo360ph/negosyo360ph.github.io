import type { Cell, Column, Report, Table } from './reports'
import { downloadFile } from './backup'

/** Free, offline exporters: CSV (built in), Excel (write-excel-file, MIT), PDF (jsPDF, MIT), print (browser/Android). */

/** Stops spreadsheet formula injection: text that starts with = + - @ is kept as plain text. */
export const safeText = (v: string) => (/^[=+\-@\t\r]/.test(v) ? `'${v}` : v)

const peso = (n: number) => n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const fmtCell = (v: Cell, c?: Column) => (typeof v === 'number' ? (c?.kind === 'money' ? peso(v) : v.toLocaleString('en-PH', { maximumFractionDigits: 2 })) : v)
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
export const fileBase = (business: string, r: Report) => `${slug(business)}-${slug(r.title)}-${slug(r.period).slice(0, 40)}`

type Bridge = { saveBase64?: (n: string, b: string, m: string) => string; saveFile?: unknown; printHtml?: (t: string, h: string) => void }
const android = () => (window as unknown as { N360Android?: Bridge }).N360Android

export async function saveBlob(name: string, blob: Blob): Promise<string> {
  const bridge = android()
  if (bridge?.saveFile) {
    if (!bridge.saveBase64) return 'Update the Negosyo360 app to save PDF and Excel files on this phone.'
    const buf = new Uint8Array(await blob.arrayBuffer())
    let bin = ''
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000))
    return bridge.saveBase64(name, btoa(bin), blob.type)
  }
  const url = URL.createObjectURL(blob)
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  return `Saved ${name} to your Downloads.`
}

export function toCsv(r: Report, business: string): string {
  const q = (v: Cell) => (typeof v === 'number' ? String(v) : `"${safeText(String(v)).replace(/"/g, '""')}"`)
  const lines = [[business], [r.title], [r.period], []].map((l) => l.map(q).join(','))
  for (const s of r.summary) lines.push([q(s.label), q(s.value)].join(','))
  for (const t of r.tables) {
    lines.push('', q(t.title), t.columns.map((c) => q(c.label)).join(','))
    for (const row of t.rows) lines.push(row.map(q).join(','))
    if (t.totals) lines.push(t.totals.map(q).join(','))
  }
  return '﻿' + lines.join('\r\n') // BOM so Excel shows ₱ and ñ correctly
}

export function exportCsv(r: Report, business: string) {
  return downloadFile(`${fileBase(business, r)}.csv`, toCsv(r, business), 'text/csv')
}

export async function exportExcel(reports: Report[], business: string, name: string) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser')
  const used = new Set<string>()
  const sheetName = (s: string) => {
    let n = s.replace(/[\\/?*[\]:]/g, '').slice(0, 31) || 'Sheet'
    let i = 2
    while (used.has(n)) n = `${n.slice(0, 28)} ${i++}`
    used.add(n); return n
  }
  const cell = (v: Cell, c?: Column, bold = false) =>
    typeof v === 'number' ? { value: v, type: Number, format: c?.kind === 'money' ? '#,##0.00' : '#,##0.##', fontWeight: bold ? 'bold' as const : undefined }
      : { value: safeText(v), type: String, fontWeight: bold ? 'bold' as const : undefined }
  const sheets = reports.flatMap((r) => {
    const summary = {
      sheet: sheetName(r.title),
      data: [[cell(business, undefined, true)], [cell(r.title, undefined, true)], [cell(r.period)], [],
        ...r.summary.map((s) => [cell(s.label), cell(s.value, { label: '', kind: s.kind })])],
      columns: [{ width: 34 }, { width: 18 }],
    }
    const tables = r.tables.map((t: Table) => ({
      sheet: sheetName(reports.length > 1 ? `${r.title.split(' ')[0]} - ${t.title}` : t.title),
      data: [t.columns.map((c) => cell(c.label, undefined, true)), ...t.rows.map((row) => row.map((v, i) => cell(v, t.columns[i]))), ...(t.totals ? [t.totals.map((v, i) => cell(v, t.columns[i], true))] : [])],
      columns: t.columns.map((c, i) => ({ width: i === 0 ? 30 : c.kind ? 14 : 20 })),
      stickyRowsCount: 1,
    }))
    return [summary, ...tables]
  })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const blob = await (writeXlsxFile as any)(sheets).toBlob()
  return saveBlob(`${name}.xlsx`, new Blob([blob], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
}

export async function exportPdf(r: Report, business: string) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const wide = r.tables.some((t) => t.columns.length > 6)
  const doc = new jsPDF({ orientation: wide ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' })
  const W = doc.internal.pageSize.getWidth()
  const teal: [number, number, number] = [15, 118, 110]
  // jsPDF's built-in fonts have no ₱ sign, so PDFs use "PHP".
  const money = (n: number) => `PHP ${peso(n)}`
  const pdfCell = (v: Cell, c?: Column) => (typeof v === 'number' && c?.kind === 'money' ? peso(v) : String(fmtCell(v, c)))

  doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.setTextColor(...teal); doc.text(business, 40, 48)
  doc.setFontSize(12); doc.setTextColor(30); doc.text(r.title, 40, 68)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(100); doc.text(r.period, 40, 84)
  let y = 108
  const colW = (W - 80) / Math.min(4, r.summary.length || 1)
  r.summary.forEach((s, i) => {
    const x = 40 + (i % 4) * colW
    if (i && i % 4 === 0) y += 40
    doc.setFontSize(8); doc.setTextColor(110); doc.text(s.label.toUpperCase(), x, y)
    doc.setFontSize(12); doc.setTextColor(20); doc.setFont('helvetica', 'bold')
    doc.text(s.kind === 'money' ? money(s.value) : s.value.toLocaleString('en-PH'), x, y + 16); doc.setFont('helvetica', 'normal')
  })
  y += 40
  for (const t of r.tables) {
    if (y > doc.internal.pageSize.getHeight() - 100) { doc.addPage(); y = 50 }
    doc.setFontSize(11); doc.setTextColor(20); doc.setFont('helvetica', 'bold'); doc.text(t.title, 40, y); doc.setFont('helvetica', 'normal')
    autoTable(doc, {
      startY: y + 8,
      head: [t.columns.map((c) => (c.kind === 'money' ? `${c.label} (PHP)` : c.label))],
      body: t.rows.map((row) => row.map((v, i) => pdfCell(v, t.columns[i]))),
      foot: t.totals ? [t.totals.map((v, i) => pdfCell(v, t.columns[i]))] : undefined,
      theme: 'striped', styles: { fontSize: 8.5, cellPadding: 4 },
      headStyles: { fillColor: teal }, footStyles: { fillColor: [230, 245, 243], textColor: 20, fontStyle: 'bold' },
      didParseCell: (d) => { if (t.columns[d.column.index]?.kind) d.cell.styles.halign = 'right' },
      margin: { left: 40, right: 40 },
    })
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 14
    if (t.note) { doc.setFontSize(8); doc.setTextColor(110); doc.text(doc.splitTextToSize(t.note, W - 80), 40, y); y += 24 }
    y += 10
  }
  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i); doc.setFontSize(8); doc.setTextColor(140)
    doc.text(`Generated by Negosyo360 · ${new Date().toLocaleString('en-PH')} · Page ${i} of ${pages}`, 40, doc.internal.pageSize.getHeight() - 20)
  }
  return saveBlob(`${fileBase(business, r)}.pdf`, doc.output('blob'))
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

export function reportHtml(r: Report, business: string) {
  const fmt = (v: Cell, c?: Column) => esc(String(typeof v === 'number' && c?.kind === 'money' ? `₱${peso(v)}` : fmtCell(v, c)))
  const tables = r.tables.map((t) => `
    <h3>${esc(t.title)}</h3>
    <table><thead><tr>${t.columns.map((c) => `<th class="${c.kind ? 'n' : ''}">${esc(c.label)}</th>`).join('')}</tr></thead>
    <tbody>${t.rows.map((row) => `<tr>${row.map((v, i) => `<td class="${t.columns[i]?.kind ? 'n' : ''}">${fmt(v, t.columns[i])}</td>`).join('')}</tr>`).join('')}</tbody>
    ${t.totals ? `<tfoot><tr>${t.totals.map((v, i) => `<td class="${t.columns[i]?.kind ? 'n' : ''}">${fmt(v, t.columns[i])}</td>`).join('')}</tr></tfoot>` : ''}</table>
    ${t.note ? `<p class="note">${esc(t.note)}</p>` : ''}`).join('')
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(r.title)}</title><style>
    body{font:11px/1.4 -apple-system,Segoe UI,Roboto,sans-serif;color:#111;margin:18px}
    h1{font-size:16px;margin:0;color:#0f766e}h2{font-size:13px;margin:2px 0}p.p{color:#555;margin:0 0 10px}
    .s{display:flex;flex-wrap:wrap;gap:16px;margin:8px 0 12px}.s div{min-width:110px}.s b{display:block;font-size:13px}
    h3{font-size:12px;margin:14px 0 4px}table{width:100%;border-collapse:collapse}th,td{padding:3px 6px;border-bottom:1px solid #ddd;text-align:left}
    th{background:#0f766e;color:#fff}.n{text-align:right;white-space:nowrap}tfoot td{font-weight:bold;background:#e6f5f3}.note{color:#666;font-size:10px}
  </style></head><body><h1>${esc(business)}</h1><h2>${esc(r.title)}</h2><p class="p">${esc(r.period)}</p>
  <div class="s">${r.summary.map((s) => `<div>${esc(s.label)}<b>${s.kind === 'money' ? `₱${peso(s.value)}` : s.value.toLocaleString('en-PH')}</b></div>`).join('')}</div>
  ${tables}<p class="note">Generated by Negosyo360 · ${new Date().toLocaleString('en-PH')}</p></body></html>`
}

export function printReport(r: Report, business: string) {
  const html = reportHtml(r, business)
  const bridge = android()
  if (bridge?.printHtml) return bridge.printHtml(r.title, html)
  const frame = Object.assign(document.createElement('iframe'), { style: 'position:fixed;width:0;height:0;border:0;right:0;bottom:0' }) as HTMLIFrameElement
  document.body.appendChild(frame)
  frame.contentDocument!.open(); frame.contentDocument!.write(html); frame.contentDocument!.close()
  setTimeout(() => { frame.contentWindow!.focus(); frame.contentWindow!.print(); setTimeout(() => frame.remove(), 1000) }, 250)
}
