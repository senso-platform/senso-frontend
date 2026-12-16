import { useState } from 'react'

export function useCursor(key = '') {
  const [state, setState] = useState<{ key: string; trail: (string | undefined)[] }>({ key, trail: [undefined] })
  const trail = state.key === key ? state.trail : [undefined]
  return {
    index: trail.length - 1,
    cursor: trail.at(-1),
    move(next?: string) {
      setState({ key, trail: next ? [...trail, next] : trail.slice(0, -1) })
    },
    reset(nextKey = key) { setState({ key: nextKey, trail: [undefined] }) },
  }
}
