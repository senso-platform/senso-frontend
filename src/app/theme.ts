import { createTheme } from '@mui/material/styles'

export const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: '#2563EB' },
    background: { default: '#F5F7FA', paper: '#FFFFFF' },
    text: { primary: '#172033', secondary: '#5D687A' },
    divider: '#DCE2EA',
    success: { main: '#15803D' },
    warning: { main: '#B45309' },
    error: { main: '#B91C1C' },
  },
  spacing: 8,
  shape: { borderRadius: 12 },
  typography: {
    fontFamily: 'Roboto, Arial, sans-serif',
    h1: {
      fontSize: 'clamp(2rem, 6vw, 3rem)',
      fontWeight: 700,
      lineHeight: 1.2,
    },
    body1: { lineHeight: 1.6 },
    button: { textTransform: 'none' },
  },
  components: {
    MuiPaper: {
      defaultProps: { variant: 'outlined' },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
    },
  },
})
