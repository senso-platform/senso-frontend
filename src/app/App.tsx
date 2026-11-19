import { Route, Routes } from 'react-router'
import { HomePage } from '../pages/home/ui/HomePage'
import { NotFoundPage } from '../pages/not-found/ui/NotFoundPage'
import { RegisterPage } from '../pages/register/ui/RegisterPage'

export function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
