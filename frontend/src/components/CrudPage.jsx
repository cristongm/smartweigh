import { useCallback, useEffect, useState } from 'react'
import { api } from '../api'
import { useAuth } from '../auth.jsx'
import { Field, Modal } from '../common.jsx'

/**
 * fields: [{ name, label, type: text|number|select|checkbox|date|password, options, required, list: false }]
 * columns: [{ key, label, render? }]
 */
export default function CrudPage({ resource, title, subtitle, fields, columns, empty, readOnly, canEdit, nested, onChange }) {
  const { isAdmin } = useAuth()
  const allowed = !readOnly && (canEdit ? canEdit : isAdmin)
  const [rows, setRows] = useState([])
  const [editing, setEditing] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(() => api.list(resource).then(setRows).catch((e) => setError(e.message)), [resource])
  useEffect(() => { load() }, [load])

  const remove = async (row) => {
    if (!confirm('¿Eliminar este elemento?')) return
    try {
      await api.remove(resource, row.id)
      load()
      onChange?.()
    } catch (e) {
      alert(e.message + '\nSi está en uso, márcalo como inactivo en su lugar.')
    }
  }

  return (
    <div className={nested ? '' : undefined}>
      <div className="page-head">
        <div><h1>{title}</h1>{subtitle && <small>{subtitle}</small>}</div>
        {allowed && <button className="btn" onClick={() => setEditing({})}>+ Nuevo</button>}
      </div>
      {error && <div className="error">{error}</div>}
      <div className="card">
        {rows.length === 0 ? <p className="muted">{empty || 'Sin elementos.'}</p> : (
          <table>
            <thead><tr>{columns.map((c) => <th key={c.key}>{c.label}</th>)}{allowed && <th />}</tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  {columns.map((c) => (
                    <td key={c.key} data-label={c.label}>{c.render ? c.render(r) : r[c.key]}</td>
                  ))}
                  {allowed && (
                    <td className="actions">
                      <button className="btn ghost sm" onClick={() => setEditing(r)}>Editar</button>{' '}
                      <button className="btn danger sm" onClick={() => remove(r)}>Eliminar</button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {editing && (
        <EditModal
          title={`${editing.id ? 'Editar' : 'Nuevo'} · ${title}`}
          resource={resource}
          fields={fields}
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); onChange?.() }}
        />
      )}
    </div>
  )
}

function EditModal({ title, resource, fields, initial, onClose, onSaved }) {
  const [form, setForm] = useState(() =>
    Object.fromEntries(fields.map((f) => [f.name, initial[f.name] ?? (f.type === 'checkbox' ? true : f.default ?? '')])),
  )
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    const body = {}
    fields.forEach((f) => {
      let v = form[f.name]
      if (f.type === 'number' || f.name.endsWith('_id')) v = v === '' ? null : Number(v)
      if (f.type === 'date' && v === '') v = null
      if (f.type === 'password' && !v) return
      body[f.name] = v
    })
    try {
      if (initial.id) await api.update(resource, initial.id, body)
      else await api.create(resource, body)
      onSaved()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={title} onClose={onClose}>
      <form className="form-grid" onSubmit={submit}>
        {error && <div className="error" style={{ gridColumn: '1/-1' }}>{error}</div>}
        {fields.map((f) => (
          <Field key={f.name} label={f.label}>
            {f.type === 'select' ? (
              <select required={f.required} value={form[f.name] ?? ''} onChange={(e) => setForm({ ...form, [f.name]: e.target.value })}>
                {!f.required && <option value="">—</option>}
                {f.required && form[f.name] === '' && <option value="">Seleccionar…</option>}
                {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            ) : f.type === 'checkbox' ? (
              <input type="checkbox" checked={!!form[f.name]} onChange={(e) => setForm({ ...form, [f.name]: e.target.checked })} />
            ) : (
              <input
                type={f.integer ? 'text' : f.type || 'text'} required={f.required}
                inputMode={f.integer ? 'numeric' : undefined} pattern={f.integer ? '[0-9]+' : undefined}
                title={f.integer ? 'Ingresa un número entero sin comas ni decimales.' : undefined}
                step={f.type === 'number' && !f.integer ? 'any' : undefined}
                min={f.type === 'number' ? 0 : undefined} max={f.max} placeholder={f.placeholder}
                value={form[f.name] ?? ''} onChange={(e) => setForm({ ...form, [f.name]: e.target.value })}
              />
            )}
          </Field>
        ))}
        <div style={{ gridColumn: '1/-1' }}><button className="btn" disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button></div>
      </form>
    </Modal>
  )
}

export const statusBadge = (s) => <span className={`badge ${s === 'activo' ? 'ok' : ''}`}>{s}</span>
export const STATUS_OPTIONS = [{ value: 'activo', label: 'Activo' }, { value: 'inactivo', label: 'Inactivo' }]
