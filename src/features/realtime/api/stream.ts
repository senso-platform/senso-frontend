import { apiBase } from '../../../shared/api/client'
import { HttpStatusError } from '../../../shared/api/errors'
import { authenticated, bearer } from '../../../shared/api/session'

export async function readStream(
  deviceId: string | undefined, signal: AbortSignal,
  onEvent: (event: string, data: unknown) => void, onActivity: () => void,
) {
  const query = deviceId ? `?${new URLSearchParams({ deviceIds: deviceId })}` : ''
  const response = await authenticated(async (token) => {
    const result = await fetch(`${apiBase}/stream${query}`, {
      headers: { ...bearer(token), Accept: 'text/event-stream' }, signal, cache: 'no-store',
    })
    if (!result.ok) {
      await result.body?.cancel()
      throw new HttpStatusError(result.status)
    }
    return result
  }, signal)
  if (!response.body || !response.headers.get('Content-Type')?.startsWith('text/event-stream')) {
    await response.body?.cancel()
    throw new Error('Invalid event stream')
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let line = ''
  let event = ''
  let data: string[] = []
  let previousWasCR = false

  function consumeLine(value: string) {
    if (!value) {
      if (data.length) {
        let payload: unknown
        try { payload = JSON.parse(data.join('\n')) } catch { payload = undefined }
        if (payload !== undefined) onEvent(event, payload)
      }
      event = ''
      data = []
      return
    }
    const delimiter = value.indexOf(':')
    const field = delimiter === -1 ? value : value.slice(0, delimiter)
    let fieldValue = delimiter === -1 ? '' : value.slice(delimiter + 1)
    if (fieldValue.startsWith(' ')) fieldValue = fieldValue.slice(1)
    if (field === 'event') event = fieldValue
    if (field === 'data') data.push(fieldValue)
  }

  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      onActivity()
      for (const character of value) {
        if (character === '\n' && previousWasCR) {
          previousWasCR = false
          continue
        }
        previousWasCR = character === '\r'
        if (previousWasCR || character === '\n') {
          consumeLine(line)
          line = ''
        } else {
          line += character
        }
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined)
    reader.releaseLock()
  }
}
