import { useCallback, useEffect, useState } from 'react'
import { api } from '../api'
import { useAuth } from '../auth.jsx'
import CrudPage from '../components/CrudPage.jsx'
import { daysAgo, fmt, fmtDate, isoDate } from '../common.jsx'

const ACT_STATUS = [
  { value: 'pendiente', label: 'Pendiente' }, { value: 'en_curso', label: 'En curso' }, { value: 'completada', label: 'Completada' },
]

export default function Kpis() {
  const { isAdmin } = useAuth()
  const [range, setRange] = useState({ date_from: daysAgo(29), date_to: isoDate(new Date()) })
  const [data, setData] = useState(null)
  const [baseline, setBaseline] = useState('')
  const [error, setError] = useState('')

  const load = useCallback(() => {
    api.kpis(range).then((d) => { setData(d); setBaseline(d.productivity_baseline ?? '') }).catch((e) => setError(e.message))
  }, [range])
  useEffect(() => { load() }, [load])

  const saveBaseline = async () => {
    try { await api.saveSettings({ productivity_baseline: Number(baseline) }); load() } catch (e) { setError(e.message) }
  }

  return (
    <>
      <div className="page-head"><div><h1>KPI adicionales</h1><small>Calidad de datos, cobertura, productividad, costos e implementación</small></div></div>
      <div className="card filters">
        <label>Desde<input type="date" value={range.date_from} onChange={(e) => setRange({ ...range, date_from: e.target.value })} /></label>
        <label>Hasta<input type="date" value={range.date_to} onChange={(e) => setRange({ ...range, date_to: e.target.value })} /></label>
      </div>
      {error && <div className="error">{error}</div>}
      <div className="grid" style={{ marginBottom: 14 }}>
        {data?.kpis.map((k) => (
          <div key={k.n} className={`card kpi-extra ${k.met == null ? '' : k.met ? 'met' : 'unmet'}`} style={{ marginBottom: 0 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <b>{k.n}. {k.name}</b>
              <span className={`badge ${k.met == null ? '' : k.met ? 'ok' : 'warn'}`}>{k.met == null ? 'Sin datos' : k.met ? 'Meta cumplida' : 'Bajo la meta'}</span>
            </div>
            <div className="kpi"><div className="v">{fmt(k.value, '%')}</div></div>
            <small>{k.formula} · Meta: {k.goal} · {k.frequency}</small>
            <div><small>{k.detail}</small></div>
          </div>
        ))}
      </div>
      {isAdmin && (
        <div className="card">
          <h2>Línea base de productividad (%)</h2>
          <div className="row">
            <input type="number" min="0" max="100" step="0.1" style={{ maxWidth: 140 }} value={baseline} onChange={(e) => setBaseline(e.target.value)} />
            <button className="btn" onClick={saveBaseline}>Guardar</button>
            <small>La meta es +20% sobre esta línea base.</small>
          </div>
        </div>
      )}
      <CrudPage
        resource="costs" title="Costos operacionales" subtitle="Registra costos de línea base (inicial) y actuales por mes"
        fields={[
          { name: 'period', label: 'Período (AAAA-MM)', required: true, placeholder: '2026-11' },
          { name: 'concept', label: 'Concepto', required: true, placeholder: 'Combustible' },
          { name: 'amount', label: 'Monto', type: 'number', required: true },
          { name: 'is_baseline', label: 'Es costo inicial (línea base)', type: 'checkbox' },
        ]}
        columns={[
          { key: 'period', label: 'Período' }, { key: 'concept', label: 'Concepto' },
          { key: 'amount', label: 'Monto', render: (r) => fmt(r.amount) },
          { key: 'is_baseline', label: 'Tipo', render: (r) => <span className={`badge ${r.is_baseline ? 'warn' : 'ok'}`}>{r.is_baseline ? 'Inicial' : 'Actual'}</span> },
        ]}
        onChange={load}
      />
      <CrudPage
        resource="activities" title="Actividades de implementación" subtitle="Seguimiento del proyecto tecnológico" onChange={load}
        fields={[
          { name: 'name', label: 'Actividad', required: true },
          { name: 'responsible', label: 'Responsable' },
          { name: 'due_date', label: 'Fecha compromiso', type: 'date' },
          { name: 'status', label: 'Estado', type: 'select', required: true, options: ACT_STATUS, default: 'pendiente' },
        ]}
        columns={[
          { key: 'name', label: 'Actividad' }, { key: 'responsible', label: 'Responsable' },
          { key: 'due_date', label: 'Fecha', render: (r) => fmtDate(r.due_date) || '—' },
          { key: 'status', label: 'Estado', render: (r) => <span className={`badge ${r.status === 'completada' ? 'ok' : ''}`}>{ACT_STATUS.find((s) => s.value === r.status).label}</span> },
        ]}
      />
    </>
  )
}
