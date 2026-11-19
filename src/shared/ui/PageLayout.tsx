import type { ReactNode } from 'react'
import { Container, Paper, Stack } from '@mui/material'

type PageLayoutProps = {
  children: ReactNode
  maxWidth?: number
}

export function PageLayout({ children, maxWidth }: PageLayoutProps) {
  return (
    <Container
      component="main"
      maxWidth="sm"
      sx={{ minHeight: '100svh', display: 'flex', alignItems: 'center', py: 4 }}
    >
      <Paper sx={{ width: '100%', maxWidth, mx: 'auto', p: { xs: 3, sm: 6 }, textAlign: 'center' }}>
        <Stack spacing={3} sx={{ alignItems: 'center' }}>
          {children}
        </Stack>
      </Paper>
    </Container>
  )
}
