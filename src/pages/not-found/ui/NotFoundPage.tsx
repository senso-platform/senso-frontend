import { Link, Typography } from '@mui/material'
import { Link as RouterLink } from 'react-router'
import { PageLayout } from '../../../shared/ui/PageLayout'

export function NotFoundPage() {
  return (
    <PageLayout>
      <Typography variant="h1">Страница не найдена</Typography>
      <Typography sx={{ color: 'text.secondary' }}>Ошибка 404</Typography>
      <Link component={RouterLink} to="/" sx={{ color: 'primary.main' }}>
        Вернуться на главную
      </Link>
    </PageLayout>
  )
}
