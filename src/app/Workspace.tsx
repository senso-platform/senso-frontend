import { Suspense } from 'react'
import { Box, Button, Chip, Container, LinearProgress, Stack, Typography } from '@mui/material'
import { Link, NavLink, Navigate, Outlet, useLocation, useMatch } from 'react-router'
import { RealtimeProvider } from '../features/realtime/model/RealtimeProvider'
import { useRealtime } from '../features/realtime/model/realtime'
import { alertSummary } from '../shared/api/platform'
import { logout, restoreSession, useSession } from '../shared/api/session'
import { useAction } from '../shared/api/useAction'
import { useResource } from '../shared/api/useResource'
import { PageLayout } from '../shared/ui/PageLayout'
import { ErrorNotice } from '../shared/ui/ResourceView'
import { isUuid } from '../shared/ui/resource'
import { HomePage } from '../pages/home/ui/HomePage'
import { PageErrorBoundary } from './PageErrorBoundary'

const navigation = [
  { path: '/', name: 'Обзор' },
  { path: '/gateways', name: 'Шлюзы' },
  { path: '/devices', name: 'Устройства' },
  { path: '/alerts', name: 'Алерты' },
  { path: '/profile', name: 'Профиль' },
]

function WorkspaceLayout() {
  const { pathname } = useLocation()
  const { status, versions } = useRealtime()
  const summary = useResource('alert-summary', versions.alerts, alertSummary)
  const action = useAction()
  const unresolved = summary.data?.unresolved
  const connected = status === 'online' || status === 'limited'

  return (
    <Box sx={{ minHeight: '100svh', display: { md: 'grid' }, gridTemplateColumns: { md: '224px minmax(0, 1fr)' } }}>
      <Box component="aside" sx={{
        bgcolor: '#101D2D', color: '#E4EDF7', px: { xs: 2, md: 2.5 }, py: { xs: 2, md: 3 },
        position: { md: 'sticky' }, top: 0, height: { md: '100svh' }, display: 'flex', flexDirection: 'column', gap: 2.5,
      }}>
        <Typography component={Link} to="/" sx={{ px: 1, color: 'white', fontWeight: 700, fontSize: '1.2rem', textDecoration: 'none' }}>
          SensoBazaar
        </Typography>
        <Stack component="nav" aria-label="Разделы" direction={{ xs: 'row', md: 'column' }} useFlexGap sx={{ gap: 0.5, flexWrap: 'wrap' }}>
          {navigation.map(({ path, name }) => (
            <Button component={NavLink} key={path} to={path} end={path === '/'} sx={{
              color: '#D5E0ED', textAlign: 'left', px: 1.25, justifyContent: 'flex-start',
              '&.active': { bgcolor: '#29445F', color: '#FFFFFF' },
              '&:hover': { bgcolor: '#24384E' },
            }}>
              {name}
              {path === '/alerts' && unresolved != null && unresolved > 0 && (
                <Chip size="small" label={unresolved} aria-label={`Незакрытые алерты: ${unresolved}`}
                  sx={{ ml: 1, bgcolor: '#D9E7F7', color: '#172D43', height: 20 }} />
              )}
            </Button>
          ))}
        </Stack>
        <Button onClick={() => { void action.run(logout) }} disabled={action.pending}
          sx={{ alignSelf: 'flex-start', mt: { md: 'auto' }, color: '#D5E0ED', '&.Mui-disabled': { color: '#AAB8C9' } }}>
          {action.pending ? 'Выход…' : 'Выйти'}
        </Button>
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Box component="header" sx={{ borderBottom: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
          <Container maxWidth="xl" sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 1.25, gap: 1 }}>
            <Typography variant="body2" color="text.secondary">Мониторинг IoT</Typography>
            <Chip size="small" variant="outlined" color={connected ? 'success' : 'default'}
              aria-live="polite" label={{
                connecting: 'Подключение…', online: 'Обновления включены',
                retrying: 'Нет потока · опрос сервера', limited: 'Без живых измерений',
              }[status]} />
          </Container>
        </Box>
        <Container maxWidth="xl" component="main" sx={{ py: { xs: 3, md: 4 } }}>
          <Stack spacing={3}>
            {action.error && <ErrorNotice error={action.error} text="Не удалось завершить сеанс. Повторите выход." />}
            <PageErrorBoundary key={pathname}>
              <Suspense fallback={<LinearProgress aria-label="Загрузка страницы" />}>
                <Outlet context={summary} />
              </Suspense>
            </PageErrorBoundary>
          </Stack>
        </Container>
      </Box>
    </Box>
  )
}

export function Workspace() {
  const session = useSession()
  const location = useLocation()
  const deviceId = useMatch('/devices/:id')?.params.id?.toLowerCase()

  if (session.status === 'loading') {
    return <PageLayout><Typography>Восстанавливаем сеанс</Typography><LinearProgress sx={{ width: '100%' }} /></PageLayout>
  }
  if (session.status === 'error') {
    return (
      <PageLayout>
        <ErrorNotice error={session.error} retry={() => { void restoreSession() }} />
        <Button component={Link} to="/login">Перейти ко входу</Button>
      </PageLayout>
    )
  }
  if (session.status !== 'authenticated') {
    if (location.pathname === '/' && !session.logoutPending) return <HomePage />
    return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />
  }
  return (
    <RealtimeProvider deviceId={deviceId && isUuid(deviceId) ? deviceId : undefined}>
      <WorkspaceLayout />
    </RealtimeProvider>
  )
}
