import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Alert, AlertTitle, Button, InputAdornment, Stack, TextField, Typography } from '@mui/material'
import { Link } from 'react-router'
import { getApiError } from '../../../shared/api/errors'
import type { ApiError } from '../../../shared/api/errors'
import { register } from '../api/register'
import type { RegisteredUser, RegisterRequest } from '../api/register'

type FieldErrors = Partial<Record<keyof RegisterRequest, string>>

function errorMessage(error: ApiError): string {
  if (error.kind === 'network') {
    return 'Не удалось связаться с сервером. Проверьте соединение и попробуйте ещё раз.'
  }
  if (error.status === 409) {
    return 'Этот адрес электронной почты уже зарегистрирован. Укажите другой адрес.'
  }
  if (error.status === 400) {
    return error.detail === 'Validation failed'
      ? 'Данные не прошли проверку на сервере. Проверьте поля и попробуйте ещё раз.'
      : 'Некорректные данные. Проверьте поля и попробуйте ещё раз.'
  }
  if (error.status !== undefined && error.status >= 500) {
    return 'На сервере произошла техническая ошибка. Попробуйте позже.'
  }
  return 'Не удалось зарегистрироваться. Попробуйте ещё раз позже.'
}

export function RegistrationForm() {
  const [values, setValues] = useState<RegisterRequest>({ email: '', displayName: '', password: '' })
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [apiError, setApiError] = useState<ApiError | null>(null)
  const [user, setUser] = useState<RegisteredUser | null>(null)
  const submitting = useRef(false)

  function updateField(field: keyof RegisterRequest, value: string) {
    setValues((current) => ({ ...current, [field]: value }))
    setFieldErrors((current) => ({ ...current, [field]: undefined }))
    setApiError(null)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || user) return

    const errors: FieldErrors = {}
    const form = event.currentTarget
    const emailInput = form.elements.namedItem('email')

    if (!values.email.trim()) {
      errors.email = 'Введите электронную почту.'
    } else if (values.email.length > 254) {
      errors.email = 'Электронная почта должна содержать не более 254 символов.'
    } else if (emailInput instanceof HTMLInputElement && emailInput.validity.typeMismatch) {
      errors.email = 'Введите корректный адрес электронной почты.'
    }

    if (!values.displayName.trim()) {
      errors.displayName = 'Введите отображаемое имя.'
    } else if (values.displayName.length > 128) {
      errors.displayName = 'Имя должно содержать от 1 до 128 символов.'
    }

    if (!values.password) {
      errors.password = 'Введите пароль.'
    } else if (values.password.length < 10 || values.password.length > 128) {
      errors.password = 'Пароль должен содержать от 10 до 128 символов.'
    }

    setFieldErrors(errors)
    setApiError(null)
    if (Object.keys(errors).length > 0) {
      const firstField = Object.keys(errors)[0]
      const input = firstField ? form.elements.namedItem(firstField) : null
      if (input instanceof HTMLInputElement) input.focus()
      return
    }

    submitting.current = true
    setIsSubmitting(true)
    try {
      const registeredUser = await register(values)
      setUser(registeredUser)
      setValues({ email: '', displayName: '', password: '' })
      setShowPassword(false)
    } catch (error: unknown) {
      const problem = getApiError(error)
      setApiError(problem)
      const rejectedFields: FieldErrors = {}
      for (const { field, message } of problem.fields ?? []) {
        if (field === 'email' || field === 'displayName' || field === 'password') rejectedFields[field] = message
      }
      setFieldErrors(rejectedFields)
    } finally {
      submitting.current = false
      setIsSubmitting(false)
    }
  }

  if (user) {
    return (
      <Stack spacing={2} sx={{ width: '100%' }}>
        <Alert severity="success" role="status" sx={{ textAlign: 'left' }}>
          <AlertTitle>Аккаунт создан</AlertTitle>
          Вы успешно зарегистрировались в SensoBazaar. Электронная почта: {user.email}.
        </Alert>
        <Button component={Link} to="/login" variant="contained">Войти</Button>
      </Stack>
    )
  }

  return (
    <Stack
      component="form"
      noValidate
      onSubmit={handleSubmit}
      spacing={2.5}
      aria-label="Регистрация"
      aria-busy={isSubmitting}
      sx={{ width: '100%', textAlign: 'left' }}
    >
      {apiError && (
        <Alert severity="error">
          {errorMessage(apiError)}
          {apiError.traceId && (
            <Typography variant="caption" component="p" sx={{ mt: 1, overflowWrap: 'anywhere' }}>
              Код обращения: {apiError.traceId}
            </Typography>
          )}
        </Alert>
      )}
      <TextField
        id="register-email"
        name="email"
        label="Электронная почта"
        type="email"
        autoComplete="email"
        required
        fullWidth
        disabled={isSubmitting}
        value={values.email}
        onChange={(event) => updateField('email', event.target.value)}
        error={Boolean(fieldErrors.email)}
        helperText={fieldErrors.email}
        slotProps={{ htmlInput: { maxLength: 254 } }}
      />
      <TextField
        id="register-display-name"
        name="displayName"
        label="Отображаемое имя"
        autoComplete="nickname"
        required
        fullWidth
        disabled={isSubmitting}
        value={values.displayName}
        onChange={(event) => updateField('displayName', event.target.value)}
        error={Boolean(fieldErrors.displayName)}
        helperText={fieldErrors.displayName}
        slotProps={{ htmlInput: { minLength: 1, maxLength: 128 } }}
      />
      <TextField
        id="register-password"
        name="password"
        label="Пароль"
        type={showPassword ? 'text' : 'password'}
        autoComplete="new-password"
        required
        fullWidth
        disabled={isSubmitting}
        value={values.password}
        onChange={(event) => updateField('password', event.target.value)}
        error={Boolean(fieldErrors.password)}
        helperText={fieldErrors.password ?? 'От 10 до 128 символов'}
        slotProps={{
          htmlInput: { minLength: 10, maxLength: 128 },
          input: {
            endAdornment: (
              <InputAdornment position="end">
                <Button
                  type="button"
                  size="small"
                  disabled={isSubmitting}
                  aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((current) => !current)}
                  sx={{ minWidth: 0, px: 1 }}
                >
                  {showPassword ? 'Скрыть' : 'Показать'}
                </Button>
              </InputAdornment>
            ),
          },
        }}
      />
      <Button type="submit" variant="contained" size="large" disabled={isSubmitting} fullWidth>
        {isSubmitting ? 'Регистрация…' : 'Зарегистрироваться'}
      </Button>
    </Stack>
  )
}
