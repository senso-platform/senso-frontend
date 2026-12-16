import { useState } from 'react'
import type { FormEvent } from 'react'
import { Alert, Button, Link, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material'
import { Link as RouterLink, useSearchParams } from 'react-router'
import { useRealtime } from '../../../features/realtime/model/realtime'
import { listAlerts } from '../../../shared/api/platform'
import type { AlertFilters } from '../../../shared/api/platform'
import { useResource } from '../../../shared/api/useResource'
import { CursorControls, PageTitle, ResourceStatus, StatusChip, StatusFilter } from '../../../shared/ui/ResourceView'
import { formatDate, localDateTime, statusLabel, uuidPattern } from '../../../shared/ui/resource'
import { useCursor } from '../../../shared/ui/useCursor'

const severities = ['CRITICAL', 'WARNING', 'INFO']
const statuses = ['OPEN', 'ACKNOWLEDGED', 'RESOLVED']
const sources = ['GATEWAY_IDS', 'SYSTEM', 'SERVER_RULE']

function localValue(value?: string) {
  const parsed = value ? new Date(value) : undefined
  return parsed && Number.isFinite(parsed.getTime()) ? localDateTime(parsed) : ''
}

export function AlertsPage() {
  const [params, setParams] = useSearchParams()
  const [validation, setValidation] = useState('')
  const { versions } = useRealtime()
  const key = params.toString()
  const pagination = useCursor(key)
  const filters: AlertFilters = {
    gatewayId: params.get('gatewayId') || undefined,
    deviceId: params.get('deviceId') || undefined,
    severity: severities.find((value) => value === params.get('severity')) as AlertFilters['severity'],
    status: statuses.find((value) => value === params.get('status')) as AlertFilters['status'],
    source: sources.find((value) => value === params.get('source')) as AlertFilters['source'],
    from: params.get('from') || undefined,
    to: params.get('to') || undefined,
  }
  const resource = useResource(JSON.stringify([filters, pagination.cursor]), versions.alerts,
    (signal) => listAlerts({ ...filters, cursor: pagination.cursor }, signal))

  function filter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const query = new URLSearchParams()
    for (const [name, raw] of new FormData(event.currentTarget)) {
      const value = String(raw).trim()
      if (!value) continue
      if (name === 'from' || name === 'to') {
        const date = new Date(value)
        if (!Number.isFinite(date.getTime())) {
          setValidation('Укажите корректные даты.')
          return
        }
        query.set(name, date.toISOString())
      } else {
        query.set(name, value)
      }
    }
    const from = query.get('from')
    const to = query.get('to')
    if (from && to && Date.parse(from) >= Date.parse(to)) {
      setValidation('Начало периода должно быть раньше окончания.')
      return
    }
    setValidation('')
    setParams(query)
    pagination.reset(query.toString())
    if (query.toString() === key) resource.reload()
  }

  return (
    <>
      <PageTitle title="Алерты" description="Журнал событий, повторных срабатываний и обработки" />
      <Paper sx={{ p: 2 }}>
        <Stack spacing={1.5}>
          <Stack key={key} component="form" onSubmit={filter} direction="row" useFlexGap sx={{ gap: 1.5, flexWrap: 'wrap' }}>
            <StatusFilter name="severity" label="Важность" value={filters.severity} options={severities} />
            <StatusFilter name="status" label="Статус" value={filters.status} options={statuses} />
            <StatusFilter name="source" label="Источник" value={filters.source} options={sources} />
            <TextField name="gatewayId" label="ID шлюза" defaultValue={filters.gatewayId} size="small"
              slotProps={{ htmlInput: { pattern: uuidPattern } }} />
            <TextField name="deviceId" label="ID устройства" defaultValue={filters.deviceId} size="small"
              slotProps={{ htmlInput: { pattern: uuidPattern } }} />
            <TextField name="from" label="С" type="datetime-local" size="small" defaultValue={localValue(filters.from)}
              slotProps={{ inputLabel: { shrink: true } }} />
            <TextField name="to" label="По" type="datetime-local" size="small" defaultValue={localValue(filters.to)}
              slotProps={{ inputLabel: { shrink: true } }} />
            <Button type="submit" variant="contained">Применить</Button>
            <Button disabled={!key && !validation} onClick={() => { setValidation(''); pagination.reset(''); setParams({}) }}>Сбросить</Button>
          </Stack>
          {validation && <Alert severity="warning">{validation}</Alert>}
        </Stack>
      </Paper>
      <ResourceStatus resource={resource} empty={resource.data?.items.length === 0 ? 'Алерты по заданным параметрам не найдены.' : undefined} />
      {!!resource.data?.items.length && (
        <TableContainer component={Paper}>
          <Table aria-label="Алерты">
            <TableHead><TableRow>
              <TableCell>Событие</TableCell><TableCell>Важность</TableCell><TableCell>Статус</TableCell>
              <TableCell>Источник</TableCell><TableCell align="right">Срабатывания</TableCell><TableCell>Последнее срабатывание</TableCell>
            </TableRow></TableHead>
            <TableBody>{resource.data.items.map((alert) => (
              <TableRow key={alert.id} hover>
                <TableCell sx={{ minWidth: 175, overflowWrap: 'anywhere' }}>
                  <Link component={RouterLink} to={`/alerts/${alert.id}`} underline="hover">{alert.message || alert.code}</Link>
                  {alert.message && <Typography variant="caption" component="p" color="text.secondary">{alert.code}</Typography>}
                </TableCell>
                <TableCell><StatusChip value={alert.severity} /></TableCell>
                <TableCell><StatusChip value={alert.status} /></TableCell>
                <TableCell>{statusLabel(alert.source)}</TableCell>
                <TableCell align="right">{alert.occurrences}</TableCell>
                <TableCell>{formatDate(alert.lastOccurredAt)}</TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
        </TableContainer>
      )}
      <CursorControls {...pagination} next={resource.data?.nextCursor} loading={resource.loading} />
    </>
  )
}
