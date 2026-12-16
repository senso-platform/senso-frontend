import { useLocation } from 'react-router'

export function useListPath(path: string) {
  const query: unknown = useLocation().state?.listQuery
  return typeof query === 'string' && query ? `${path}?${query}` : path
}
