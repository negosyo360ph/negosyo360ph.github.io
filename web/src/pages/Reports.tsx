import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { BarChart3, FileDown, FileSpreadsheet, FileText, Printer } from 'lucide-react'
import { useSession } from '../lib/session'
import { can } from '../lib/auth'
import { buildReport, presetRange, REPORTS, type Report, type ReportId } from '../lib/reports'
import { exportCsv, exportExcel, exportPdf, fileBase, fmtCell, printReport } from '../lib/exporters'
import { dayKey, money } from '../lib/format'
import { Card, Empty } from '../components/ui'
import type { ModuleKey } from '../lib/businessTypes'

const PRESETS = [['today', 'Today'], ['yesterday', 'Yesterday'], ['7d', 'Last 7 days'], ['month', 'This month'], ['lastmonth', 'Last month'], ['custom', 'Custom']] as const

export default function Reports() {
  const { user, business, modules } = useSession()
  const manager = can.seeProfit(user.role)
  const available = REPORTS.filter((r) => (manager || !r.managerOnly) && (!r.module || modules[r.module as ModuleKey]))
  const [id, setId] = useState<ReportId>('sales')
  const [preset, setPreset] = useState<string>('month')
  const [custom, setCustom] = useState({ from: dayKey().slice(0, 8) + '01', to: dayKey() })
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState('')

  const range = presetRange(preset, custom)
  const meta = REPORTS.find((r) => r.id === id)!
  const report = useLiveQuery(() => buildReport(id, range, manager), [id, preset, custom.from, custom.to, manager])
  useEffect(() => setMsg(''), [id, preset])

  const run = async (label: string, fn: () => Promise<string> | string | void) => {
    setBusy(label); setMsg('')
    try { const m = await fn(); if (typeof m === 'string') setMsg(m) } catch (e) { setMsg(`Could not export: ${(e as Error).message}`) }
    setBusy('')
  }
  const exportAll = () => run('all', async () => {
    const rs: Report[] = []
    for (const r of available) rs.push(await buildReport(r.id, range, manager))
    return exportExcel(rs, business.name, `${fileBase(business.name, { ...rs[0], title: 'all-reports' })}`)
  })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Reports</h1>
        <button className="btn-ghost" disabled={!!busy} onClick={exportAll}><FileSpreadsheet size={18} /> {busy === 'all' ? 'Preparing…' : 'All reports to Excel'}</button>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {available.map((r) => (
          <button key={r.id} onClick={() => setId(r.id)} className={`shrink-0 rounded-xl border px-3 py-2 text-left ${id === r.id ? 'border-brand-600 bg-brand-50' : 'border-slate-200 bg-white'}`}>
            <span className={`block text-sm font-semibold ${id === r.id ? 'text-brand-800' : 'text-slate-800'}`}>{r.title}</span>
            <span className="block text-xs text-slate-500">{r.text}</span>
          </button>
        ))}
      </div>

      {meta.needsRange && (
        <Card className="flex flex-wrap items-center gap-2 p-3">
          {PRESETS.map(([k, l]) => (
            <button key={k} onClick={() => setPreset(k)} className={`rounded-full px-3 py-1.5 text-sm font-medium ${preset === k ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-600'}`}>{l}</button>
          ))}
          {preset === 'custom' && (
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <input type="date" className="input w-auto" value={custom.from} max={custom.to} onChange={(e) => e.target.value && setCustom({ ...custom, from: e.target.value })} aria-label="From" />
              <span className="text-sm text-slate-500">to</span>
              <input type="date" className="input w-auto" value={custom.to} min={custom.from} max={dayKey()} onChange={(e) => e.target.value && setCustom({ ...custom, to: e.target.value })} aria-label="To" />
            </div>
          )}
        </Card>
      )}

      {!report ? <p className="text-slate-400">Computing…</p> : (
        <>
          <Card className="p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h2 className="text-lg font-bold">{report.title}</h2><p className="text-sm text-slate-500">{report.period}</p></div>
              <div className="flex flex-wrap gap-2">
                <button className="btn-primary px-3" disabled={!!busy} onClick={() => run('pdf', () => exportPdf(report, business.name))}><FileText size={17} /> {busy === 'pdf' ? 'Making PDF…' : 'PDF'}</button>
                <button className="btn-ghost px-3" disabled={!!busy} onClick={() => run('xlsx', () => exportExcel([report], business.name, fileBase(business.name, report)))}><FileSpreadsheet size={17} /> Excel</button>
                <button className="btn-ghost px-3" onClick={() => run('csv', () => exportCsv(report, business.name))}><FileDown size={17} /> CSV</button>
                <button className="btn-ghost px-3" onClick={() => printReport(report, business.name)}><Printer size={17} /> Print</button>
              </div>
            </div>
            {msg && <p className="mt-2 text-sm font-medium text-emerald-700" role="status">{msg}</p>}
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {report.summary.map((s) => (
                <div key={s.label} className="rounded-xl bg-slate-50 p-3">
                  <p className="text-xs text-slate-500">{s.label}</p>
                  <p className={`text-lg font-bold tabular-nums ${s.tone === 'bad' && s.value ? 'text-red-600' : s.tone === 'good' ? 'text-emerald-700' : 'text-slate-900'}`}>{s.kind === 'money' ? money(s.value) : s.value.toLocaleString('en-PH')}</p>
                </div>
              ))}
            </div>
          </Card>

          {report.tables.every((t) => t.rows.length === 0) ? (
            <Card><Empty icon={<BarChart3 />} title="Nothing to show for this period" text="Try a different date range." /></Card>
          ) : report.tables.filter((t) => t.rows.length).map((t) => (
            <Card key={t.title} className="overflow-hidden">
              <h3 className="border-b border-slate-100 px-4 py-3 font-semibold">{t.title}</h3>
              <div className="max-h-[60vh] overflow-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-slate-50"><tr>{t.columns.map((c) => <th key={c.label} className={`whitespace-nowrap px-3 py-2 text-xs font-semibold text-slate-500 ${c.kind ? 'text-right' : 'text-left'}`}>{c.label}</th>)}</tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {t.rows.map((row, i) => (
                      <tr key={i}>{row.map((v, j) => <td key={j} className={`px-3 py-2 ${t.columns[j]?.kind ? 'whitespace-nowrap text-right tabular-nums' : ''} ${typeof v === 'number' && v < 0 ? 'text-red-600' : ''}`}>{fmtCell(v, t.columns[j])}</td>)}</tr>
                    ))}
                  </tbody>
                  {t.totals && <tfoot className="bg-brand-50 font-semibold"><tr>{t.totals.map((v, j) => <td key={j} className={`px-3 py-2 ${t.columns[j]?.kind ? 'whitespace-nowrap text-right tabular-nums' : ''}`}>{fmtCell(v, t.columns[j])}</td>)}</tr></tfoot>}
                </table>
              </div>
              {t.note && <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">{t.note}</p>}
            </Card>
          ))}
        </>
      )}
    </div>
  )
}
