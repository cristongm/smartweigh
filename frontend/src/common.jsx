import { useEffect, useState } from 'react'
import { api } from './api'

export const nf = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 1 })
export const fmt = (v, suffix = '') => (v == null ? 'Sin datos' : `${nf.format(v)}${suffix}`)
export const fmtDate = (iso) => (iso ? iso.split('-').reverse().join('/') : '')
export const isoDate = (d) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
  return z.toISOString().slice(0, 10)
}
export const daysAgo = (n) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return isoDate(d)
}

export function useCatalogs() {
  const [data, setData] = useState({ vehicles: [], drivers: [], routes: [], sectors: [] })
  useEffect(() => {
    Promise.all(['vehicles', 'drivers', 'routes', 'sectors'].map((r) => api.list(r))).then(
      ([vehicles, drivers, routes, sectors]) => setData({ vehicles, drivers, routes, sectors }),
    )
  }, [])
  return data
}

export function Modal({ title, onClose, children }) {
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="page-head">
          <h2>{title}</h2>
          <button className="btn ghost sm" onClick={onClose}>Cerrar</button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Field({ label, children }) {
  return (
    <label>
      {label}
      {children}
    </label>
  )
}

export function Select({ label, value, onChange, options, placeholder = 'Todos', className }) {
  return (
    <label className={className}>
      {label}
      <select value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
        {placeholder !== null && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  )
}

export function Filters({ filters, setFilters, cat, showGroup }) {
  const set = (k) => (v) => setFilters((f) => ({ ...f, [k]: v }))
  const preset = (v) => {
    if (v === 'custom') return setFilters((f) => ({ ...f, preset: v }))
    const today = new Date()
    let from = daysAgo(Number(v) - 1)
    if (v === 'month') from = isoDate(new Date(today.getFullYear(), today.getMonth(), 1))
    setFilters((f) => ({ ...f, preset: v, date_from: from, date_to: isoDate(today) }))
  }
  return (
    <div className="card filters">
      <Select
        className="wide" label="Período" value={filters.preset} onChange={preset} placeholder={null}
        options={[
          { value: '7', label: 'Últimos 7 días' }, { value: '30', label: 'Últimos 30 días' },
          { value: '90', label: 'Últimos 90 días' }, { value: 'month', label: 'Este mes' },
          { value: 'custom', label: 'Personalizado' },
        ]}
      />
      {filters.preset === 'custom' && (
        <>
          <Field label="Desde"><input type="date" value={filters.date_from} onChange={(e) => set('date_from')(e.target.value)} /></Field>
          <Field label="Hasta"><input type="date" value={filters.date_to} onChange={(e) => set('date_to')(e.target.value)} /></Field>
        </>
      )}
      <Select label="Vehículo" value={filters.vehicle_id} onChange={set('vehicle_id')}
        options={cat.vehicles.map((v) => ({ value: v.id, label: v.name || v.plate }))} />
      <Select label="Sector" value={filters.sector_id} onChange={set('sector_id')}
        options={cat.sectors.map((s) => ({ value: s.id, label: s.name }))} />
      <Select label="Ruta" value={filters.route_id} onChange={set('route_id')}
        options={cat.routes.map((r) => ({ value: r.id, label: r.name }))} />
      {showGroup && (
        <Select label="Agrupar por" value={filters.group} onChange={set('group')} placeholder={null}
          options={[{ value: 'day', label: 'Día' }, { value: 'week', label: 'Semana' }, { value: 'month', label: 'Mes' }]} />
      )}
    </div>
  )
}

export const defaultFilters = () => ({
  preset: '30', date_from: daysAgo(29), date_to: isoDate(new Date()),
  vehicle_id: '', sector_id: '', route_id: '', group: 'day',
})

export function download(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
