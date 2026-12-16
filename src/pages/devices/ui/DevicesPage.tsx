import type { FormEvent } from 'react'
import { Button, Link, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField } from '@mui/material'
import { Link as RouterLink, useSearchParams } from 'react-router'
import { RegistryFilter } from '../../../features/registry/ui/RegistryFilter'
import { useRealtime } from '../../../features/realtime/model/realtime'
import { listDevices } from '../../../shared/api/platform'
import type { DeviceFilters } from '../../../shared/api/platform'
import { useResource } from '../../../shared/api/useResource'
import { CursorControls, FilterForm, PageTitle, ResourceStatus, StatusChip, StatusFilter } from '../../../shared/ui/ResourceView'
import { formatDate } from '../../../shared/ui/resource'
import { useCursor } from '../../../shared/ui/useCursor'

const statuses = ['PENDING', 'ACTIVE', 'REJECTED', 'DISABLED']
const connectivity = ['UNKNOWN', 'ONLINE', 'OFFLINE']

export function DevicesPage() {
  const [params, setParams] = useSearchParams()
  const { versions } = useRealtime()
  const key = params.toString()
  const pagination = useCursor(key)
  const filters: DeviceFilters = {
    gatewayId: params.get('gatewayId') || undefined,
    status: statuses.find((value) => value === params.get('status')) as DeviceFilters['status'],
    connectivity: connectivity.find((value) => value === params.get('connectivity')) as DeviceFilters['connectivity'],
    type: params.get('type') || undefined,
    q: params.get('q') || undefined,
  }
  const resource = useResource(JSON.stringify([filters, pagination.cursor]), versions.devices,
    (signal) => listDevices({ ...filters, cursor: pagination.cursor }, signal))

  function filter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const query = new URLSearchParams()
    for (const [name, raw] of new FormData(event.currentTarget)) {
      const value = String(raw).trim()
      if (value) query.set(name, name === 'type' ? value.toUpperCase() : value)
    }
    setParams(query)
    pagination.reset(query.toString())
    if (query.toString() === key) resource.reload()
  }

  return (
    <>
      <PageTitle title="Устройства" description="Реестр устройств, обнаруженных шлюзами" />
      <Paper sx={{ p: 2 }}>
        <FilterForm filtersKey={key} onSubmit={filter} onReset={() => { pagination.reset(''); setParams({}) }}>
          <TextField name="q" label="Имя или внешний ID" defaultValue={filters.q} size="small"
            slotProps={{ htmlInput: { maxLength: 128 } }} />
          <StatusFilter name="status" label="Статус" value={filters.status} options={statuses} />
          <StatusFilter name="connectivity" label="Связь" value={filters.connectivity} options={connectivity} />
          <TextField name="type" label="Тип" defaultValue={filters.type} size="small"
            slotProps={{ htmlInput: { pattern: '[a-zA-Z0-9_]{2,32}' } }} />
          <RegistryFilter kind="gateway" value={filters.gatewayId} />
        </FilterForm>
      </Paper>
      <ResourceStatus resource={resource} empty={resource.data?.items.length === 0
        ? (key ? 'Устройства по заданным параметрам не найдены.' : 'Устройств пока нет. Они появятся, когда подключённый шлюз обнаружит датчики.')
        : undefined}
        emptyAction={!key && <Button component={RouterLink} to="/gateways" size="small">Перейти к шлюзам</Button>} />
      {!!resource.data?.items.length && (
        <TableContainer component={Paper}>
          <Table aria-label="Устройства">
            <TableHead><TableRow>
              <TableCell>Устройство</TableCell><TableCell>Тип</TableCell><TableCell>Статус</TableCell>
              <TableCell>Связь</TableCell><TableCell>Последняя связь</TableCell>
            </TableRow></TableHead>
            <TableBody>{resource.data.items.map((device) => (
              <TableRow key={device.id} hover>
                <TableCell sx={{ minWidth: 150, overflowWrap: 'anywhere' }}>
                  <Link component={RouterLink} to={`/devices/${device.id}`} state={{ listQuery: key }} underline="hover">
                    {device.name || device.externalId}
                  </Link>
                </TableCell>
                <TableCell>{device.deviceType}</TableCell>
                <TableCell><StatusChip value={device.status} /></TableCell>
                <TableCell><StatusChip value={device.connectivity} /></TableCell>
                <TableCell>{formatDate(device.lastSeenAt)}</TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
        </TableContainer>
      )}
      <CursorControls {...pagination} next={resource.data?.nextCursor} loading={resource.loading} />
    </>
  )
}
