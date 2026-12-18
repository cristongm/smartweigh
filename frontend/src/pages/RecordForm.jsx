import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, ApiError } from '../api'
import { useAuth } from '../auth.jsx'
import { Field, isoDate, nf, useCatalogs } from '../common.jsx'

const emptyForm = () => ({
  date: isoDate(new Date()), vehicle_id: '', driver_id: '', route_id: '', notes: '',
  effective_hours: '', total_hours: '', trips: [{ weight_kg: '', time: '' }],
})

export default function RecordForm() {
  const { id } = useParams()
  const nav = useNavigate()
  const { canWrite } = useAuth()
  const cat = useCatalogs()
  const [form, setForm] = useState(emptyForm())
  const [error, setError] = useState('')
  const [dup, setDup] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!id) return
    api.get('collections', id).then((c) =>
      setForm({
        date: c.date, vehicle_id: c.vehicle_id, driver_id: c.driver_id ?? '', route_id: c.route_id, notes: c.notes,
        effective_hours: c.effective_hours ?? '', total_hours: c.total_hours ?? '',
        trips: c.trips.map((t) => ({ weight_kg: t.weight_kg ?? '', time: t.time ?? '' })),
      }),
    ).catch((e) => setError(e.message))
  }, [id])

  if (!canWrite) return <div className="error">No tienes permisos para crear o editar registros.</div>

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const setTrip = (i, k, v) => setForm({ ...form, trips: form.trips.map((t, j) => (j === i ? { ...t, [k]: v } : t)) })
  const total = form.trips.reduce((s, t) => s + (Number(t.weight_kg) || 0), 0)
  const selectedVehicle = cat.vehicles.find((v) => String(v.id) === String(form.vehicle_id))

  const validate = () => {
    if (!form.date || !form.vehicle_id || !form.route_id) return 'Fecha, vehículo y ruta son obligatorios.'
    if (form.trips.length < 1) return 'Debe haber al menos un viaje.'
    if (form.trips.some((t) => t.weight_kg !== '' && Number(t.weight_kg) < 0)) return 'El peso no puede ser negativo.'
    if (selectedVehicle && form.trips.some((t) => t.weight_kg !== '' && Number(t.weight_kg) > selectedVehicle.capacity_kg))
      return `El peso de cada viaje no puede superar la capacidad máxima de ${nf.format(selectedVehicle.capacity_kg)} kg.`
    if (form.total_hours !== '' && form.effective_hours !== '' && Number(form.effective_hours) > Number(form.total_hours))
      return 'Las horas efectivas no pueden superar las horas totales.'
    return ''
  }

  const save = async (force = false) => {
    const v = validate()
    if (v) return setError(v)
    setBusy(true)
    setError('')
    setDup('')
    const body = {
      date: form.date,
      vehicle_id: Number(form.vehicle_id),
      driver_id: form.driver_id ? Number(form.driver_id) : null,
      route_id: Number(form.route_id),
      notes: form.notes,
      effective_hours: form.effective_hours === '' ? null : Number(form.effective_hours),
      total_hours: form.total_hours === '' ? null : Number(form.total_hours),
      trips: form.trips.map((t) => ({ weight_kg: t.weight_kg === '' ? null : Number(t.weight_kg), time: t.time || null })),
    }
    try {
      if (id) await api.update('collections', id, body, { force })
      else await api.create('collections', body, { force })
      nav('/registros')
    } catch (e) {
      if (e instanceof ApiError && e.code === 'duplicate') setDup(e.message)
      else setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const activeRoutes = cat.routes.filter((r) => r.status === 'activo' || r.id === form.route_id)
  return (
    <>
      <div className="page-head"><div><h1>{id ? `Editar registro #${id}` : 'Nuevo registro de recolección'}</h1></div></div>
      <form className="card" onSubmit={(e) => { e.preventDefault(); save(false) }}>
        {error && <div className="error">{error}</div>}
        {dup && (
          <div className="notice">
            {dup} ¿Guardar de todos modos?{' '}
            <button type="button" className="btn sm" onClick={() => save(true)}>Guardar igualmente</button>
          </div>
        )}
        <div className="form-grid">
          <Field label="Fecha"><input type="date" required value={form.date} onChange={set('date')} /></Field>
          <Field label="Vehículo">
            <select required value={form.vehicle_id} onChange={set('vehicle_id')}>
              <option value="">Seleccionar…</option>
              {cat.vehicles.filter((v) => v.status === 'activo' || v.id === form.vehicle_id).map((v) => (
                <option key={v.id} value={v.id}>{v.name || v.plate} · {v.plate} · {nf.format(v.capacity_kg)} kg</option>
              ))}
            </select>
          </Field>
          <Field label="Conductor">
            <select value={form.driver_id} onChange={set('driver_id')}>
              <option value="">Sin asignar</option>
              {cat.drivers.filter((d) => d.status === 'activo' || d.id === form.driver_id).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </Field>
          <Field label="Ruta / sector">
            <select required value={form.route_id} onChange={set('route_id')}>
              <option value="">Seleccionar…</option>
              {cat.sectors.map((s) => (
                <optgroup key={s.id} label={s.name}>
                  {activeRoutes.filter((r) => r.sector_id === s.id).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </optgroup>
              ))}
            </select>
          </Field>
          <Field label="Horas efectivas (opcional)"><input type="number" min="0" step="0.1" value={form.effective_hours} onChange={set('effective_hours')} /></Field>
          <Field label="Horas totales de jornada (opcional)"><input type="number" min="0.1" step="0.1" value={form.total_hours} onChange={set('total_hours')} /></Field>
        </div>

        <h2 style={{ marginTop: 18 }}>Viajes ({form.trips.length})</h2>
        <small>
          Peso por viaje en kg{selectedVehicle ? ` (máximo ${nf.format(selectedVehicle.capacity_kg)} kg)` : ''}.
          Deja vacío si el viaje no tiene pesaje registrado.
        </small>
        <div style={{ marginTop: 8 }}>
          {form.trips.map((t, i) => (
            <div className="trip-row" key={i}>
              <b>{i + 1}</b>
              <input type="number" inputMode="decimal" min="0" max={selectedVehicle?.capacity_kg} step="any" placeholder="Peso (kg)" value={t.weight_kg} onChange={(e) => setTrip(i, 'weight_kg', e.target.value)} />
              <input type="time" value={t.time} onChange={(e) => setTrip(i, 'time', e.target.value)} />
              <button type="button" className="btn ghost sm" disabled={form.trips.length === 1} onClick={() => setForm({ ...form, trips: form.trips.filter((_, j) => j !== i) })}>✕</button>
            </div>
          ))}
          <button type="button" className="btn ghost sm" onClick={() => setForm({ ...form, trips: [...form.trips, { weight_kg: '', time: '' }] })}>+ Agregar viaje</button>
        </div>
        <div className="total-box"><span>Suma de viajes</span><span>{nf.format(total)} kg ({nf.format(total / 1000)} t)</span></div>

        <div style={{ marginTop: 14 }}><Field label="Observaciones"><textarea rows={2} value={form.notes} onChange={set('notes')} /></Field></div>
        <div className="row" style={{ marginTop: 16 }}>
          <button className="btn" disabled={busy}>{busy ? 'Guardando…' : 'Guardar registro'}</button>
          <button type="button" className="btn ghost" onClick={() => nav('/registros')}>Cancelar</button>
        </div>
      </form>
    </>
  )
}
