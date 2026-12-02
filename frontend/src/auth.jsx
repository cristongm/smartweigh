import { createContext, useContext, useEffect, useState } from 'react'
import { api, getToken, setToken } from './api'

const Ctx = createContext(null)
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(!!getToken())

  useEffect(() => {
    if (!getToken()) return
    api.me().then(setUser).catch(() => setToken(null)).finally(() => setLoading(false))
  }, [])

  const login = async (username, password) => {
    const data = await api.login(username, password)
    setToken(data.access_token)
    setUser(data.user)
  }
  const logout = () => {
    setToken(null)
    setUser(null)
  }
  const role = user?.role
  return (
    <Ctx.Provider
      value={{ user, loading, login, logout, isAdmin: role === 'admin', canWrite: role === 'admin' || role === 'operador' }}
    >
      {children}
    </Ctx.Provider>
  )
}
