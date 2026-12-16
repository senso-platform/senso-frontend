import { useRef, useState } from 'react'
import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Link, Paper, Stack, Table,
  TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material'
import { Link as RouterLink } from 'react-router'
import { useRealtime } from '../../../features/realtime/model/realtime'
import { createGateway, listGateways } from '../../../shared/api/platform'
import type { GatewayRegistration } from '../../../shared/api/platform'
import { useAction } from '../../../shared/api/useAction'
import { useResource } from '../../../shared/api/useResource'
import { CursorControls, NameDialog, PageTitle, ResourceStatus, StatusChip } from '../../../shared/ui/ResourceView'
import { formatDate } from '../../../shared/ui/resource'
import { useCursor } from '../../../shared/ui/useCursor'

export function GatewaysPage() {
  const { versions, invalidate } = useRealtime()
  const pagination = useCursor()
  const resource = useResource(`gateways:${pagination.cursor ?? ''}`, versions.gateways,
    (signal) => listGateways({ cursor: pagination.cursor }, signal))
  const [creating, setCreating] = useState(false)
  const [registration, setRegistration] = useState<GatewayRegistration>()
  const [copyStatus, setCopyStatus] = useState('')
  const attempt = useRef<{ name: string; key: string }>(undefined)
  const action = useAction()

  function create(name: string) {
    void action.run(async () => {
      if (attempt.current?.name !== name) attempt.current = { name, key: crypto.randomUUID() }
      const result = await createGateway(name, attempt.current.key)
      attempt.current = undefined
      setCopyStatus('')
      setRegistration(result)
      setCreating(false)
      pagination.reset()
      invalidate('gateways')
    }, (error) => {
      if (error.status === 409) invalidate('gateways')
    })
  }

  async function copyCredential(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopyStatus(`${label} скопирован.`)
    } catch {
      setCopyStatus('Не удалось скопировать. Выделите значение в поле и скопируйте его вручную.')
    }
  }

  return (
    <>
      <PageTitle title="Шлюзы" description="Подключения MQTT, состояние и версия прошивки"
        action={<Button variant="contained" onClick={() => { action.clear(); setCreating(true) }}>Добавить шлюз</Button>} />
      <ResourceStatus resource={resource} empty={resource.data?.items.length === 0 ? 'На этой странице шлюзов нет.' : undefined} />
      {!!resource.data?.items.length && (
        <TableContainer component={Paper}>
          <Table aria-label="Шлюзы">
            <TableHead><TableRow>
              <TableCell>Шлюз</TableCell><TableCell>MQTT-логин</TableCell><TableCell>Состояние</TableCell>
              <TableCell>Последняя связь</TableCell><TableCell>Прошивка</TableCell>
            </TableRow></TableHead>
            <TableBody>{resource.data.items.map((gateway) => (
              <TableRow key={gateway.id} hover>
                <TableCell sx={{ minWidth: 140, overflowWrap: 'anywhere' }}>
                  <Link component={RouterLink} to={`/gateways/${gateway.id}`} underline="hover">{gateway.name}</Link>
                </TableCell>
                <TableCell>{gateway.externalId}</TableCell>
                <TableCell><StatusChip value={gateway.state} /></TableCell>
                <TableCell>{formatDate(gateway.lastSeenAt)}</TableCell>
                <TableCell>{gateway.firmware ?? '—'}</TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
        </TableContainer>
      )}
      <CursorControls {...pagination} next={resource.data?.nextCursor} loading={resource.loading} />
      {creating && (
        <NameDialog title="Добавить шлюз" pending={action.pending} error={action.error}
          save={create} onClose={() => { setCreating(false) }} />
      )}
      {registration && (
        <Dialog open fullWidth maxWidth="sm" aria-labelledby="mqtt-credentials-title">
          <DialogTitle id="mqtt-credentials-title">Данные подключения MQTT</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 1 }}>
              <Alert severity="warning">Сохраните пароль в безопасном месте. Сервер показывает его только при создании шлюза.</Alert>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                <TextField fullWidth label="MQTT-логин" value={registration.gateway.externalId} slotProps={{ input: { readOnly: true } }} />
                <Button aria-label="Скопировать MQTT-логин" onClick={() => { void copyCredential(registration.gateway.externalId, 'MQTT-логин') }}>
                  Копировать
                </Button>
              </Stack>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                <TextField fullWidth label="MQTT-пароль" value={registration.mqttPassword}
                  slotProps={{ input: { readOnly: true }, htmlInput: { autoComplete: 'off' } }} />
                <Button aria-label="Скопировать MQTT-пароль" onClick={() => { void copyCredential(registration.mqttPassword, 'MQTT-пароль') }}>
                  Копировать
                </Button>
              </Stack>
              <Typography role="status" variant="body2" color="text.secondary" sx={{ minHeight: '1.5em' }}>
                {copyStatus}
              </Typography>
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button component={RouterLink} to={`/gateways/${registration.gateway.id}`} onClick={() => { setRegistration(undefined) }}>
              Открыть шлюз
            </Button>
            <Button variant="contained" onClick={() => { setRegistration(undefined) }}>Готово</Button>
          </DialogActions>
        </Dialog>
      )}
    </>
  )
}
