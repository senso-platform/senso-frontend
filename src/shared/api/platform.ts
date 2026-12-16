import { apiClient } from './client'
import type { components, operations } from './generated/schema'
import { authenticated, bearer } from './session'

type Schemas = components['schemas']
export type Gateway = Schemas['GatewayDto']
export type Device = Schemas['DeviceDto']
export type AlertRecord = Schemas['AlertDto']
export type AlertSummary = Schemas['AlertSummaryDto']
export type Measurement = Schemas['MeasurementDto']
export type TelemetryPoint = Schemas['TelemetryPointDto']
export type GatewayRegistration = Schemas['GatewayRegistration']
export type DeviceFilters = NonNullable<operations['listDevices']['parameters']['query']>
export type AlertFilters = NonNullable<operations['listAlerts']['parameters']['query']>
export type HistoryFilters = operations['getMeasurements']['parameters']['query']
export type DeviceAction = 'approve' | 'reject' | 'disable' | 'enable'
export type AlertAction = 'acknowledge' | 'resolve'

function read<T>(path: string, signal?: AbortSignal, params?: object) {
  return authenticated(
    async (token) => (await apiClient.get<T>(path, { signal, params, headers: bearer(token) })).data,
    signal,
  )
}

function write<T>(method: 'post' | 'patch', url: string, data?: object, headers?: Record<string, string>) {
  return authenticated(async (token) => (await apiClient.request<T>({
    method, url, data, headers: { ...bearer(token), ...headers },
  })).data)
}

export const profile = (signal?: AbortSignal) => read<Schemas['UserDto']>('/users/me', signal)
export const listGateways = (params: { limit?: number; cursor?: string }, signal?: AbortSignal) =>
  read<Schemas['GatewayPage']>('/gateways', signal, params)
export const getGateway = (id: string, signal?: AbortSignal) => read<Gateway>(`/gateways/${id}`, signal)
export const createGateway = (name: string, idempotencyKey: string) =>
  write<GatewayRegistration>('post', '/gateways', { name }, { 'Idempotency-Key': idempotencyKey })
export const renameGateway = (id: string, name: string) => write<Gateway>('patch', `/gateways/${id}`, { name })

export const listDevices = (filters: DeviceFilters, signal?: AbortSignal) =>
  read<Schemas['DevicePage']>('/devices', signal, filters)
export const getDevice = (id: string, signal?: AbortSignal) => read<Device>(`/devices/${id}`, signal)
export const renameDevice = (id: string, name: string) => write<Device>('patch', `/devices/${id}`, { name })
export const changeDevice = (id: string, action: DeviceAction) => write<Device>('post', `/devices/${id}:${action}`)
export const latestMeasurements = (id: string, signal?: AbortSignal) =>
  read<Measurement[]>(`/devices/${id}/latest`, signal)
export const telemetryHistory = (id: string, filters: HistoryFilters, signal?: AbortSignal) =>
  read<Schemas['TelemetryHistoryDto']>(`/devices/${id}/measurements`, signal, filters)

export const listAlerts = (filters: AlertFilters, signal?: AbortSignal) =>
  read<Schemas['AlertPage']>('/alerts', signal, filters)
export const getAlert = (id: string, signal?: AbortSignal) => read<AlertRecord>(`/alerts/${id}`, signal)
export const alertSummary = (signal?: AbortSignal) => read<AlertSummary>('/alerts/summary', signal)
export const alertHistory = (id: string, signal?: AbortSignal) =>
  read<Schemas['AlertHistoryDto']>(`/alerts/${id}/history`, signal)
export const changeAlert = (id: string, action: AlertAction) => write<AlertRecord>('post', `/alerts/${id}:${action}`)
