import { Navigate, NavLink, Outlet, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth.jsx'
import logo from './assets/logo.png'
import Login from './pages/Login.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Records from './pages/Records.jsx'
import RecordForm from './pages/RecordForm.jsx'
import { Vehicles, Drivers, RoutesAndSectors } from './pages/Catalogs.jsx'
import Reports from './pages/Reports.jsx'
import Kpis from './pages/Kpis.jsx'
import Users from './pages/Users.jsx'
import Profile from './pages/Profile.jsx'

const NAV = [
  { to: '/', label: 'Dashboard', short: 'Inicio', icon: '▦', end: true },
  { to: '/registros', label: 'Registros', short: 'Registros', icon: '☰' },
  { to: '/vehiculos', label: 'Vehículos', icon: '⛟', desktop: true },
  { to: '/conductores', label: 'Conductores', icon: '☺', desktop: true },
  { to: '/rutas', label: 'Rutas y sectores', icon: '⇄', desktop: true },
  { to: '/indicadores', label: 'KPI adicionales', icon: '◎', desktop: true },
  { to: '/reportes', label: 'Reportes', icon: '⇩', desktop: true },
  { to: '/usuarios', label: 'Usuarios', icon: '⚙', desktop: true, admin: true },
]

function Layout() {
  const { user, isAdmin, logout } = useAuth()
  const items = NAV.filter((n) => !n.admin || isAdmin)
  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand"><img src={logo} alt="SmartWeigh" /></div>
        <nav>
          {items.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className="nav-item">
              <span className="ico">{n.icon}</span>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="side-user">
          <div>{user.name}</div>
          <small>{user.role}</small>
          <button className="btn ghost light" onClick={logout}>Cerrar sesión</button>
        </div>
      </aside>
      <header className="topbar">
        <img className="topbar-logo" src={logo} alt="SmartWeigh" />
      </header>
      <main className="content">
        <Outlet />
      </main>
      <nav className="bottom-nav">
        {NAV.filter((n) => !n.desktop).map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end}>
            <span>{n.icon}</span>
            {n.short}
          </NavLink>
        ))}
        <NavLink to="/perfil">
          <span>☻</span>Perfil
        </NavLink>
      </nav>
    </div>
  )
}

function Protected() {
  const { user, loading } = useAuth()
  if (loading) return <div className="center muted">Cargando…</div>
  return user ? <Layout /> : <Navigate to="/login" replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Protected />}>
        <Route index element={<Dashboard />} />
        <Route path="registros" element={<Records />} />
        <Route path="registros/nuevo" element={<RecordForm />} />
        <Route path="registros/:id" element={<RecordForm />} />
        <Route path="vehiculos" element={<Vehicles />} />
        <Route path="conductores" element={<Drivers />} />
        <Route path="rutas" element={<RoutesAndSectors />} />
        <Route path="indicadores" element={<Kpis />} />
        <Route path="reportes" element={<Reports />} />
        <Route path="usuarios" element={<Users />} />
        <Route path="perfil" element={<Profile />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
