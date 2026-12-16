import { useRef, useState } from 'react'
import { getApiError } from './errors'
import type { ApiError } from './errors'

export function useAction() {
  const running = useRef(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<ApiError>()

  async function run(task: () => Promise<void>, onError?: (error: ApiError) => void) {
    if (running.current) return
    running.current = true
    setPending(true)
    setError(undefined)
    try {
      await task()
    } catch (failure) {
      const problem = getApiError(failure)
      setError(problem)
      onError?.(problem)
    } finally {
      running.current = false
      setPending(false)
    }
  }

  return { pending, error, run, clear: () => { setError(undefined) } }
}
