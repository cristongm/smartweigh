import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth.jsx'
import { Field } from '../common.jsx'
import logo from '../assets/logo.png'

export default function Login() {
  const { user, login } = useAuth()
  const [form, setForm] = useState({ username: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  if (user) return <Navigate to="/" replace />

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await login(form.username, form.password)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="login">
      <form className="card grid" onSubmit={submit}>
        <div>
          <h1><img className="login-logo" src={logo} alt="SmartWeigh" /></h1>
          <small>Gestión inteligente de recolección de residuos</small>
        </div>
        {error && <div className="error">{error}</div>}
        <Field label="Usuario">
          <input autoFocus autoComplete="username" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
        </Field>
        <Field label="Contraseña">
          <input type="password" autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </Field>
        <button className="btn" disabled={busy}>{busy ? 'Ingresando…' : 'Ingresar'}</button>
        <small>Demo: admin/admin123 · operador/operador123 · consulta/consulta123</small>
      </form>
    </div>
  )
}
