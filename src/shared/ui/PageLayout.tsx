import type { ReactNode } from 'react'
import { Container, Paper, Stack } from '@mui/material'

type PageLayoutProps = {
  children: ReactNode
}

export function PageLayout({ children }: PageLayoutProps) {
  return (
    <Container
      component="main"
      maxWidth="sm"
      sx={{ minHeight: '100svh', display: 'flex', alignItems: 'center', py: 4 }}
    >
      <Paper sx={{ width: '100%', p: { xs: 3, sm: 6 }, textAlign: 'center' }}>
        <Stack spacing={3} sx={{ alignItems: 'center' }}>
          {children}
        </Stack>
      </Paper>
    </Container>
  )
}
