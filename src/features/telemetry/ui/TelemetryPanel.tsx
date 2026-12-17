import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  Alert, Autocomplete, Button, MenuItem, Stack, Table, TableBody, TableCell, TableContainer, TableHead,
  TablePagination, TableRow, TextField, Typography, createFilterOptions,
} from '@mui/material'
import { latestMeasurements, telemetryHistory } from '../../../shared/api/platform'
import type { Device, HistoryFilters, Measurement, TelemetryPoint } from '../../../shared/api/platform'
import { useResource } from '../../../shared/api/useResource'
import { Panel, ResourceStatus } from '../../../shared/ui/ResourceView'
import { formatDate, formatNumber, localDateTime } from '../../../shared/ui/resource'
import { metricLabel, unitLabel } from '../model/metrics'
import { MeasurementChart } from './MeasurementChart'

const resolutionLabels: Record<string, string> = { raw: 'Исходные значения', '1m': 'По минутам', '1h': 'По часам' }
const emptyMeasurements: Record<Device['status'], string> = {
  PENDING: 'Одобрите устройство в его карточке. После этого здесь появятся новые показания.',
  REJECTED: 'Устройство отклонено. Новые показания не сохраняются.',
  DISABLED: 'Включите устройство, чтобы возобновить сбор показаний.',
  ACTIVE: 'Измерений пока нет. Проверьте подключение датчика и дождитесь передачи показаний.',
}
const filterMetrics = createFilterOptions<string>({ stringify: (metric) => `${metricLabel(metric)} ${metric}` })
const telemetryFormLayout = {
  display: 'grid', gap: 1.5, alignItems: 'start',
  gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr)) auto' },
}

function lastHour() {
  const end = new Date(Date.now() + 60_000)
  return { from: localDateTime(new Date(end.getTime() - 3_600_000)), to: localDateTime(end) }
}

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

function HistoryResult({ deviceId, query, revision, unit }: { deviceId: string; query: HistoryFilters; revision: string; unit?: string }) {
  const requestKey = JSON.stringify(query)
  const history = useResource(requestKey, revision, (signal) => telemetryHistory(deviceId, query, signal))
  const data = history.data

  return (
    <>
      {data && <Typography variant="subtitle2">
        {metricLabel(query.metric)} · Период запроса {formatDate(query.from)} — {formatDate(query.to)}
      </Typography>}
      <ResourceStatus resource={history} empty={data?.points.length === 0 ? 'За выбранный период измерений нет.' : undefined} />
      {!!data?.points.length && <Typography variant="body2" color="text.secondary">
        Разрешение ответа · {resolutionLabels[data.resolution] ?? data.resolution}
        {data.resolution !== query.resolution ? ' (сервер выбрал более крупный интервал)' : ''}
        {unit ? ` · ${unit}` : ''}
      </Typography>}
      {!!data?.points.length && (
        <>
          <MeasurementChart key={requestKey} points={data.points} metric={metricLabel(query.metric)} unit={unit}
            from={query.from} to={query.to} resolution={data.resolution} />
          <PointsTable key={requestKey} points={data.points} aggregated={data.resolution !== 'raw'} />
        </>
      )}
    </>
  )
}

