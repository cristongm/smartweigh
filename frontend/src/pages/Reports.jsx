import { useState } from 'react'
import { api } from '../api'
import { defaultFilters, download, Filters, useCatalogs } from '../common.jsx'

export default function Reports() {
  const cat = useCatalogs()
  const [filters, setFilters] = useState(defaultFilters())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const exportXlsx = async () => {
    setBusy(true)
    setError('')
    try {
      const { preset, group, ...params } = filters
      download(await api.exportXlsx(params), `smartweigh_${filters.date_from}_${filters.date_to}.xlsx`)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <div className="page-head"><div><h1>Reportes</h1><small>Exporta la información filtrada a Excel (hojas Registros y Viajes)</small></div></div>
      <Filters filters={filters} setFilters={setFilters} cat={cat} />
      {error && <div className="error">{error}</div>}
      <button className="btn" disabled={busy} onClick={exportXlsx}>{busy ? 'Generando…' : '⇩ Descargar Excel'}</button>
    </>
  )
}
