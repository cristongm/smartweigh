import { useEffect, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, Line, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '../api'
import { defaultFilters, Filters, fmt, fmtDate, isoDate, nf, useCatalogs } from '../common.jsx'

function Kpi({ label, value, delta }) {
  return (
    <div className="kpi">
      <div className="kpi-dot" />
      <div className="v">{value}</div>
      <div className="l">{label}</div>
      {delta != null && (
        <div className={`d ${delta >= 0 ? 'up' : 'down'}`}>
          {delta >= 0 ? '▲' : '▼'} {nf.format(Math.abs(delta))}% vs período anterior
        </div>
      )}
    </div>
  )
}

const delta = (cur, prev) => (cur != null && prev ? ((cur - prev) / prev) * 100 : null)

export default function Dashboard() {
  const cat = useCatalogs()
  const [filters, setFilters] = useState(defaultFilters())
  const [data, setData] = useState(null)
  const [todayTrips, setTodayTrips] = useState([])
  const [error, setError] = useState('')
  const today = isoDate(new Date())

  useEffect(() => {
    const { preset, group, ...params } = filters
    let active = true
    setError('')
    Promise.all([
      api.dashboard(params),
      api.list('collections', { ...params, date_from: today, date_to: today, status: 'activo' }),
    ]).then(([result, todayCollections]) => {
      if (!active) return
      setData(result)
      setTodayTrips(todayCollections.flatMap((collection) => collection.trips.map((trip) => ({
        ...trip,
        key: `${collection.id}-${trip.number}`,
        vehicle: collection.vehicle,
        route: collection.route,
        vehicle_id: collection.vehicle_id,
      }))))
    }).catch((e) => {
      if (active) setError(e.message)
    })
    return () => { active = false }
  }, [filters, today])

  const k = data?.kpis
  const p = data?.previous
  const chart = (data?.series || []).map((s) => ({ ...s, tons: +(s.kg / 1000).toFixed(2) }))

  return (
    <>
      <div className="page-head">
        <div><h1>Panel de control</h1><small>Monitoreo de recolección · {filters.date_from} a {filters.date_to}</small></div>
      </div>
      <Filters filters={filters} setFilters={setFilters} cat={cat} showGroup />
      {error && <div className="error">{error}</div>}
      {k && (
        <>
          <div className="grid kpis" style={{ marginBottom: 14 }}>
            <Kpi label="Toneladas recolectadas" value={fmt(k.total_tons)} delta={delta(k.total_kg, p?.total_kg)} />
            <Kpi label="Viajes" value={fmt(k.trips)} delta={delta(k.trips, p?.trips)} />
            <Kpi label="Kg promedio / viaje" value={fmt(k.avg_kg_per_trip)} delta={delta(k.avg_kg_per_trip, p?.avg_kg_per_trip)} />
            <Kpi label="Eficiencia (uso de capacidad)" value={fmt(k.efficiency, '%')} delta={delta(k.efficiency, p?.efficiency)} />
          </div>
          <div className="grid two">
            <div className="card">
              <h2>Evolución de recolección</h2>
              {chart.length === 0 ? <p className="muted">Sin datos para los filtros seleccionados.</p> : (
                <ResponsiveContainer width="100%" height={260}>
                  <ComposedChart data={chart}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis yAxisId="l" tick={{ fontSize: 11 }} />
                    <YAxis yAxisId="r" orientation="right" tick={{ fontSize: 11 }} allowDecimals={false} />
                    <Tooltip />
                    <Legend />
                    <Bar yAxisId="l" dataKey="tons" name="Toneladas" fill="var(--accent-text)" radius={[4, 4, 0, 0]} />
                    <Line yAxisId="r" dataKey="trips" name="Viajes" stroke="var(--dark)" strokeWidth={2} dot={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              )}
            </div>
            <div className="card">
              <h2>Pesos por recorrido · hoy ({fmtDate(today)})</h2>
              {todayTrips.length === 0 && <p className="muted">Sin datos de recolección hoy</p>}
              {todayTrips.map((trip) => {
                const capacity = cat.vehicles.find((v) => v.id === trip.vehicle_id)?.capacity_kg
                const exceedsCapacity = trip.weight_kg != null && capacity && trip.weight_kg > capacity
                return (
                <div className="bar-row" key={trip.key}>
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <span>{trip.vehicle} · {trip.route} · Viaje {trip.number}{trip.time ? ` · ${trip.time}` : ''}</span>
                    <small>{trip.weight_kg == null
                      ? 'Sin datos de pesaje'
                      : capacity
                        ? `${nf.format(trip.weight_kg)} kg de ${nf.format(capacity)} kg`
                        : `${nf.format(trip.weight_kg)} kg`}</small>
                  </div>
                  {exceedsCapacity && (
                    <span className="badge warn">Revisar pesaje: supera la capacidad del recorrido</span>
                  )}
                  <div className="track"><div className="fill" style={{ width: `${trip.weight_kg != null && capacity ? Math.min(100, (trip.weight_kg / capacity) * 100) : 0}%` }} /></div>
                </div>
              )})}
            </div>
          </div>
          <div className="grid two even">
            <div className="card">
              <h2>Productividad por sector</h2>
              <ResponsiveContainer width="100%" height={Math.max(120, data.by_sector.length * 50)}>
                <BarChart data={data.by_sector.map((s) => ({ ...s, tons: +(s.kg / 1000).toFixed(2) }))} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="name" width={70} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="tons" name="Toneladas" fill="var(--dark2)" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="card">
              <h2>Productividad por ruta</h2>
              <table>
                <thead><tr><th>Ruta</th><th>Kg</th><th>Viajes</th><th>Kg/viaje</th></tr></thead>
                <tbody>
                  {data.by_route.map((r) => (
                    <tr key={r.name}>
                      <td data-label="Ruta">{r.name}</td>
                      <td data-label="Kg">{nf.format(r.kg)}</td>
                      <td data-label="Viajes">{r.trips}</td>
                      <td data-label="Kg/viaje">{r.trips ? nf.format(r.kg / r.trips) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </>
  )
}
