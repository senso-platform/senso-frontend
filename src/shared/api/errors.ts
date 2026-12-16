import { isAxiosError } from 'axios'

export type ApiError = {
  kind: 'network' | 'http' | 'unknown'
  status?: number
  detail?: string
  traceId?: string
  fields?: { field: string; message: string }[]
}

export class HttpStatusError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`)
  }
}

export function getApiError(error: unknown): ApiError {
  if (error instanceof HttpStatusError) return { kind: 'http', status: error.status }
  if (!isAxiosError<unknown>(error)) {
    return { kind: 'unknown' }
  }

  if (!error.response) {
    return { kind: error.request ? 'network' : 'unknown' }
  }

  const data: unknown = error.response.data
  const problem = typeof data === 'object' && data !== null ? data : {}
  const fields: ApiError['fields'] = []
  if ('errors' in problem && Array.isArray(problem.errors)) {
    for (const entry of problem.errors as unknown[]) {
      if (typeof entry === 'object' && entry && 'field' in entry && 'message' in entry
        && typeof entry.field === 'string' && typeof entry.message === 'string') {
        fields.push({ field: entry.field, message: entry.message })
      }
    }
  }

  return {
    kind: 'http',
    status: error.response.status,
    detail: 'detail' in problem && typeof problem.detail === 'string' ? problem.detail : undefined,
    traceId: 'traceId' in problem && typeof problem.traceId === 'string' ? problem.traceId : undefined,
    fields,
  }
}

export function apiErrorMessage(error: ApiError) {
  if (error.kind === 'network') return 'Сервер недоступен. Проверьте соединение и повторите запрос.'
  switch (error.status) {
    case 400: return 'Сервер отклонил параметры запроса.'
    case 401: return 'Сеанс истёк. Войдите снова.'
    case 403: return 'У вас нет доступа к этой операции.'
    case 404: return 'Объект не найден или недоступен.'
    case 409: return 'Действие конфликтует с текущим состоянием объекта. Обновите данные.'
    case 429: return 'Слишком много запросов. Попробуйте чуть позже.'
    default: return 'Не удалось выполнить запрос. Попробуйте ещё раз.'
  }
}
