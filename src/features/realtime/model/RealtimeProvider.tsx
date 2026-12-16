import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { readStream } from '../api/stream'
import { getApiError } from '../../../shared/api/errors'
import type { Measurement } from '../../../shared/api/platform'
import { realtimeContext } from './realtime'
import type { StreamStatus, Topic } from './realtime'

const initialVersions = { gateways: 0, devices: 0, alerts: 0, telemetry: 0 }
const pollingInterval = 10_000

function liveMeasurements(payload: unknown, deviceId?: string): Measurement[] {
  if (!deviceId || typeof payload !== 'object' || !payload
    || !('deviceId' in payload) || payload.deviceId !== deviceId
    || !('ts' in payload) || typeof payload.ts !== 'string' || !Number.isFinite(Date.parse(payload.ts))
    || !('metrics' in payload) || typeof payload.metrics !== 'object' || !payload.metrics) return []

  const ts = payload.ts
  return Object.entries(payload.metrics).flatMap(([metric, value]) => (
    typeof value === 'number' && Number.isFinite(value) ? [{ deviceId, metric, value, ts }] : []
  ))
}

export function RealtimeProvider({ children, deviceId }: { children: ReactNode; deviceId?: string }) {
  const [versions, setVersions] = useState(initialVersions)
  const [stream, setStream] = useState<{ deviceId?: string; status: StreamStatus }>({ status: 'connecting' })
  const [measurements, setMeasurements] = useState<{ deviceId?: string; items: Measurement[] }>({ items: [] })
  const subscribed = useRef<string | undefined>(undefined)
  const invalidate = useCallback((topic: Topic) => {
    setVersions((current) => ({ ...current, [topic]: current[topic] + 1 }))
  }, [])

  useEffect(() => {
    const lifetime = new AbortController()
    let subscription = deviceId
    let delay = 1000
    let ready = false
    let retry: ReturnType<typeof setTimeout> | undefined
    let batch: ReturnType<typeof setTimeout> | undefined
    const changes = new Set<Topic>()

    function schedule(...topics: Topic[]) {
      for (const topic of topics) changes.add(topic)
      if (batch !== undefined) return
      batch = setTimeout(() => {
        batch = undefined
        const dirty = [...changes]
        changes.clear()
        setVersions((previous) => {
          const next = { ...previous }
          for (const topic of dirty) next[topic]++
          return next
        })
      }, 350)
    }

    function onEvent(name: string, data: unknown) {
      if (lifetime.signal.aborted) return
      switch (name) {
        case 'stream.ready':
          ready = true
          delay = 1000
          setStream({ deviceId, status: subscription === deviceId ? 'online' : 'limited' })
          schedule('alerts', 'devices', 'gateways', 'telemetry')
          break
        case 'alert.created':
        case 'alert.updated':
          schedule('alerts')
          break
        case 'device.updated':
          schedule('devices')
          break
        case 'gateway.status':
          schedule('gateways')
          break
        case 'telemetry': {
          const items = liveMeasurements(data, subscription)
          if (!items.length) break
          setMeasurements((previous) => {
            const latest = new Map(
              (previous.deviceId === subscription ? previous.items : []).map((item) => [item.metric, item]),
            )
            for (const item of items) {
              const old = latest.get(item.metric)
              if (!old || Date.parse(item.ts) >= Date.parse(old.ts)) latest.set(item.metric, item)
            }
            return { deviceId: subscription, items: [...latest.values()] }
          })
          break
        }
      }
    }

    async function connect() {
      const connection = new AbortController()
      let watchdog: ReturnType<typeof setTimeout> | undefined
      function activity() {
        clearTimeout(watchdog)
        watchdog = setTimeout(() => { connection.abort() }, 45_000)
      }
      activity()
      try {
        await readStream(subscription, AbortSignal.any([lifetime.signal, connection.signal]), onEvent, activity)
      } catch (problem) {
        const status = getApiError(problem).status
        if (subscription && (status === 400 || status === 403 || status === 404)) {
          subscription = undefined
        }
        if (status === 429) delay = Math.max(delay, 5000)
      } finally {
        clearTimeout(watchdog)
      }
      if (lifetime.signal.aborted) return
      ready = false
      setMeasurements({ deviceId, items: [] })
      setStream({ deviceId, status: 'retrying' })
      retry = setTimeout(() => { void connect() }, delay)
      delay = Math.min(delay * 2, 30_000)
    }

    const poll = setInterval(() => {
      if (!ready) {
        setStream((current) => current.deviceId === deviceId && current.status === 'retrying'
          ? current : { deviceId, status: 'retrying' })
        schedule('alerts', 'devices', 'gateways', 'telemetry')
      }
    }, pollingInterval)

    // Let the service see the old transport close before opening the new subscription.
    retry = setTimeout(() => {
      if (subscribed.current !== deviceId) setMeasurements({ deviceId, items: [] })
      subscribed.current = deviceId
      void connect()
    }, 0)
    return () => {
      lifetime.abort()
      clearTimeout(retry)
      clearTimeout(batch)
      clearInterval(poll)
    }
  }, [deviceId])

  return (
    <realtimeContext.Provider value={{
      status: stream.deviceId === deviceId ? stream.status : 'connecting',
      versions,
      live: measurements.deviceId === deviceId ? measurements.items : [],
      invalidate,
    }}>
      {children}
    </realtimeContext.Provider>
  )
}
