import { useEffect, useEffectEvent, useState } from 'react'
import { getApiError } from './errors'
import type { ApiError } from './errors'

export function useResource<T>(
  key: string, revision: number | string, request: (signal: AbortSignal) => Promise<T>,
) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{
    key: string; version: string; data?: T; error?: ApiError
  }>()
  const load = useEffectEvent(request)
  const version = `${revision}:${attempt}`

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ key, version, data })
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          const problem = getApiError(error)
          setResult((previous) => ({
            key, version, error: problem,
            data: previous?.key === key && ![401, 403, 404].includes(problem.status ?? 0) ? previous.data : undefined,
          }))
        }
      },
    )
    return () => { controller.abort() }
  }, [key, version])

  const current = result?.key === key ? result : undefined
  return {
    data: current?.data,
    error: current?.version === version ? current.error : undefined,
    loading: current?.version !== version,
    reload: () => { setAttempt((value) => value + 1) },
  }
}
