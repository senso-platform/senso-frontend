import { useId, useState } from 'react'
import type { FormEvent } from 'react'
import {
  Alert, Button, MenuItem, Stack, Table, TableBody, TableCell, TableContainer, TableHead,
  TablePagination, TableRow, TextField, Typography,
} from '@mui/material'
import { latestMeasurements, telemetryHistory } from '../../../shared/api/platform'
import type { Device, HistoryFilters, Measurement, TelemetryPoint } from '../../../shared/api/platform'
import { useResource } from '../../../shared/api/useResource'
import { Panel, ResourceStatus } from '../../../shared/ui/ResourceView'
import { formatDate, formatNumber, localDateTime } from '../../../shared/ui/resource'
import { MeasurementChart } from './MeasurementChart'

const resolutionLabels: Record<string, string> = { raw: 'Исходные значения', '1m': 'По минутам', '1h': 'По часам' }

function PointsTable({ points, aggregated }: { points: TelemetryPoint[]; aggregated: boolean }) {
  const [offset, setOffset] = useState(0)
  const size = 15
  const page = Math.max(0, Math.min(offset, Math.ceil(points.length / size) - 1))

  return (
    <>
      <TableContainer>
        <Table size="small" aria-label="История измерений">
          <TableHead><TableRow>
            <TableCell>Время</TableCell><TableCell align="right">{aggregated ? 'Среднее' : 'Значение'}</TableCell>
            {aggregated && <><TableCell align="right">Мин.</TableCell><TableCell align="right">Макс.</TableCell><TableCell align="right">Отсчётов</TableCell></>}
          </TableRow></TableHead>
          <TableBody>{points.slice(page * size, (page + 1) * size).map((point, index) => (
            <TableRow key={`${point.ts}-${index}`}>
              <TableCell>{formatDate(point.ts)}</TableCell><TableCell align="right">{formatNumber(point.value)}</TableCell>
              {aggregated && <><TableCell align="right">{formatNumber(point.min)}</TableCell><TableCell align="right">{formatNumber(point.max)}</TableCell><TableCell align="right">{formatNumber(point.samples)}</TableCell></>}
            </TableRow>
          ))}</TableBody>
        </Table>
      </TableContainer>
      {points.length > size && <TablePagination component="div" count={points.length} page={page} rowsPerPage={size} rowsPerPageOptions={[]}
        onPageChange={(_, next) => { setOffset(next) }} labelDisplayedRows={({ from, to, count }) => `${from}–${to} из ${count}`}
        getItemAriaLabel={(type) => type === 'next' ? 'Следующая страница' : 'Предыдущая страница'} />}
    </>
  )
}

function HistoryResult({ deviceId, query, revision, unit }: { deviceId: string; query: HistoryFilters; revision: number; unit?: string }) {
  const history = useResource(JSON.stringify(query), revision, (signal) => telemetryHistory(deviceId, query, signal))
  const data = history.data

  return (
    <>
      <ResourceStatus resource={history} empty={data?.points.length === 0 ? 'За выбранный период измерений нет.' : undefined} />
      {data && <Typography variant="body2" color="text.secondary">
        Разрешение ответа · {resolutionLabels[data.resolution] ?? data.resolution}
        {data.resolution !== query.resolution ? ' (сервер выбрал более крупный интервал)' : ''}
        {unit ? ` · ${unit}` : ''}
      </Typography>}
      {!!data?.points.length && (
        <>
          <MeasurementChart points={data.points} metric={query.metric} unit={unit} from={query.from} to={query.to} />
          <PointsTable points={data.points} aggregated={data.resolution !== 'raw'} />
        </>
      )}
    </>
  )
}

