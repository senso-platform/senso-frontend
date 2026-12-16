import { createContext, useContext } from 'react'
import type { Measurement } from '../../../shared/api/platform'

export type Topic = 'gateways' | 'devices' | 'alerts' | 'telemetry'
export type StreamStatus = 'connecting' | 'online' | 'retrying' | 'limited'

export const realtimeContext = createContext<{
  status: StreamStatus
  versions: Record<Topic, number>
  live: Measurement[]
  invalidate: (topic: Topic) => void
} | null>(null)

export function useRealtime() {
  const context = useContext(realtimeContext)
  if (!context) throw new Error('RealtimeProvider is missing')
  return context
}
