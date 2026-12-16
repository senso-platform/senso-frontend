import { useState } from 'react'
import { Button, Divider, Link, Stack } from '@mui/material'
import { Link as RouterLink, useParams } from 'react-router'
import { useRealtime } from '../../../features/realtime/model/realtime'
import { alertHistory, changeAlert, getAlert } from '../../../shared/api/platform'
import type { AlertAction } from '../../../shared/api/platform'
import { useAction } from '../../../shared/api/useAction'
import { useResource } from '../../../shared/api/useResource'
import { ConfirmActionDialog, Details, ErrorNotice, JsonDetails, PageTitle, Panel, ResourceStatus, StatusChip } from '../../../shared/ui/ResourceView'
import { formatDate, formatNumber, isUuid, statusLabel } from '../../../shared/ui/resource'
import { useListPath } from '../../../shared/ui/useListPath'

export function AlertPage() {
  const id = (useParams().id ?? '').toLowerCase()
  if (!isUuid(id)) return <PageTitle title="Алерт не найден" back={{ to: '/alerts', label: 'Алерты' }} />
  return <AlertDetails key={id} id={id} />
}

function AlertDetails({ id }: { id: string }) {
  const backTo = useListPath('/alerts')
  const { versions, invalidate } = useRealtime()
  const resource = useResource(`alert:${id}`, versions.alerts, (signal) => getAlert(id, signal))
  const history = useResource(`history:${id}`, versions.alerts, (signal) => alertHistory(id, signal))
  const action = useAction()
  const [confirming, setConfirming] = useState(false)
  const alert = resource.data

  function transition(next: AlertAction) {
    void action.run(async () => {
      await changeAlert(id, next)
      setConfirming(false)
      invalidate('alerts')
    }, (error) => { if (error.status === 409) invalidate('alerts') })
  }

  return (
    <>
      <PageTitle title={alert?.message || alert?.code || 'Алерт'} description={alert?.message ? alert.code : undefined}
        back={{ to: backTo, label: 'Алерты' }} />
      <ResourceStatus resource={resource} />
      {alert && (
        <>
          <Panel title="Сведения о событии">
            <Stack spacing={2}>
              {!confirming && action.error && <ErrorNotice error={action.error} />}
              <Details rows={[
                ['Статус', <StatusChip value={alert.status} />], ['Важность', <StatusChip value={alert.severity} />],
                ['Источник', statusLabel(alert.source)], ['Срабатывания', formatNumber(alert.occurrences)],
                ['Первое срабатывание', formatDate(alert.firstOccurredAt)], ['Последнее срабатывание', formatDate(alert.lastOccurredAt)],
                ['Создан', formatDate(alert.createdAt)], ['Подтверждён', formatDate(alert.acknowledgedAt)],
                ['Кем подтверждён', alert.acknowledgedBy], ['Закрыт', formatDate(alert.resolvedAt)], ['Кем закрыт', alert.resolvedBy],
                ['Шлюз', <Link component={RouterLink} to={`/gateways/${alert.gatewayId}`}>{alert.gatewayId}</Link>],
                ['Устройство', alert.deviceId && <Link component={RouterLink} to={`/devices/${alert.deviceId}`}>{alert.deviceId}</Link>],
                ['ID алерта', alert.id],
              ]} />
              {alert.status !== 'RESOLVED' && <Stack direction="row" spacing={1}>
                {alert.status === 'OPEN' && <Button variant="contained" disabled={action.pending || resource.loading}
                  onClick={() => { transition('acknowledge') }}>Подтвердить</Button>}
                <Button variant="outlined" disabled={action.pending || resource.loading}
                  onClick={() => { action.clear(); setConfirming(true) }}>Закрыть</Button>
              </Stack>}
            </Stack>
          </Panel>
          <Panel title="Данные события"><JsonDetails value={alert.details ?? {}} /></Panel>
        </>
      )}
      {alert && <Panel title="История обработки">
        <ResourceStatus resource={history} empty={history.data?.items.length === 0 ? 'История пока пуста.' : undefined} />
        <Stack divider={<Divider />} spacing={2}>
          {history.data?.items.map((entry) => (
            <Stack key={entry.action} spacing={1}>
              <Details rows={[
                ['Действие', <StatusChip value={entry.action} />], ['Время', formatDate(entry.at)], ['Исполнитель', entry.actor ?? 'Система'],
              ]} />
              {!!Object.keys(entry.details ?? {}).length && <JsonDetails value={entry.details} />}
            </Stack>
          ))}
        </Stack>
      </Panel>}
      {confirming && alert && (
        <ConfirmActionDialog title={`Закрыть алерт «${alert.message || alert.code}»?`}
          description="Алерт уйдёт из списка незакрытых. Закрытие останется в истории обработки."
          confirmLabel="Закрыть алерт" pending={action.pending} error={action.error}
          confirm={() => { transition('resolve') }} onClose={() => { action.clear(); setConfirming(false) }} />
      )}
    </>
  )
}
