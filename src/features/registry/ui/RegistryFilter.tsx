import { useEffect, useState } from 'react'
import { Autocomplete, TextField } from '@mui/material'
import { getDevice, getGateway, listDevices, listGateways } from '../../../shared/api/platform'
import { useResource } from '../../../shared/api/useResource'
import { isUuid } from '../../../shared/ui/resource'

type RegistryKind = 'gateway' | 'device'
type RegistryOption = { id: string; name?: string; externalId: string }

function optionLabel(option: RegistryOption) {
  return option.name && option.name !== option.externalId ? `${option.name} · ${option.externalId}` : option.externalId
}

async function gatewayOptions(signal: AbortSignal) {
  const items: RegistryOption[] = []
  let cursor: string | undefined
  do {
    const page = await listGateways({ limit: 100, cursor }, signal)
    items.push(...page.items)
    cursor = page.nextCursor
  } while (cursor)
  return items
}

export function RegistryFilter({ kind, value, gatewayId, onPick }: {
  kind: RegistryKind; value?: string; gatewayId?: string; onPick?: (id?: string) => void
}) {
  const [picked, setPicked] = useState<RegistryOption | null>()
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const label = kind === 'gateway' ? 'Шлюз' : 'Устройство'
  const selected = useResource(`${kind}:${value ?? ''}`, 0, (signal): Promise<RegistryOption | null> => {
    if (!value || !isUuid(value)) return Promise.resolve(null)
    return kind === 'gateway' ? getGateway(value, signal) : getDevice(value, signal)
  })

  useEffect(() => {
    if (kind !== 'device') return
    const timer = setTimeout(() => { setQuery(search.trim()) }, 250)
    return () => { clearTimeout(timer) }
  }, [kind, search])

  const options = useResource(JSON.stringify([kind, open, gatewayId, query]), 0,
    async (signal): Promise<RegistryOption[]> => {
      if (!open) return []
      if (kind === 'gateway') return gatewayOptions(signal)
      const page = await listDevices({ gatewayId, q: query || undefined }, signal)
      return page.items
    })
  const fallback = value ? selected.data ?? { id: value, externalId: value } : null
  const choice = picked === undefined ? fallback : picked

  return (
    <>
      <input type="hidden" name={kind === 'gateway' ? 'gatewayId' : 'deviceId'} value={choice?.id ?? ''} />
      <Autocomplete size="small" sx={{ width: { xs: '100%', sm: 240 } }} options={options.data ?? []}
        value={choice} isOptionEqualToValue={(option, current) => option.id === current.id}
        getOptionLabel={optionLabel} open={open} onOpen={() => { setOpen(true); options.reload() }}
        onClose={() => { setOpen(false) }}
        onChange={(_, option) => {
          setPicked(option)
          setSearch('')
          onPick?.(option?.id)
        }}
        onInputChange={(_, text, reason) => { if (reason === 'input' || reason === 'clear') setSearch(text) }}
        filterOptions={kind === 'device' ? (items) => items : undefined}
        loading={options.loading || (kind === 'device' && query !== search.trim())}
        loadingText="Загрузка…"
        noOptionsText={options.error ? 'Список недоступен. Откройте его повторно.' : 'Совпадений нет'}
        openText={`Выбрать: ${label.toLowerCase()}`} clearText="Очистить" closeText="Скрыть список"
        renderInput={(props) => <TextField {...props} label={label} placeholder="Имя или внешний ID" />}
      />
    </>
  )
}