export function TelemetryPanel({ device, revision, live }: { device: Device; revision: number; live: Measurement[] }) {
  const latest = useResource(device.id, revision, (signal) => latestMeasurements(device.id, signal))
  const [initialRange] = useState(() => {
    const now = new Date(Date.now() + 60_000)
    return [localDateTime(new Date(now.getTime() - 3_600_000)), localDateTime(now)]
  })
  const [query, setQuery] = useState<HistoryFilters>()
  const [requestNumber, setRequestNumber] = useState(0)
  const [validation, setValidation] = useState('')
  const suggestions = useId()
  const units = new Map(device.capabilities.map((capability) => [capability.metric, capability.unit]))
  const measurements = new Map(latest.data?.map((measurement) => [measurement.metric, { measurement, live: false }]))
  for (const measurement of live) {
    const previous = measurements.get(measurement.metric)
    if (!previous || Date.parse(measurement.ts) > Date.parse(previous.measurement.ts)) {
      measurements.set(measurement.metric, { measurement, live: true })
    }
  }
  const rows = [...measurements.values()].sort((a, b) => a.measurement.metric.localeCompare(b.measurement.metric))
  const metrics = [...new Set([...units.keys(), ...measurements.keys()])].sort()

  function loadHistory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const from = new Date(String(data.get('from')))
    const to = new Date(String(data.get('to')))
    const metric = String(data.get('metric')).trim()
    const resolution = String(data.get('resolution'))
    const days = resolution === '1m' ? 6 : 365
    if (!metric || !(from < to)) {
      setValidation('Укажите метрику и период с началом раньше окончания.')
      return
    }
    if (to.getTime() - from.getTime() > days * 86_400_000) {
      setValidation(`Для выбранного разрешения период не должен превышать ${days} сут.`)
      return
    }
    setValidation('')
    setQuery({ metric, from: from.toISOString(), to: to.toISOString(), resolution })
    setRequestNumber((previous) => previous + 1)
  }

  return (
    <>
      <Panel title="Последние измерения" action={<Button onClick={latest.reload} disabled={latest.loading}>Обновить</Button>}>
        <ResourceStatus resource={latest} empty={!rows.length ? 'Сохранённых измерений пока нет.' : undefined} />
        {!!rows.length && (
          <TableContainer>
            <Table size="small" aria-label="Последние измерения">
              <TableHead><TableRow>
                <TableCell>Метрика</TableCell><TableCell align="right">Значение</TableCell><TableCell>Время измерения</TableCell><TableCell>Источник</TableCell>
              </TableRow></TableHead>
              <TableBody>{rows.map(({ measurement, live: streamed }) => (
                <TableRow key={measurement.metric}>
                  <TableCell>{measurement.metric}</TableCell>
                  <TableCell align="right">{formatNumber(measurement.value)} {units.get(measurement.metric)}</TableCell>
                  <TableCell>{formatDate(measurement.ts)}</TableCell>
                  <TableCell>{streamed ? 'Прямой эфир' : 'Сохранённое'}</TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          </TableContainer>
        )}
      </Panel>
      <Panel title="История измерений">
        <Stack spacing={2}>
          <Stack component="form" onSubmit={loadHistory} direction="row" useFlexGap sx={{ gap: 1.5, flexWrap: 'wrap' }}>
            <TextField name="metric" label="Метрика" size="small" required defaultValue={device.capabilities[0]?.metric ?? ''}
              slotProps={{ htmlInput: { list: suggestions, maxLength: 64 } }} />
            <datalist id={suggestions}>{metrics.map((metric) => <option key={metric} value={metric} />)}</datalist>
            <TextField name="from" label="С" type="datetime-local" required defaultValue={initialRange[0]} size="small"
              slotProps={{ inputLabel: { shrink: true } }} />
            <TextField name="to" label="По" type="datetime-local" required defaultValue={initialRange[1]} size="small"
              slotProps={{ inputLabel: { shrink: true } }} />
            <TextField name="resolution" label="Разрешение" defaultValue="raw" select size="small" sx={{ minWidth: 180 }}>
              {Object.entries(resolutionLabels).map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
            </TextField>
            <Button type="submit" variant="contained">Показать</Button>
          </Stack>
          {validation && <Alert severity="warning">{validation}</Alert>}
          {query && <HistoryResult key={requestNumber} deviceId={device.id} query={query} revision={revision} unit={units.get(query.metric)} />}
        </Stack>
      </Panel>
    </>
  )
}
