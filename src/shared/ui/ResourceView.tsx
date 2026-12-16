import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress,
  Link, MenuItem, Paper, Stack, TextField, Typography,
} from '@mui/material'
import { Link as RouterLink } from 'react-router'
import { apiErrorMessage } from '../api/errors'
import type { ApiError } from '../api/errors'
import { statusLabel } from './resource'

export function ErrorNotice({ error, text, retry }: { error: ApiError; text?: string; retry?: () => void }) {
  return (
    <Alert severity="error" action={retry && <Button color="inherit" size="small" onClick={retry}>Повторить</Button>}>
      {text ?? apiErrorMessage(error)}
      {error.status && error.status < 500 && error.detail && error.detail !== 'Validation failed' && (
        <Typography variant="body2">{error.detail}</Typography>
      )}
      {error.fields?.map(({ field, message }, index) => (
        <Typography key={`${field}-${index}`} variant="body2">{field} — {message}</Typography>
      ))}
      {error.traceId && <Typography variant="caption" component="p">Код обращения {error.traceId}</Typography>}
    </Alert>
  )
}

export function ResourceStatus({ resource, empty, emptyAction }: {
  resource: { loading: boolean; error?: ApiError; reload: () => void }; empty?: string; emptyAction?: ReactNode
}) {
  return (
    <>
      {resource.loading && <LinearProgress aria-label="Загрузка данных" />}
      {resource.error && <ErrorNotice error={resource.error} retry={resource.reload} />}
      {!resource.loading && !resource.error && empty && (
        <Box sx={{ px: 2, py: 2, bgcolor: 'action.hover', borderRadius: 2 }}>
          <Typography variant="body2" color="text.secondary">{empty}</Typography>
          {emptyAction && <Box sx={{ mt: 1 }}>{emptyAction}</Box>}
        </Box>
      )}
    </>
  )
}

export function PageTitle({ title, description, back, action }: {
  title: string; description?: string; back?: { to: string; label: string }; action?: ReactNode
}) {
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}>
      <Box sx={{ minWidth: 0 }}>
        {back && <Link component={RouterLink} to={back.to} underline="hover" variant="body2">← {back.label}</Link>}
        <Typography variant="h1" sx={{ fontSize: { xs: '2rem', md: '2.5rem' }, overflowWrap: 'anywhere' }}>{title}</Typography>
        {description && <Typography color="text.secondary" sx={{ mt: 0.5 }}>{description}</Typography>}
      </Box>
      {action}
    </Stack>
  )
}

export function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Paper component="section" sx={{ p: { xs: 2, sm: 3 }, minWidth: 0 }}>
      <Stack direction="row" useFlexGap sx={{ gap: 1, flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography component="h2" variant="h6" sx={{ overflowWrap: 'anywhere' }}>{title}</Typography>
        {action}
      </Stack>
      {children}
    </Paper>
  )
}

export function Details({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <Box component="dl" sx={{ m: 0, display: 'grid', rowGap: 1.5, columnGap: 2, gridTemplateColumns: { xs: '1fr', sm: 'minmax(120px, 1fr) 2fr' } }}>
      {rows.map(([label, value]) => (
        <Box key={label} sx={{ display: 'contents' }}>
          <Typography component="dt" variant="body2" color="text.secondary">{label}</Typography>
          <Typography component="dd" variant="body2" sx={{ m: 0, overflowWrap: 'anywhere' }}>{value ?? '—'}</Typography>
        </Box>
      ))}
    </Box>
  )
}

const statusColors = {
  ONLINE: 'success', ACTIVE: 'success', RESOLVED: 'success',
  CRITICAL: 'error', REJECTED: 'error', WARNING: 'warning', DEGRADED: 'warning', PENDING: 'warning',
  OPEN: 'info', ACKNOWLEDGED: 'info', INFO: 'info',
} as const

export function StatusChip({ value }: { value: string }) {
  const color = statusColors[value as keyof typeof statusColors] ?? 'default'
  return <Chip size="small" variant="outlined" color={color} label={statusLabel(value)} />
}

