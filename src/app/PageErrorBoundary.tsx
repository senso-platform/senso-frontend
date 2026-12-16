import { Component } from 'react'
import type { ReactNode } from 'react'
import { Alert, Button, Stack } from '@mui/material'
import { Link } from 'react-router'

export class PageErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children

    return (
      <Alert severity="error">
        Не удалось открыть страницу. Перезагрузите её или вернитесь к обзору.
        <Stack direction="row" spacing={1} sx={{ mt: 1, flexWrap: 'wrap' }}>
          <Button size="small" variant="outlined" onClick={() => { window.location.reload() }}>Перезагрузить страницу</Button>
          <Button size="small" component={Link} to="/">К обзору</Button>
        </Stack>
      </Alert>
    )
  }
}
