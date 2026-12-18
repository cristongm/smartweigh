import { useEffect, useState } from 'react'
import { api } from '../api'
import CrudPage, { STATUS_OPTIONS, statusBadge } from '../components/CrudPage.jsx'
import { nf } from '../common.jsx'

export const Vehicles = () => (
  <CrudPage
    resource="vehicles" title="Vehículos" subtitle="Flota disponible para la operación"
    fields={[
      { name: 'name', label: 'Nombre', placeholder: 'Camión 01' },
      { name: 'plate', label: 'Patente', required: true },
      { name: 'type', label: 'Tipo', type: 'select', required: true, options: [{ value: 'Compactador', label: 'Compactador' }], default: 'Compactador' },
      { name: 'capacity_kg', label: 'Capacidad (kg)', type: 'number', required: true, default: 10500, max: 10500 },
      { name: 'status', label: 'Estado', type: 'select', required: true, options: STATUS_OPTIONS, default: 'activo' },
    ]}
    columns={[
      { key: 'name', label: 'Nombre' }, { key: 'plate', label: 'Patente' }, { key: 'type', label: 'Tipo' },
      { key: 'capacity_kg', label: 'Capacidad', render: (r) => `${nf.format(r.capacity_kg)} kg` },
      { key: 'status', label: 'Estado', render: (r) => statusBadge(r.status) },
    ]}
  />
)

export const Drivers = () => (
  <CrudPage
    resource="drivers" title="Conductores" subtitle="Personal asociado a los registros"
    fields={[
      { name: 'name', label: 'Nombre', required: true },
      { name: 'identifier', label: 'Identificador (RUT/ID)', required: true },
      { name: 'status', label: 'Estado', type: 'select', required: true, options: STATUS_OPTIONS, default: 'activo' },
    ]}
    columns={[
      { key: 'name', label: 'Nombre' }, { key: 'identifier', label: 'Identificador' },
      { key: 'status', label: 'Estado', render: (r) => statusBadge(r.status) },
    ]}
  />
)

export const Sectors = ({ onChange }) => (
  <CrudPage
    resource="sectors" title="Sectores" subtitle="Zonas de la operación" onChange={onChange}
    fields={[{ name: 'name', label: 'Nombre', required: true }, { name: 'description', label: 'Descripción' }]}
    columns={[{ key: 'name', label: 'Nombre' }, { key: 'description', label: 'Descripción' }]}
  />
)

export function RoutesAndSectors() {
  const [version, setVersion] = useState(0)
  return (
    <>
      <Sectors onChange={() => setVersion((v) => v + 1)} />
      <RoutesPage key={version} />
    </>
  )
}

function RoutesPage() {
  const [sectors, setSectors] = useState([])
  useEffect(() => { api.list('sectors').then(setSectors) }, [])
  return (
    <CrudPage
      resource="routes" title="Rutas" subtitle="Cada ruta pertenece a un sector"
      fields={[
        { name: 'name', label: 'Nombre', required: true },
        { name: 'sector_id', label: 'Sector', type: 'select', required: true, options: sectors.map((s) => ({ value: s.id, label: s.name })) },
        { name: 'status', label: 'Estado', type: 'select', required: true, options: STATUS_OPTIONS, default: 'activo' },
      ]}
      columns={[
        { key: 'name', label: 'Ruta' }, { key: 'sector_name', label: 'Sector' },
        { key: 'status', label: 'Estado', render: (r) => statusBadge(r.status) },
      ]}
    />
  )
}
