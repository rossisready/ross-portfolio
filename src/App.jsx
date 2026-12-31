import { Route, Routes } from 'react-router'
import Public from './Public.jsx'
import Admin from './Admin.jsx'

export default function App() {
  return <Routes><Route path="/" element={<Public />} /><Route path="/admin" element={<Admin />} /><Route path="*" element={<Public />} /></Routes>
}
