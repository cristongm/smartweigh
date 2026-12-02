import CrudPage from '../components/CrudPage.jsx'

const ROLES = [
  { value: 'admin', label: 'Administración' },
  { value: 'operador', label: 'Operador' },
  { value: 'consulta', label: 'Consulta' },
]

export default function Users() {
  return (
    <CrudPage
      resource="users" title="Usuarios y permisos"
      subtitle="Administración: todo · Operador: crea/edita registros · Consulta: solo lectura"
      fields={[
        { name: 'name', label: 'Nombre', required: true },
        { name: 'username', label: 'Usuario', required: true },
        { name: 'password', label: 'Contraseña (dejar vacío para no cambiar)', type: 'password' },
        { name: 'role', label: 'Rol', type: 'select', required: true, options: ROLES, default: 'consulta' },
        { name: 'active', label: 'Activo', type: 'checkbox' },
      ]}
      columns={[
        { key: 'name', label: 'Nombre' }, { key: 'username', label: 'Usuario' },
        { key: 'role', label: 'Rol', render: (r) => ROLES.find((x) => x.value === r.role)?.label },
        { key: 'active', label: 'Estado', render: (r) => <span className={`badge ${r.active ? 'ok' : 'bad'}`}>{r.active ? 'activo' : 'inactivo'}</span> },
      ]}
    />
  )
}
