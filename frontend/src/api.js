const TOKEN_KEY = 'sw_token'

export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const setToken = (t) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY))

export class ApiError extends Error {
  constructor(message, status, code) {
    super(message)
    this.status = status
    this.code = code
  }
}

function errorMessage(body) {
  const d = body?.detail
  if (!d) return 'Error inesperado'
  if (typeof d === 'string') return d
  if (d.message) return d.message
  if (Array.isArray(d)) return d.map((e) => `${(e.loc || []).slice(1).join('.')}: ${e.msg}`).join(' · ')
  return 'Error inesperado'
}

function qs(params = {}) {
  const p = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => v !== '' && v != null && p.set(k, v))
  const s = p.toString()
  return s ? `?${s}` : ''
}

async function request(path, { method = 'GET', body, params, form, raw } = {}) {
  const headers = {}
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  let payload
  if (form) payload = new URLSearchParams(form)
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }
  const res = await fetch(`${import.meta.env.VITE_API_URL || ''}/api${path}${qs(params)}`, { method, headers, body: payload })
  if (res.status === 401 && token && !path.startsWith('/auth/login')) {
    setToken(null)
    window.location.href = `${import.meta.env.BASE_URL}#/login`
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null)
    throw new ApiError(errorMessage(data), res.status, data?.detail?.code)
  }
  if (raw) return res.blob()
  return res.status === 204 ? null : res.json()
}

export const api = {
  login: (username, password) => request('/auth/login', { method: 'POST', form: { username, password } }),
  me: () => request('/auth/me'),
  list: (resource, params) => request(`/${resource}`, { params }),
  create: (resource, body, params) => request(`/${resource}`, { method: 'POST', body, params }),
  update: (resource, id, body, params) => request(`/${resource}/${id}`, { method: 'PUT', body, params }),
  remove: (resource, id) => request(`/${resource}/${id}`, { method: 'DELETE' }),
  get: (resource, id) => request(`/${resource}/${id}`),
  action: (resource, id, action, params) => request(`/${resource}/${id}/${action}`, { method: 'POST', params }),
  history: (id) => request(`/collections/${id}/history`),
  dashboard: (params) => request('/dashboard', { params }),
  kpis: (params) => request('/kpis', { params }),
  saveSettings: (body) => request('/settings', { method: 'PUT', body }),
  exportXlsx: (params) => request('/reports/collections.xlsx', { params, raw: true }),
}
