import { Route, Routes } from 'react-router'
import Public from './Public.jsx'
import Admin from './Admin.jsx'
import RateCard from './RateCard.jsx'
import { AuthProvider } from './AuthContext.jsx'

export default function App() {
  return <AuthProvider><Routes><Route path="/" element={<Public />} /><Route path="/rate-card" element={<RateCard />} /><Route path="/admin" element={<Admin />} /><Route path="*" element={<Public />} /></Routes></AuthProvider>
}
