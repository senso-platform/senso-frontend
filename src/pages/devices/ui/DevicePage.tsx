import { useState } from 'react'
import { Button, Chip, Link, Stack } from '@mui/material'
import { Link as RouterLink, useParams } from 'react-router'
import { useRealtime } from '../../../features/realtime/model/realtime'
import { metricLabel, unitLabel } from '../../../features/telemetry/model/metrics'
import { TelemetryPanel } from '../../../features/telemetry/ui/TelemetryPanel'
import { changeDevice, getDevice, renameDevice } from '../../../shared/api/platform'
import type { Device, DeviceAction } from '../../../shared/api/platform'
import { useAction } from '../../../shared/api/useAction'
import { useResource } from '../../../shared/api/useResource'
import { ConfirmActionDialog, Details, ErrorNotice, JsonDetails, NameDialog, PageTitle, Panel, ResourceStatus, StatusChip } from '../../../shared/ui/ResourceView'
import { formatDate, isUuid } from '../../../shared/ui/resource'
import { useListPath } from '../../../shared/ui/useListPath'

const actions: Record<Device['status'], [DeviceAction, string][]> = {
  PENDING: [['approve', 'Одобрить'], ['reject', 'Отклонить']],
  ACTIVE: [['disable', 'Отключить']],
  REJECTED: [],
  DISABLED: [['enable', 'Включить']],
}

export function DevicePage() {
  const id = (useParams().id ?? '').toLowerCase()
  if (!isUuid(id)) return <PageTitle title="Устройство не найдено" back={{ to: '/devices', label: 'Устройства' }} />
  return <DeviceDetails key={id} id={id} />
}

function DeviceDetails({ id }: { id: string }) {
  const backTo = useListPath('/devices')
  const { versions, live, invalidate } = useRealtime()
  const resource = useResource(id, versions.devices, (signal) => getDevice(id, signal))
  const [editing, setEditing] = useState(false)
  const [confirming, setConfirming] = useState<'reject' | 'disable'>()
  const rename = useAction()
  const transition = useAction()
  const device = resource.data

  function renameTo(name: string) {
    void rename.run(async () => {
      await renameDevice(id, name)
      setEditing(false)
      invalidate('devices')
    })
  }

  function transitionTo(action: DeviceAction) {
    void transition.run(async () => {
      await changeDevice(id, action)
      setConfirming(undefined)
      invalidate('devices')
      invalidate('telemetry')
    }, (error) => { if (error.status === 409) invalidate('devices') })
  }

  function chooseTransition(action: DeviceAction) {
    if (action === 'reject' || action === 'disable') {
      transition.clear()
      setConfirming(action)
    } else {
      transitionTo(action)
    }
  }

  return (
    <>
      <PageTitle title={device?.name || device?.externalId || 'Устройство'} back={{ to: backTo, label: 'Устройства' }}
        action={device && <Button variant="outlined" disabled={transition.pending} onClick={() => { rename.clear(); setEditing(true) }}>Переименовать</Button>} />
      <ResourceStatus resource={resource} />
      {device && (
        <>
          <Panel title="Сведения об устройстве">
            <Stack spacing={2}>
              {!confirming && transition.error && <ErrorNotice error={transition.error} />}
              <Details rows={[
                ['Статус', <StatusChip value={device.status} />], ['Связь', <StatusChip value={device.connectivity} />],
                ['Тип', device.deviceType], ['Внешний ID', device.externalId], ['ID устройства', device.id],
                ['Шлюз', <Link component={RouterLink} to={`/gateways/${device.gatewayId}`}>{device.gatewayId}</Link>],
                ['Последняя связь', formatDate(device.lastSeenAt)], ['Обнаружено', formatDate(device.createdAt)],
                ['Одобрено', formatDate(device.approvedAt)], ['Кем одобрено', device.approvedBy],
                ['Метрики', device.capabilities.length ? (
                  <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap' }}>
                    {device.capabilities.map(({ metric, unit }, index) => (
                      <Chip key={`${metric}-${index}`} size="small" label={[metricLabel(metric), unitLabel(unit)].filter(Boolean).join(' · ')} />
                    ))}
                  </Stack>
                ) : '—'],
              ]} />
              <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: 'wrap' }}>
                {actions[device.status]?.map(([action, label]) => (
                  <Button key={action} variant={action === 'approve' || action === 'enable' ? 'contained' : 'outlined'}
                    disabled={transition.pending || resource.loading} onClick={() => { chooseTransition(action) }}>{label}</Button>
                ))}
                <Button component={RouterLink} to={`/alerts?deviceId=${id}`}>Алерты устройства</Button>
              </Stack>
            </Stack>
          </Panel>
          <TelemetryPanel device={device} revision={versions.telemetry} live={live.filter((item) => item.deviceId === id)} />
          <Panel title="Метаданные"><JsonDetails value={device.metadata ?? {}} /></Panel>
        </>
      )}
      {editing && <NameDialog title="Переименовать устройство" initial={device?.name} pending={rename.pending}
        error={rename.error} save={renameTo} onClose={() => { setEditing(false) }} />}
      {device && confirming && (
        <ConfirmActionDialog
          title={`${confirming === 'reject' ? 'Отклонить' : 'Отключить'} «${device.name || device.externalId}»?`}
          description={confirming === 'reject'
            ? 'Устройство не будет допущено к сбору измерений.'
            : 'Платформа перестанет сохранять новые показания. История измерений сохранится.'}
          confirmLabel={confirming === 'reject' ? 'Отклонить устройство' : 'Отключить устройство'}
          pending={transition.pending} error={transition.error} confirm={() => { transitionTo(confirming) }}
          onClose={() => { transition.clear(); setConfirming(undefined) }}
        />
      )}
    </>
  )
}
