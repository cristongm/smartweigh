import { Link } from 'react-router-dom'
import { useAuth } from '../auth.jsx'

export default function Profile() {
  const { user, isAdmin, logout } = useAuth()
  const links = [
    ['/vehiculos', 'Vehículos'], ['/conductores', 'Conductores'], ['/rutas', 'Rutas y sectores'],
    ['/indicadores', 'KPI adicionales'], ['/reportes', 'Reportes'],
    ...(isAdmin ? [['/usuarios', 'Usuarios y permisos']] : []),
  ]
  return (
    <>
      <div className="page-head"><div><h1>{user.name}</h1><small>@{user.username} · {user.role}</small></div></div>
      <div className="card profile-links">
        {links.map(([to, label]) => <Link key={to} to={to}>{label}</Link>)}
      </div>
      <button className="btn danger" onClick={logout}>Cerrar sesión</button>
    </>
  )
}
