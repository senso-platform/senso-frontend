import { useSyncExternalStore } from 'react'
import { apiClient } from './client'
import { getApiError } from './errors'
import type { ApiError } from './errors'
import type { components } from './generated/schema'

type LoginResult = components['schemas']['LoginResponse']
export type LoginRequest = components['schemas']['LoginRequest']

type Session =
  | { status: 'loading' }
  | { status: 'authenticated' }
  | { status: 'anonymous'; logoutPending: boolean }
  | { status: 'error'; error: ApiError }

let session: Session = { status: 'loading' }
let token: { value: string; expiresAt: number; subject?: string } | undefined
let generation = 0
let refreshRequest: Promise<string> | undefined
let logoutRequest: Promise<void> | undefined
let pendingInMemory = false
let logoutStorageAvailable = true
const listeners = new Set<() => void>()
const channel = typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel('senso-session')
const lockName = 'senso-refresh-cookie'
const logoutMarker = 'senso-pending-logout'

function publish(next: Session) {
  session = next
  for (const listener of listeners) listener()
}

function reset() {
  generation++
  token = undefined
  publish({ status: 'anonymous', logoutPending: hasPendingLogout() })
}

function hasPendingLogout() {
  if (logoutStorageAvailable) {
    try { return localStorage.getItem(logoutMarker) === '1' } catch { logoutStorageAvailable = false }
  }
  return pendingInMemory
}

function showLogoutStatus() {
  if (session.status === 'anonymous') publish({ status: 'anonymous', logoutPending: hasPendingLogout() })
}

function markLogout(pending: boolean) {
  pendingInMemory = pending
  try {
    if (pending) localStorage.setItem(logoutMarker, '1')
    else localStorage.removeItem(logoutMarker)
    logoutStorageAvailable = true
  } catch {
    logoutStorageAvailable = false
  }
  showLogoutStatus()
}

channel?.addEventListener('message', ({ data }) => {
  if (data !== 'login' && data !== 'logout') return
  pendingInMemory = data === 'logout'
  reset()
})

window.addEventListener('storage', (event) => {
  if (event.key !== logoutMarker) return
  if (hasPendingLogout() && session.status !== 'anonymous') reset()
  else showLogoutStatus()
})

window.addEventListener('online', () => {
  if (hasPendingLogout()) void retryLogout()
})

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function useSession() {
  return useSyncExternalStore(subscribe, () => session)
}

export function sessionSubject() {
  return token?.subject
}

function subjectOf(jwt: string): string | undefined {
  const payload = jwt.split('.')[1]
  if (!payload) return undefined
  try {
    const claims: unknown = JSON.parse(atob(payload.replaceAll('-', '+').replaceAll('_', '/')))
    if (typeof claims === 'object' && claims && 'sub' in claims && typeof claims.sub === 'string') return claims.sub
  } catch {
    return undefined
  }
}

function storeToken(data: LoginResult, priorSubject?: string) {
  if (typeof data?.accessToken !== 'string' || !data.accessToken || !(data.expiresInSeconds > 0)) {
    throw new Error('Invalid session response')
  }
  const subject = subjectOf(data.accessToken)
  if (priorSubject && subject !== priorSubject) {
    reset()
    throw new DOMException('Session owner changed', 'AbortError')
  }
  token = { value: data.accessToken, subject, expiresAt: Date.now() + data.expiresInSeconds * 1000 }
  if (session.status !== 'authenticated') publish({ status: 'authenticated' })
  return token.value
}

function withCookieLock<T>(callback: () => Promise<T>): Promise<T> {
  return navigator.locks ? navigator.locks.request(lockName, callback) : callback()
}

function refresh() {
  if (refreshRequest) return refreshRequest
  const currentGeneration = generation
  const priorSubject = token?.subject

  refreshRequest = withCookieLock(async () => {
    if (generation !== currentGeneration || hasPendingLogout()) throw new DOMException('Session changed', 'AbortError')
    const { data } = await apiClient.post<LoginResult>('/auth/refresh')
    if (generation !== currentGeneration) throw new DOMException('Session changed', 'AbortError')
    return storeToken(data, priorSubject)
  }).catch((error: unknown) => {
    if (generation === currentGeneration && getApiError(error).status === 401) reset()
    throw error
  }).finally(() => { refreshRequest = undefined })
  return refreshRequest
}

export async function restoreSession() {
  if (hasPendingLogout()) {
    reset()
    void retryLogout()
    return
  }
  const currentGeneration = generation
  publish({ status: 'loading' })
  try {
    await refresh()
  } catch (error) {
    if (generation === currentGeneration) publish({ status: 'error', error: getApiError(error) })
  }
}

export async function login(credentials: LoginRequest) {
  await refreshRequest?.catch(() => undefined)
  await withCookieLock(async () => {
    const { data } = await apiClient.post<LoginResult>('/auth/login', credentials)
    generation++
    markLogout(false)
    storeToken(data)
    channel?.postMessage('login')
  })
}

async function revokeSession(previous?: typeof token) {
  const send = async (value: string) => {
    await apiClient.post('/auth/logout', undefined, { headers: bearer(value) })
  }
  if (previous) {
    try {
      await send(previous.value)
      return
    } catch (error) {
      if (getApiError(error).status !== 401) throw error
    }
  }

  try {
    const { data } = await apiClient.post<LoginResult>('/auth/refresh')
    if (!previous?.subject || previous.subject === subjectOf(data.accessToken)) await send(data.accessToken)
  } catch (error) {
    if (getApiError(error).status !== 401) throw error
  }
}

function finishLogout(previous?: typeof token) {
  if (logoutRequest) return logoutRequest
  logoutRequest = withCookieLock(async () => {
    if (!hasPendingLogout()) return
    await revokeSession(previous)
    markLogout(false)
  }).catch(() => {
    // The local session stays closed. A reload cannot restore it while revocation is pending.
  }).finally(() => { logoutRequest = undefined })
  return logoutRequest
}

export function retryLogout() {
  return finishLogout()
}

export function logout() {
  const previous = token
  markLogout(true)
  reset()
  channel?.postMessage('logout')
  return finishLogout(previous)
}

export function bearer(accessToken: string) {
  return { Authorization: `Bearer ${accessToken}` }
}

export async function authenticated<T>(
  request: (accessToken: string) => Promise<T>, signal?: AbortSignal,
): Promise<T> {
  if (session.status !== 'authenticated') throw new DOMException('Session unavailable', 'AbortError')
  const currentGeneration = generation
  const send = (accessToken: string) => {
    signal?.throwIfAborted()
    if (currentGeneration !== generation) throw new DOMException('Session changed', 'AbortError')
    return request(accessToken)
  }
  signal?.throwIfAborted()
  const usedToken = token && token.expiresAt > Date.now() + 10_000 ? token.value : await refresh()
  try {
    return await send(usedToken)
  } catch (error) {
    if (getApiError(error).status !== 401 || currentGeneration !== generation) throw error
    signal?.throwIfAborted()
    const nextToken = token && token.value !== usedToken ? token.value : await refresh()
    return send(nextToken)
  }
}
