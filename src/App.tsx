import { Route, Routes } from 'react-router-dom'
import AppShell from './components/layout/AppShell'
import Design from './pages/Design'
import Home from './pages/Home'
import Buckets from './pages/Buckets'
import IncomePage from './pages/IncomePage'
import Transactions from './pages/Transactions'
import Settings from './pages/Settings'

// function Placeholder({ title }: { title: string }) {
//   return <h1 className="text-3xl">{title}</h1>
// }

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<Home />} />
        <Route path="/income" element={<IncomePage />} />
        <Route path="/transactions" element={<Transactions/>} />
        <Route path="/buckets" element={<Buckets />} />
        <Route path="/settings" element={<Settings />} />   
      </Route>
      <Route path="/design" element={<Design />} />
    </Routes>
  )
}