export function TelemetryPanel({ device, revision, live }: { device: Device; revision: number; live: Measurement[] }) {
  const latest = useResource(device.id, revision, (signal) => latestMeasurements(device.id, signal))
  const [relativeRange, setRelativeRange] = useState(lastHour)
  const [customRange, setCustomRange] = useState<ReturnType<typeof lastHour>>()
  const [selectedMetric, setSelectedMetric] = useState<string | null>()
  const [metricInput, setMetricInput] = useState<string>()
  const [manualMetric, setManualMetric] = useState<string>()
  const [query, setQuery] = useState<HistoryFilters>()
  const [resolution, setResolution] = useState('raw')
  const [requestNumber, setRequestNumber] = useState(0)
  const [validation, setValidation] = useState('')
  const units = new Map(device.capabilities.map((capability) => [capability.metric, unitLabel(capability.unit)]))
  const measurements = new Map(latest.data?.map((measurement) => [measurement.metric, { measurement, live: false }]))
  for (const measurement of live) {
    const previous = measurements.get(measurement.metric)
    if (!previous || Date.parse(measurement.ts) > Date.parse(previous.measurement.ts)) {
      measurements.set(measurement.metric, { measurement, live: true })
    } else if (Date.parse(measurement.ts) === Date.parse(previous.measurement.ts)) {
      measurements.set(measurement.metric, { measurement: previous.measurement, live: true })
    }
  }
  const rows = [...measurements.values()].sort((a, b) => a.measurement.metric.localeCompare(b.measurement.metric))
  const metrics = [...new Set([...units.keys(), ...measurements.keys()])].sort()
  const defaultMetric = device.capabilities[0]?.metric ?? metrics[0] ?? null
  const metricValue = selectedMetric === undefined ? defaultMetric : selectedMetric
  const inputValue = metricInput ?? (metricValue ? metricLabel(metricValue) : '')
  const range = customRange ?? relativeRange
  const enteredMetric = inputValue.trim().toLowerCase()
  const metric = manualMetric === undefined
    ? (metricInput === undefined ? metricValue : metrics.find((option) => (
      option.toLowerCase() === enteredMetric || metricLabel(option).toLowerCase() === enteredMetric
    )))
    : manualMetric.trim()
  const draftChanged = query && (query.metric !== metric || query.resolution !== resolution
    || localDateTime(new Date(query.from)) !== range.from || localDateTime(new Date(query.to)) !== range.to)

  function loadHistory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const period = customRange ?? lastHour()
    const from = new Date(period.from)
    const to = new Date(period.to)
    const days = resolution === '1m' ? 6 : 365
    if (!metric) {
      setValidation('Выберите метрику из списка или укажите её точный код.')
      return
    }
    if (!(from < to)) {
      setValidation('Укажите период с началом раньше окончания.')
      return
    }
    if (to.getTime() - from.getTime() > days * 86_400_000) {
      setValidation(`Для выбранного разрешения период не должен превышать ${days} сут.`)
      return
    }
    setValidation('')
    if (!customRange) setRelativeRange(period)
    setQuery({ metric, from: from.toISOString(), to: to.toISOString(), resolution })
    setRequestNumber((previous) => previous + 1)
  }

  return (
    <>
      <Panel title="Последние измерения" action={<Button onClick={latest.reload} disabled={latest.loading || latest.refreshing}>Обновить</Button>}>
        <ResourceStatus resource={latest} empty={!rows.length ? emptyMeasurements[device.status] : undefined} />
        {!!rows.length && (
          <TableContainer>
            <Table size="small" aria-label="Последние измерения">
              <TableHead><TableRow>
                <TableCell>Метрика</TableCell><TableCell align="right">Значение</TableCell><TableCell>Время измерения</TableCell><TableCell>Источник</TableCell>
              </TableRow></TableHead>
              <TableBody>{rows.map(({ measurement, live: streamed }) => (
                <TableRow key={measurement.metric}>
                  <TableCell>{metricLabel(measurement.metric)}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                    {formatNumber(measurement.value)} {units.get(measurement.metric)}
                  </TableCell>
                  <TableCell>{formatDate(measurement.ts)}</TableCell>
                  <TableCell>{streamed ? 'Прямой эфир' : 'Сохранённое'}</TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          </TableContainer>
        )}
      </Panel>
      <Panel title="История измерений" action={
        <Button size="small" onClick={() => { setCustomRange(undefined); setRelativeRange(lastHour()); setValidation('') }}>
          Последний час
        </Button>
      }>
        <Stack spacing={2}>
          <Stack component="form" onSubmit={loadHistory} sx={telemetryFormLayout}>
            {manualMetric === undefined ? <Autocomplete forcePopupIcon openOnFocus clearOnBlur={false} size="small"
              options={metrics} filterOptions={filterMetrics} getOptionLabel={metricLabel}
              value={metricValue} inputValue={inputValue}
              onChange={(_, value) => { setSelectedMetric(value); setMetricInput(undefined); setValidation('') }}
              onInputChange={(_, value, reason) => { if (reason === 'input') setMetricInput(value) }}
              openText="Показать метрики" closeText="Скрыть метрики" clearText="Очистить метрику"
              renderOption={(props, metric) => {
                const { key, ...optionProps } = props
                const label = metricLabel(metric)
                return <li key={key} {...optionProps}>{[label, label !== metric ? metric : undefined, units.get(metric)].filter(Boolean).join(' · ')}</li>
              }}
              renderInput={(props) => <TextField {...props} label="Метрика" required
                slotProps={{ ...props.slotProps, htmlInput: { ...props.slotProps.htmlInput, maxLength: 64 } }} />}
            /> : <TextField label="Код метрики" value={manualMetric} required size="small"
              onChange={(event) => { setManualMetric(event.target.value) }}
              slotProps={{ htmlInput: { maxLength: 64 } }} />}
            <TextField name="from" label="Начало периода" type="datetime-local" required value={range.from} size="small"
              onChange={(event) => { setCustomRange({ ...range, from: event.target.value }) }}
              slotProps={{ inputLabel: { shrink: true } }} />
            <TextField name="to" label="Конец периода" type="datetime-local" required value={range.to} size="small"
              onChange={(event) => { setCustomRange({ ...range, to: event.target.value }) }}
              slotProps={{ inputLabel: { shrink: true } }} />
            <TextField name="resolution" label="Разрешение" value={resolution} select size="small"
              onChange={(event) => { setResolution(event.target.value) }}>
              {Object.entries(resolutionLabels).map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
            </TextField>
            <Button type="submit" variant="contained">Показать</Button>
            <Button type="button" size="small" sx={{ gridColumn: '1 / -1', justifySelf: 'start' }}
              onClick={() => { setManualMetric(manualMetric === undefined ? '' : undefined); setValidation('') }}>
              {manualMetric === undefined ? 'Ввести код метрики' : 'Выбрать из списка'}
            </Button>
          </Stack>
          {validation && <Alert severity="warning">{validation}</Alert>}
          {draftChanged && <Typography variant="body2" color="text.secondary">
            Показан предыдущий запрос. Нажмите «Показать», чтобы применить новые параметры.
          </Typography>}
          {query && <HistoryResult deviceId={device.id} query={query} revision={`${revision}:${requestNumber}`} unit={units.get(query.metric)} />}
        </Stack>
      </Panel>
    </>
  )
}
