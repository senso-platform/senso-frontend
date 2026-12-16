import { lazy } from 'react'
import { Route, Routes } from 'react-router'
import { AlertsPage } from '../pages/alerts/ui/AlertsPage'
import { DevicesPage } from '../pages/devices/ui/DevicesPage'
import { GatewaysPage } from '../pages/gateways/ui/GatewaysPage'
import { LoginPage } from '../pages/login/ui/LoginPage'
import { NotFoundPage } from '../pages/not-found/ui/NotFoundPage'
import { OverviewPage } from '../pages/overview/ui/OverviewPage'
import { ProfilePage } from '../pages/profile/ui/ProfilePage'
import { RegisterPage } from '../pages/register/ui/RegisterPage'
import { Workspace } from './Workspace'

const AlertPage = lazy(async () => ({ default: (await import('../pages/alerts/ui/AlertPage')).AlertPage }))
const DevicePage = lazy(async () => ({ default: (await import('../pages/devices/ui/DevicePage')).DevicePage }))
const GatewayPage = lazy(async () => ({ default: (await import('../pages/gateways/ui/GatewayPage')).GatewayPage }))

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
