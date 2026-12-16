import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  Alert, Button, Collapse, Link, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  TextField, Typography, useMediaQuery,
} from '@mui/material'
import { useTheme } from '@mui/material/styles'
import { Link as RouterLink, useSearchParams } from 'react-router'
import { RegistryFilter } from '../../../features/registry/ui/RegistryFilter'
import { useRealtime } from '../../../features/realtime/model/realtime'
import { listAlerts } from '../../../shared/api/platform'
import type { AlertFilters, AlertRecord } from '../../../shared/api/platform'
import { useResource } from '../../../shared/api/useResource'
import { CursorControls, FilterForm, PageTitle, ResourceStatus, StatusChip, StatusFilter } from '../../../shared/ui/ResourceView'
import { formatDate, localDateTime, statusLabel } from '../../../shared/ui/resource'
import { useCursor } from '../../../shared/ui/useCursor'

const severities = ['CRITICAL', 'WARNING', 'INFO']
const statuses = ['OPEN', 'ACKNOWLEDGED', 'RESOLVED']
const sources = ['GATEWAY_IDS', 'SYSTEM', 'SERVER_RULE']

function localValue(value?: string) {
  const parsed = value ? new Date(value) : undefined
  return parsed && Number.isFinite(parsed.getTime()) ? localDateTime(parsed) : ''
}

function AlertLink({ alert, listQuery }: { alert: AlertRecord; listQuery: string }) {
  return (
    <Link component={RouterLink} to={`/alerts/${alert.id}`} state={{ listQuery }} underline="hover"
      sx={{ overflowWrap: 'anywhere' }}>
      {alert.message || alert.code}
    </Link>
  )
}

export function AlertsPage() {
  const [params, setParams] = useSearchParams()
  const [validation, setValidation] = useState('')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [draft, setDraft] = useState<{ key: string; gatewayId?: string; deviceId?: string }>()
  const theme = useTheme()
  const mobile = useMediaQuery(theme.breakpoints.down('sm'))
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
  const selection = draft?.key === key ? draft : { key, gatewayId: filters.gatewayId, deviceId: filters.deviceId }
  const filterCount = Object.values(filters).filter(Boolean).length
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
    if (mobile) setFiltersOpen(false)
    pagination.reset(query.toString())
    if (query.toString() === key) resource.reload()
  }

  return (
    <>
      <PageTitle title="Алерты" description="Журнал событий, повторных срабатываний и обработки" />
      <Paper sx={{ p: 2 }}>
        {mobile && (
          <Button fullWidth onClick={() => { setFiltersOpen((current) => !current) }}
            aria-expanded={filtersOpen} aria-controls="alert-filters">
            {filtersOpen ? 'Свернуть фильтры' : 'Фильтры'}{filterCount > 0 ? ` (${filterCount})` : ''}
          </Button>
        )}
        <Collapse id="alert-filters" in={!mobile || filtersOpen}>
          <Stack spacing={1.5} sx={{ pt: { xs: 1.5, sm: 0 } }}>
            <FilterForm filtersKey={key} onSubmit={filter}
              onReset={() => { setValidation(''); setDraft(undefined); pagination.reset(''); setParams({}) }}>
              <StatusFilter name="severity" label="Важность" value={filters.severity} options={severities} />
              <StatusFilter name="status" label="Статус" value={filters.status} options={statuses} />
              <StatusFilter name="source" label="Источник" value={filters.source} options={sources} />
              <RegistryFilter kind="gateway" value={selection.gatewayId}
                onPick={(gatewayId) => { setDraft({ key, gatewayId }) }} />
              <RegistryFilter key={selection.gatewayId ?? ''} kind="device" value={selection.deviceId} gatewayId={selection.gatewayId}
                onPick={(deviceId) => { setDraft({ ...selection, deviceId }) }} />
              <TextField name="from" label="Начало периода" type="datetime-local" size="small" defaultValue={localValue(filters.from)}
                slotProps={{ inputLabel: { shrink: true } }} />
              <TextField name="to" label="Конец периода" type="datetime-local" size="small" defaultValue={localValue(filters.to)}
                slotProps={{ inputLabel: { shrink: true } }} />
            </FilterForm>
            {validation && <Alert severity="warning">{validation}</Alert>}
          </Stack>
        </Collapse>
      </Paper>
      <ResourceStatus resource={resource} empty={resource.data?.items.length === 0 ? 'Алерты по заданным параметрам не найдены.' : undefined} />
      {!!resource.data?.items.length && (mobile ? (
        <Stack component="ul" role="list" aria-label="Алерты" spacing={1.5} sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {resource.data.items.map((alert) => (
            <Paper key={alert.id} component="li" sx={{ p: 2, minWidth: 0 }}>
              <Stack spacing={1}>
                <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700 }}>
                  <AlertLink alert={alert} listQuery={key} />
                </Typography>
                <Stack direction="row" useFlexGap sx={{ gap: 1, flexWrap: 'wrap' }}>
                  <StatusChip value={alert.severity} />
                  <StatusChip value={alert.status} />
                </Stack>
                <Typography variant="body2" color="text.secondary">
                  {formatDate(alert.lastOccurredAt)} · {statusLabel(alert.source)}
                </Typography>
                <Typography variant="body2" color="text.secondary">Срабатывания: {alert.occurrences}</Typography>
              </Stack>
            </Paper>
          ))}
        </Stack>
      ) : (
        <TableContainer component={Paper}>
          <Table aria-label="Алерты">
            <TableHead><TableRow>
              <TableCell>Событие</TableCell><TableCell>Важность</TableCell><TableCell>Статус</TableCell>
              <TableCell>Источник</TableCell><TableCell align="right">Срабатывания</TableCell><TableCell>Последнее срабатывание</TableCell>
            </TableRow></TableHead>
            <TableBody>{resource.data.items.map((alert) => (
              <TableRow key={alert.id} hover>
                <TableCell sx={{ minWidth: 175, overflowWrap: 'anywhere' }}>
                  <AlertLink alert={alert} listQuery={key} />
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
      ))}
      <CursorControls {...pagination} next={resource.data?.nextCursor} loading={resource.loading} />
    </>
  )
}
