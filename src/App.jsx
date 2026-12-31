import { Route, Routes } from 'react-router'
import Public from './Public.jsx'
import Admin from './Admin.jsx'
import { AuthProvider } from './AuthContext.jsx'

export default function App() {
  return <AuthProvider><Routes><Route path="/" element={<Public />} /><Route path="/admin" element={<Admin />} /><Route path="*" element={<Public />} /></Routes></AuthProvider>
}
