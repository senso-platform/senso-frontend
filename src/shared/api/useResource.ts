import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { getApiError } from './errors'
import type { ApiError } from './errors'

export type Resource<T> = {
  data?: T
  error?: ApiError
  loading: boolean
  refreshing: boolean
  reload: () => void
}

type ReadQueue = { signal: AbortSignal; requested?: string; running: boolean }

export function useResource<T>(
  key: string, revision: number | string, request: (signal: AbortSignal) => Promise<T>,
): Resource<T> {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{
    key: string; version: string; data?: T; error?: ApiError
  }>()
  const queue = useRef<ReadQueue>(undefined)
  const load = useEffectEvent(request)
  const version = `${revision}:${attempt}`

  useEffect(() => {
    const controller = new AbortController()
    queue.current = { signal: controller.signal, running: false }
    return () => { controller.abort() }
  }, [key])

  useEffect(() => {
    const active = queue.current
    if (!active) return
    active.requested = version
    if (active.running) return

    async function readPending(current: ReadQueue) {
      current.running = true
      // Collapse live invalidations while a read is in flight so frequent events cannot starve the read.
      while (current.requested !== undefined && !current.signal.aborted) {
        const requestVersion = current.requested
        current.requested = undefined
        try {
          const data = await load(current.signal)
          if (!current.signal.aborted) setResult({ key, version: requestVersion, data })
        } catch (error) {
          if (!current.signal.aborted) {
            const problem = getApiError(error)
            setResult((previous) => ({
              key, version: requestVersion, error: problem,
              data: previous?.key === key && ![401, 403, 404].includes(problem.status ?? 0) ? previous.data : undefined,
            }))
          }
        }
      }
      current.running = false
    }

    void readPending(active)
  }, [key, version])

  const current = result?.key === key ? result : undefined
  const pending = current?.version !== version
  const hasData = current?.data !== undefined

  return {
    data: current?.data,
    error: hasData || !pending ? current?.error : undefined,
    loading: pending && !hasData,
    refreshing: pending && hasData,
    reload: () => { setAttempt((value) => value + 1) },
  }
}
