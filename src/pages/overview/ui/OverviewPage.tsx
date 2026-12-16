import { Box, Button, Divider, Link, Paper, Stack, Typography } from '@mui/material'
import { Link as RouterLink, useOutletContext } from 'react-router'
import { useRealtime } from '../../../features/realtime/model/realtime'
import { listAlerts, listDevices, listGateways } from '../../../shared/api/platform'
import type { AlertSummary } from '../../../shared/api/platform'
import { useResource } from '../../../shared/api/useResource'
import type { Resource } from '../../../shared/api/useResource'
import { PageTitle, Panel, ResourceStatus, StatusChip } from '../../../shared/ui/ResourceView'
import { formatDate, formatNumber } from '../../../shared/ui/resource'

const summaryLabels = [
  ['unresolved', 'Незакрытые'], ['open', 'Открытые'], ['acknowledged', 'Подтверждённые'],
  ['resolved', 'Закрытые'], ['criticalUnresolved', 'Критические'], ['warningUnresolved', 'Предупреждения'],
  ['infoUnresolved', 'Информационные'],
] as const

export function OverviewPage() {
  const { versions } = useRealtime()
  const summary = useOutletContext<Resource<AlertSummary>>()
  const alerts = useResource('alerts', versions.alerts, (signal) => listAlerts({ limit: 5 }, signal))
  const gateways = useResource('gateways', versions.gateways, (signal) => listGateways({ limit: 5 }, signal))
  const devices = useResource('pending', versions.devices, (signal) => listDevices({ status: 'PENDING', limit: 5 }, signal))

  return (
    <>
      <PageTitle title="Обзор" description="Состояние шлюзов, новые устройства и события мониторинга" />
      <Panel title="Сводка по алертам" action={<Button component={RouterLink} to="/alerts">Все алерты</Button>}>
        <ResourceStatus resource={summary} />
        {summary.data && (
          <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))' }}>
            {summaryLabels.map(([key, label]) => (
              <Paper key={key} sx={{ p: 1.5, bgcolor: key === 'unresolved' ? '#EBF2FE' : 'background.default' }}>
                <Typography color="text.secondary" variant="body2">{label}</Typography>
                <Typography component="p" variant="h5" sx={{ fontWeight: 700 }}>{formatNumber(summary.data?.[key])}</Typography>
              </Paper>
            ))}
          </Box>
        )}
      </Panel>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 3 }}>
        <Panel title="Шлюзы" action={gateways.data?.items.length !== 0 && <Button component={RouterLink} to="/gateways">Все шлюзы</Button>}>
          <ResourceStatus resource={gateways} empty={gateways.data?.items.length === 0
            ? 'Добавьте шлюз, чтобы подключить датчики или эмулятор и получать показания.' : undefined}
            emptyAction={<Button component={RouterLink} to="/gateways" variant="contained" size="small">Подключить шлюз</Button>} />
          <Stack divider={<Divider />}>
            {gateways.data?.items.map((gateway) => (
              <Stack direction="row" spacing={1} key={gateway.id} sx={{ py: 1.25, justifyContent: 'space-between' }}>
                <Link component={RouterLink} to={`/gateways/${gateway.id}`} underline="hover" sx={{ overflowWrap: 'anywhere' }}>{gateway.name}</Link>
                <StatusChip value={gateway.state} />
              </Stack>
            ))}
          </Stack>
        </Panel>
        <Panel title="Устройства на согласовании" action={<Button component={RouterLink} to="/devices?status=PENDING">Открыть список</Button>}>
          <ResourceStatus resource={devices} empty={devices.data?.items.length === 0 ? 'Устройства не ожидают согласования.' : undefined} />
          <Stack divider={<Divider />}>
            {devices.data?.items.map((device) => (
              <Stack direction="row" spacing={1} key={device.id} sx={{ py: 1.25, justifyContent: 'space-between' }}>
                <Link component={RouterLink} to={`/devices/${device.id}`} underline="hover" sx={{ overflowWrap: 'anywhere' }}>{device.name || device.externalId}</Link>
                <Typography variant="body2" color="text.secondary">{device.deviceType}</Typography>
              </Stack>
            ))}
          </Stack>
        </Panel>
      </Box>
      <Panel title="Последние события">
        <ResourceStatus resource={alerts} empty={alerts.data?.items.length === 0 ? 'Алертов пока нет.' : undefined} />
        <Stack divider={<Divider />}>
          {alerts.data?.items.map((alert) => (
            <Stack key={alert.id} direction={{ xs: 'column', sm: 'row' }} spacing={1}
              sx={{ py: 1.25, justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' } }}>
              <Box sx={{ minWidth: 0 }}>
                <Link component={RouterLink} to={`/alerts/${alert.id}`} underline="hover" sx={{ overflowWrap: 'anywhere' }}>{alert.message || alert.code}</Link>
                <Typography variant="body2" color="text.secondary">{formatDate(alert.lastOccurredAt)}</Typography>
              </Box>
              <StatusChip value={alert.severity} />
            </Stack>
          ))}
        </Stack>
      </Panel>
    </>
  )
}
