import { Button, Typography } from '@mui/material'
import { Link as RouterLink } from 'react-router'
import { PageLayout } from '../../../shared/ui/PageLayout'

export function HomePage() {
  return (
    <PageLayout>
      <Typography variant="h1">SensoBazaar</Typography>
      <Typography sx={{ color: 'text.secondary' }}>
        Платформа мониторинга IoT-устройств
      </Typography>
      <Button component={RouterLink} to="/login" variant="contained">Войти</Button>
      <Button component={RouterLink} to="/register">Создать аккаунт</Button>
    </PageLayout>
  )
}
