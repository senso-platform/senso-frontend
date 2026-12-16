import { useState } from 'react'
import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Link, Paper, Stack, Table,
  TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material'
import { Link as RouterLink } from 'react-router'
import { useRealtime } from '../../../features/realtime/model/realtime'
import { createGateway, listGateways } from '../../../shared/api/platform'
import type { GatewayRegistration } from '../../../shared/api/platform'
import { sessionSubject } from '../../../shared/api/session'
import { useAction } from '../../../shared/api/useAction'
import { useResource } from '../../../shared/api/useResource'
import { CursorControls, NameDialog, PageTitle, ResourceStatus, StatusChip } from '../../../shared/ui/ResourceView'
import { formatDate, isUuid } from '../../../shared/ui/resource'
import { useCursor } from '../../../shared/ui/useCursor'

type RegistrationAttempt = { name: string; key: string }

function storedAttempt(storageKey?: string): RegistrationAttempt | undefined {
  if (!storageKey) return undefined
  try {
    const data: unknown = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null')
    if (typeof data === 'object' && data && 'name' in data && typeof data.name === 'string'
      && 'key' in data && typeof data.key === 'string' && isUuid(data.key)) {
      return { name: data.name, key: data.key }
    }
  } catch {
    return undefined
  }
}

export function GatewaysPage() {
  const { versions, invalidate } = useRealtime()
  const pagination = useCursor()
  const resource = useResource(`gateways:${pagination.cursor ?? ''}`, versions.gateways,
    (signal) => listGateways({ cursor: pagination.cursor }, signal))
  const [creating, setCreating] = useState(false)
  const [unavailableCredentials, setUnavailableCredentials] = useState<string>()
  const [registration, setRegistration] = useState<GatewayRegistration>()
  const [copyStatus, setCopyStatus] = useState('')
  const subject = sessionSubject()
  const storageKey = subject ? `senso-gateway-attempt:${subject}` : undefined
  const [attempt, setAttempt] = useState(() => storedAttempt(storageKey))
  const action = useAction()

  function rememberAttempt(next?: RegistrationAttempt) {
    setAttempt(next)
    if (!storageKey) return
    try {
      if (next) sessionStorage.setItem(storageKey, JSON.stringify(next))
      else sessionStorage.removeItem(storageKey)
    } catch {
      // The current page can still retry the same request using its in-memory key.
    }
  }

  function create(name: string) {
    void action.run(async () => {
      const request = attempt?.name === name ? attempt : { name, key: crypto.randomUUID() }
      rememberAttempt(request)
      const result = await createGateway(name, request.key)
      rememberAttempt()
      setCopyStatus('')
      setRegistration(result)
      setCreating(false)
      pagination.reset()
      invalidate('gateways')
    }, (error) => {
      if (error.status === 409) {
        setCreating(false)
        setUnavailableCredentials(name)
        invalidate('gateways')
      }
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
      <ResourceStatus resource={resource} empty={resource.data?.items.length === 0
        ? (pagination.index ? 'На этой странице шлюзов нет.' : 'Добавьте шлюз и используйте выданные MQTT-данные в настройках шлюза или эмулятора.')
        : undefined} />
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
        <NameDialog title="Добавить шлюз" initial={attempt?.name} pending={action.pending} error={action.error}
          errorText={action.error && (action.error.kind === 'network' || (action.error.status ?? 0) >= 500)
            ? 'Подтверждение от сервера не получено. Повторите сохранение с тем же названием, чтобы проверить результат без дубликата.'
            : undefined}
          save={create} onClose={() => { setCreating(false) }} />
      )}
      {unavailableCredentials && (
        <Dialog open fullWidth maxWidth="sm" aria-labelledby="mqtt-credentials-unavailable">
          <DialogTitle id="mqtt-credentials-unavailable">Шлюз уже создан</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 1 }}>
              <Alert severity="warning">Ответ с одноразовым MQTT-паролем шлюза «{unavailableCredentials}» не получен. Платформа повторно его не выдаёт.</Alert>
              <Typography variant="body2">Запись видна в списке. Чтобы получить новые данные подключения, создайте другой шлюз с отличимым названием.</Typography>
            </Stack>
          </DialogContent>
          <DialogActions sx={{ flexWrap: 'wrap' }}>
            <Button onClick={() => { setUnavailableCredentials(undefined) }}>К списку шлюзов</Button>
            <Button variant="contained" onClick={() => {
              rememberAttempt()
              action.clear()
              setUnavailableCredentials(undefined)
              setCreating(true)
            }}>Создать другой шлюз</Button>
          </DialogActions>
        </Dialog>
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
