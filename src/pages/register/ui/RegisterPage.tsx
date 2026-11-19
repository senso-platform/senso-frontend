import { Link, Stack, Typography } from '@mui/material'
import { Link as RouterLink } from 'react-router'
import { RegistrationForm } from '../../../features/registration/ui/RegistrationForm'
import { PageLayout } from '../../../shared/ui/PageLayout'

export function RegisterPage() {
  return (
    <PageLayout maxWidth={516}>
      <Stack spacing={1.5}>
        <Typography component="p" variant="h6" sx={{ color: 'primary.main', fontWeight: 700 }}>
          SensoBazaar
        </Typography>
        <Typography component="h1" variant="h4" sx={{ fontWeight: 700 }}>
          Создание аккаунта
        </Typography>
      </Stack>
      <RegistrationForm />
      <Link component={RouterLink} to="/">
        На главную
      </Link>
    </PageLayout>
  )
}
