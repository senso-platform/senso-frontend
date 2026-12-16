import type { FormEvent } from 'react'
import { Alert, Button, LinearProgress, Stack, TextField, Typography } from '@mui/material'
import { Link, Navigate, useLocation } from 'react-router'
import { login, retryLogout, useSession } from '../../../shared/api/session'
import { useAction } from '../../../shared/api/useAction'
import { PageLayout } from '../../../shared/ui/PageLayout'
import { ErrorNotice } from '../../../shared/ui/ResourceView'

export function LoginPage() {
  const session = useSession()
  const action = useAction()
  const { state } = useLocation()
  const from: unknown = state?.from
  const target = typeof from === 'string' && from.startsWith('/') && !/^\/[/\\]/.test(from) ? from : '/'
  if (session.status === 'authenticated') return <Navigate to={target} replace />

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    void action.run(async () => {
      await login({ email: String(data.get('email')).trim(), password: String(data.get('password')) })
    })
  }

  return (
    <PageLayout maxWidth={480}>
      <Typography variant="h1">Вход</Typography>
      <Stack component="form" onSubmit={submit} spacing={2} sx={{ width: '100%', textAlign: 'left' }}>
        {session.status === 'loading' && <LinearProgress aria-label="Восстановление сеанса" />}
        {session.status === 'anonymous' && session.logoutPending && (
          <Alert severity="info" action={<Button color="inherit" size="small" onClick={() => { void retryLogout() }}>Повторить</Button>}>
            Вы вышли из приложения. Завершение сеанса на сервере ожидает подключения.
          </Alert>
        )}
        {action.error && <ErrorNotice error={action.error} text={action.error.status === 401 ? 'Проверьте почту и пароль.' : undefined} />}
        <TextField required name="email" label="Электронная почта" type="email" autoComplete="email" />
        <TextField required name="password" label="Пароль" type="password" autoComplete="current-password" />
        <Button type="submit" variant="contained" disabled={action.pending || session.status === 'loading'}>
          {action.pending ? 'Вход…' : 'Войти'}
        </Button>
      </Stack>
      <Button component={Link} to="/register">Создать аккаунт</Button>
    </PageLayout>
  )
}
