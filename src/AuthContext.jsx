import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from './supabase.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState({
    state: supabase ? 'checking' : 'missing',
    session: null,
    message: '',
  })

  useEffect(() => {
    if (!supabase) return undefined
    let active = true
    let revision = 0
    let denyingSession = false

    async function verifyAdmin(session, expectedRevision) {
      if (!active || expectedRevision !== revision) return
      setAuth({ state: 'checking', session, message: '' })
      try {
        const { data, error } = await supabase.rpc('is_admin')
        if (!active || expectedRevision !== revision) return
        if (!error && data === true) {
          setAuth({ state: 'authorized', session, message: '' })
          return
        }

        denyingSession = true
        await supabase.auth.signOut()
        denyingSession = false
        if (active && expectedRevision === revision) {
          setAuth({ state: 'denied', session: null, message: 'บัญชีนี้ไม่มีสิทธิ์จัดการผลงาน' })
        }
      } catch {
        if (!active || expectedRevision !== revision) return
        denyingSession = true
        try { await supabase.auth.signOut() } catch { /* auth state below remains denied */ }
        denyingSession = false
        if (active && expectedRevision === revision) {
          setAuth({ state: 'denied', session: null, message: 'ตรวจสอบสิทธิ์ไม่สำเร็จ บัญชีนี้ถูกออกจากระบบแล้ว' })
        }
      }
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active || event === 'INITIAL_SESSION' || (event === 'SIGNED_OUT' && denyingSession)) return
      revision += 1
      const currentRevision = revision
      if (!nextSession) {
        setAuth({ state: 'signed-out', session: null, message: '' })
        return
      }
      setAuth({ state: 'checking', session: nextSession, message: '' })
      window.setTimeout(() => verifyAdmin(nextSession, currentRevision), 0)
    })

    const hydrationRevision = revision
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active || revision !== hydrationRevision) return
      if (error) {
        setAuth({ state: 'signed-out', session: null, message: 'ตรวจสอบสถานะการเข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่' })
        return
      }
      if (!data.session) {
        setAuth({ state: 'signed-out', session: null, message: '' })
        return
      }
      revision += 1
      verifyAdmin(data.session, revision)
    }).catch(() => {
      if (active && revision === hydrationRevision) {
        setAuth({ state: 'signed-out', session: null, message: 'ตรวจสอบสถานะการเข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่' })
      }
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  function clearAuthMessage() {
    setAuth((current) => current.message ? { ...current, message: '' } : current)
  }

  return <AuthContext.Provider value={{ authState: auth.state, authChecking: auth.state === 'checking', authMessage: auth.message, clearAuthMessage }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('useAuth ต้องอยู่ภายใน AuthProvider')
  return auth
}
