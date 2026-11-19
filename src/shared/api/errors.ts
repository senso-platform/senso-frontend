import { isAxiosError } from 'axios'

export type ApiError = {
  kind: 'network' | 'http' | 'unknown'
  status?: number
  detail?: string
  traceId?: string
}

export function getApiError(error: unknown): ApiError {
  if (!isAxiosError<unknown>(error)) {
    return { kind: 'unknown' }
  }

  if (!error.response) {
    return { kind: error.request ? 'network' : 'unknown' }
  }

  const data: unknown = error.response.data
  const problem = typeof data === 'object' && data !== null ? data : {}

  return {
    kind: 'http',
    status: error.response.status,
    detail: 'detail' in problem && typeof problem.detail === 'string' ? problem.detail : undefined,
    traceId: 'traceId' in problem && typeof problem.traceId === 'string' ? problem.traceId : undefined,
  }
}
