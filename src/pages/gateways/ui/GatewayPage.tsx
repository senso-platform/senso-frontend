import { useState } from 'react'
import { Button, Stack } from '@mui/material'
import { Link, useParams } from 'react-router'
import { useRealtime } from '../../../features/realtime/model/realtime'
import { getGateway, renameGateway } from '../../../shared/api/platform'
import { useAction } from '../../../shared/api/useAction'
import { useResource } from '../../../shared/api/useResource'
import { Details, NameDialog, PageTitle, Panel, ResourceStatus, StatusChip } from '../../../shared/ui/ResourceView'
import { formatDate, isUuid } from '../../../shared/ui/resource'

export function GatewayPage() {
  const id = (useParams().id ?? '').toLowerCase()
  if (!isUuid(id)) return <PageTitle title="Шлюз не найден" back={{ to: '/gateways', label: 'Шлюзы' }} />
  return <GatewayDetails key={id} id={id} />
}

function GatewayDetails({ id }: { id: string }) {
  const { versions, invalidate } = useRealtime()
  const gateway = useResource(id, versions.gateways, (signal) => getGateway(id, signal))
  const [editing, setEditing] = useState(false)
  const action = useAction()
  const data = gateway.data

  function rename(name: string) {
    void action.run(async () => {
      await renameGateway(id, name)
      setEditing(false)
      invalidate('gateways')
    })
  }

  return (
    <>
      <PageTitle title={data?.name ?? 'Шлюз'} back={{ to: '/gateways', label: 'Шлюзы' }}
        action={data && <Button variant="outlined" onClick={() => { action.clear(); setEditing(true) }}>Переименовать</Button>} />
      <ResourceStatus resource={gateway} />
      {data && (
        <Panel title="Подключение" action={<StatusChip value={data.state} />}>
          <Details rows={[
            ['MQTT-логин и внешний ID', data.externalId],
            ['Прошивка', data.firmware], ['Последняя связь', formatDate(data.lastSeenAt)],
            ['Создан', formatDate(data.createdAt)], ['ID шлюза', data.id],
          ]} />
          <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
            <Button component={Link} to={`/devices?gatewayId=${id}`}>Устройства шлюза</Button>
            <Button component={Link} to={`/alerts?gatewayId=${id}`}>Алерты шлюза</Button>
          </Stack>
        </Panel>
      )}
      {editing && (
        <NameDialog title="Переименовать шлюз" initial={data?.name} pending={action.pending} error={action.error}
          save={rename} onClose={() => { setEditing(false) }} />
      )}
    </>
  )
}
