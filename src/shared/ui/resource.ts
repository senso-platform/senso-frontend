export const uuidPattern = '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}'
export const isUuid = (value: string) => new RegExp(`^${uuidPattern}$`).test(value)

const statusNames: Record<string, string> = {
  UNKNOWN: 'Неизвестно', ONLINE: 'В сети', OFFLINE: 'Не в сети', DEGRADED: 'Ограниченная работа',
  PENDING: 'На согласовании', ACTIVE: 'Активно', REJECTED: 'Отклонено', DISABLED: 'Отключено',
  OPEN: 'Открыт', ACKNOWLEDGED: 'Подтверждён', RESOLVED: 'Закрыт', RAISED: 'Создан',
  CRITICAL: 'Критический', WARNING: 'Предупреждение', INFO: 'Информация',
  GATEWAY_IDS: 'IDS шлюза', SYSTEM: 'Система', SERVER_RULE: 'Правило сервера',
  USER: 'Пользователь', ADMIN: 'Администратор',
}

export function statusLabel(value: string) { return statusNames[value] ?? value }

const dateFormat = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'medium' })
const numberFormat = new Intl.NumberFormat('ru-RU', { maximumSignificantDigits: 9 })

export function formatDate(value?: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : dateFormat.format(date)
}

export function formatNumber(value?: number | null) {
  return value == null ? '—' : numberFormat.format(value)
}

export function localDateTime(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}
