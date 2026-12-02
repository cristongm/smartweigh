import { Fragment, useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../auth.jsx'
import { daysAgo, fmtDate, isoDate, Modal, nf, Select, useCatalogs } from '../common.jsx'

export default function Records() {
  const { canWrite, isAdmin } = useAuth()
  const cat = useCatalogs()
  const [f, setF] = useState({ date_from: daysAgo(29), date_to: isoDate(new Date()), vehicle_id: '', status: '', reviewed: '' })
  const [rows, setRows] = useState([])
  const [open, setOpen] = useState(null)
  const [hist, setHist] = useState(null)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')

  const load = useCallback(() => api.list('collections', f).then(setRows).catch((e) => setError(e.message)), [f])
  useEffect(() => { load() }, [load])

  const act = async (fn) => {
    try { await fn(); load() } catch (e) { setError(e.message) }
  }
  const void_ = (r) => confirm(`¿Anular el registro #${r.id}? Dejará de contar en los indicadores.`) && act(() => api.action('collections', r.id, 'void'))
  const showHistory = async (r) => setHist({ r, items: await api.history(r.id) })

  const term = q.trim().toLowerCase()
  const shown = term
    ? rows.filter((r) => [r.vehicle, r.plate, r.driver, r.route, r.sector, r.notes, String(r.id)].some((v) => (v || '').toLowerCase().includes(term)))
    : rows

  return (
    <>
      <div className="page-head">
        <div><h1>Registros</h1><small>{shown.length} registros</small></div>
        {canWrite && <Link to="/registros/nuevo" className="btn" style={{ textDecoration: 'none' }}>+ Nuevo registro</Link>}
      </div>
      <div className="card filters">
        <label>Desde<input type="date" value={f.date_from} onChange={(e) => setF({ ...f, date_from: e.target.value })} /></label>
        <label>Hasta<input type="date" value={f.date_to} onChange={(e) => setF({ ...f, date_to: e.target.value })} /></label>
        <Select label="Vehículo" value={f.vehicle_id} onChange={(v) => setF({ ...f, vehicle_id: v })} options={cat.vehicles.map((v) => ({ value: v.id, label: v.name || v.plate }))} />
        <Select label="Estado" value={f.status} onChange={(v) => setF({ ...f, status: v })} options={[{ value: 'activo', label: 'Activos' }, { value: 'anulado', label: 'Anulados' }]} />
        <Select label="Revisión" value={f.reviewed} onChange={(v) => setF({ ...f, reviewed: v })} options={[{ value: 'true', label: 'Revisados' }, { value: 'false', label: 'Sin revisar' }]} />
        <label>Buscar<input placeholder="Conductor, ruta, obs…" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      </div>
      {error && <div className="error">{error}</div>}
      <div className="card">
        {shown.length === 0 ? <p className="muted">Sin registros para los filtros seleccionados.</p> : (
          <table>
            <thead><tr><th>#</th><th>Fecha</th><th>Vehículo</th><th>Conductor</th><th>Ruta</th><th>Viajes</th><th>Peso</th><th>Estado</th><th /></tr></thead>
            <tbody>
              {shown.map((r) => (
                <Fragment key={r.id}>
                  <tr style={r.status === 'anulado' ? { opacity: 0.55 } : undefined}>
                    <td data-label="#">{r.id}</td>
                    <td data-label="Fecha">{fmtDate(r.date)}</td>
                    <td data-label="Vehículo">{r.vehicle}</td>
                    <td data-label="Conductor">{r.driver || '—'}</td>
                    <td data-label="Ruta">{r.route} <small>({r.sector})</small></td>
                    <td data-label="Viajes">{r.trips_count}{r.unweighed > 0 && <span className="badge warn" title="Viajes sin pesaje"> {r.unweighed} sin peso</span>}</td>
                    <td data-label="Peso">{nf.format(r.total_kg)} kg</td>
                    <td data-label="Estado">
                      {r.status === 'anulado' ? <span className="badge bad">Anulado</span> : r.reviewed ? <span className="badge ok">Revisado</span> : <span className="badge">Pendiente</span>}
                    </td>
                    <td className="actions">
                      <button className="btn ghost sm" onClick={() => setOpen(open === r.id ? null : r.id)}>{open === r.id ? 'Ocultar' : 'Detalle'}</button>
                      {canWrite && r.status === 'activo' && <Link className="btn ghost sm" style={{ textDecoration: 'none' }} to={`/registros/${r.id}`}>Editar</Link>}
                      {isAdmin && r.status === 'activo' && (
                        <>
                          <button className="btn ghost sm" onClick={() => act(() => api.action('collections', r.id, 'review', { reviewed: !r.reviewed }))}>{r.reviewed ? 'Quitar revisión' : 'Marcar revisado'}</button>
                          <button className="btn danger sm" onClick={() => void_(r)}>Anular</button>
                        </>
                      )}
                    </td>
                  </tr>
                  {open === r.id && (
                    <tr>
                      <td colSpan={9}>
                        <div className="row" style={{ gap: 18 }}>
                          {r.trips.map((t) => (
                            <span key={t.number}>Viaje {t.number}: <b>{t.weight_kg == null ? 'sin pesaje' : `${nf.format(t.weight_kg)} kg`}</b>{t.time && ` (${t.time})`}</span>
                          ))}
                        </div>
                        <small>
                          {r.effective_hours != null && `Horas efectivas ${r.effective_hours}/${r.total_hours} · `}
                          {r.reviewed && `Revisado por ${r.reviewed_by} · `}
                          {r.notes}{' '}
                          <a href="#" onClick={(e) => { e.preventDefault(); showHistory(r) }}>Ver historial</a>
                        </small>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {hist && (
        <Modal title={`Historial · registro #${hist.r.id}`} onClose={() => setHist(null)}>
          {hist.items.length === 0 ? <p className="muted">Sin eventos.</p> : hist.items.map((h, i) => (
            <p key={i}><b>{h.action}</b> · {h.user || '—'} · <small>{new Date(h.at + 'Z').toLocaleString('es-CL')} {h.detail && `· ${h.detail}`}</small></p>
          ))}
        </Modal>
      )}
    </>
  )
}
