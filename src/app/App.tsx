import { lazy } from 'react'
import { Route, Routes } from 'react-router'
import { LoginPage } from '../pages/login/ui/LoginPage'
import { NotFoundPage } from '../pages/not-found/ui/NotFoundPage'
import { RegisterPage } from '../pages/register/ui/RegisterPage'
import { Workspace } from './Workspace'

const AlertPage = lazy(async () => ({ default: (await import('../pages/alerts/ui/AlertPage')).AlertPage }))
const AlertsPage = lazy(async () => ({ default: (await import('../pages/alerts/ui/AlertsPage')).AlertsPage }))
const DevicePage = lazy(async () => ({ default: (await import('../pages/devices/ui/DevicePage')).DevicePage }))
const DevicesPage = lazy(async () => ({ default: (await import('../pages/devices/ui/DevicesPage')).DevicesPage }))
const GatewayPage = lazy(async () => ({ default: (await import('../pages/gateways/ui/GatewayPage')).GatewayPage }))
const GatewaysPage = lazy(async () => ({ default: (await import('../pages/gateways/ui/GatewaysPage')).GatewaysPage }))
const OverviewPage = lazy(async () => ({ default: (await import('../pages/overview/ui/OverviewPage')).OverviewPage }))
const ProfilePage = lazy(async () => ({ default: (await import('../pages/profile/ui/ProfilePage')).ProfilePage }))

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route element={<Workspace />}>
        <Route index element={<OverviewPage />} />
        <Route path="/gateways" element={<GatewaysPage />} />
        <Route path="/gateways/:id" element={<GatewayPage />} />
        <Route path="/devices" element={<DevicesPage />} />
        <Route path="/devices/:id" element={<DevicePage />} />
        <Route path="/alerts" element={<AlertsPage />} />
        <Route path="/alerts/:id" element={<AlertPage />} />
        <Route path="/profile" element={<ProfilePage />} />
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
