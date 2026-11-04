import { Typography } from '@mui/material'
import { PageLayout } from '../../../shared/ui/PageLayout'

export function HomePage() {
  return (
    <PageLayout>
      <Typography variant="h1">SensoBazaar</Typography>
      <Typography sx={{ color: 'text.secondary' }}>
        Платформа мониторинга IoT-устройств
      </Typography>
    </PageLayout>
  )
}