export function StatusFilter({ name, label, value, options }: {
  name: string; label: string; value?: string; options: string[]
}) {
  return (
    <TextField name={name} select label={label} defaultValue={value ?? ''} size="small" sx={{ minWidth: 165 }}>
      <MenuItem value="">Любой</MenuItem>
      {options.map((option) => <MenuItem key={option} value={option}>{statusLabel(option)}</MenuItem>)}
    </TextField>
  )
}

export function FilterForm({ filtersKey, onSubmit, onReset, children }: {
  filtersKey: string
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onReset: () => void
  children: ReactNode
}) {
  const [resetCount, setResetCount] = useState(0)
  return (
    <Stack key={`${filtersKey}:${resetCount}`} component="form" aria-label="Фильтры" onSubmit={onSubmit}
      direction="row" useFlexGap sx={{
        gap: 1.5, flexWrap: 'wrap',
        '& > .MuiFormControl-root': { width: { xs: '100%', sm: 'auto' }, maxWidth: '100%' },
      }}>
      {children}
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Button type="submit" variant="contained">Применить</Button>
        <Button onClick={() => { setResetCount((count) => count + 1); onReset() }}>Сбросить</Button>
      </Stack>
    </Stack>
  )
}

export function JsonDetails({ value }: { value: Record<string, unknown> }) {
  return Object.keys(value).length
    ? <Box component="pre" sx={{ m: 0, p: 2, bgcolor: 'action.hover', borderRadius: 2, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: '0.85rem' }}>{JSON.stringify(value, null, 2)}</Box>
    : <Typography variant="body2" color="text.secondary">Дополнительных данных нет.</Typography>
}

export function NameDialog({ title, initial = '', pending, error, errorText, onClose, save }: {
  title: string; initial?: string; pending: boolean; error?: ApiError; errorText?: string
  onClose: () => void; save: (name: string) => void
}) {
  const [name, setName] = useState(initial)
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!pending && name.trim()) save(name.trim())
  }
  return (
    <Dialog open onClose={pending ? undefined : onClose} fullWidth maxWidth="xs" aria-labelledby="name-dialog-title">
      <Box component="form" onSubmit={submit}>
        <DialogTitle id="name-dialog-title">{title}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {error && <ErrorNotice error={error} text={errorText} />}
            <TextField autoFocus required label="Название" value={name} disabled={pending}
              onChange={(event) => { setName(event.target.value) }} slotProps={{ htmlInput: { maxLength: 128 } }} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={pending}>Отмена</Button>
          <Button type="submit" variant="contained" disabled={pending || !name.trim()}>{pending ? 'Сохранение…' : 'Сохранить'}</Button>
        </DialogActions>
      </Box>
    </Dialog>
  )
}

export function ConfirmActionDialog({ title, description, confirmLabel, pending, error, onClose, confirm }: {
  title: string; description: string; confirmLabel: string; pending: boolean; error?: ApiError
  onClose: () => void; confirm: () => void
}) {
  return (
    <Dialog open onClose={pending ? undefined : onClose} fullWidth maxWidth="xs"
      aria-labelledby="confirm-action-title" aria-describedby="confirm-action-description">
      <DialogTitle id="confirm-action-title">{title}</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Typography id="confirm-action-description">{description}</Typography>
          {error && <ErrorNotice error={error} />}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button autoFocus disabled={pending} onClick={onClose}>Отмена</Button>
        <Button color="error" variant="contained" disabled={pending} onClick={confirm}>{confirmLabel}</Button>
      </DialogActions>
    </Dialog>
  )
}

export function CursorControls({ index, next, loading, move }: {
  index: number; next?: string | null; loading: boolean; move: (next?: string) => void
}) {
  if (!index && !next) return null
  return (
    <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end', alignItems: 'center' }}>
      <Button disabled={!index || loading} onClick={() => { move() }}>Назад</Button>
      <Typography variant="body2" color="text.secondary">Страница {index + 1}</Typography>
      <Button disabled={!next || loading} onClick={() => { if (next) move(next) }}>Далее</Button>
    </Stack>
  )
}
