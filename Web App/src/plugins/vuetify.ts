import { createVuetify, type ThemeDefinition } from 'vuetify';
import '@mdi/font/css/materialdesignicons.css';
import 'vuetify/styles';

// Apple-inspired neutral-first palette (Section 8.4.3)
const massitLight: ThemeDefinition = {
  dark: false,
  colors: {
    background: '#F5F5F7',
    surface: '#FFFFFF',
    'surface-variant': '#EFEFF4',
    primary: '#2563EB',
    'on-primary': '#FFFFFF',
    secondary: '#6E6E73',
    'on-background': '#1D1D1F',
    'on-surface': '#1D1D1F',
    success: '#16A34A',
    warning: '#D97706',
    error: '#DC2626',
    info: '#0284C7',
    outline: '#D2D2D7',
  },
};

const massitDark: ThemeDefinition = {
  dark: true,
  colors: {
    background: '#000000',
    surface: '#1C1C1E',
    'surface-variant': '#2C2C2E',
    primary: '#3B82F6',
    'on-primary': '#FFFFFF',
    secondary: '#98989D',
    'on-background': '#F5F5F7',
    'on-surface': '#F5F5F7',
    success: '#22C55E',
    warning: '#F59E0B',
    error: '#EF4444',
    info: '#38BDF8',
    outline: '#38383A',
  },
};

export const vuetify = createVuetify({
  theme: {
    defaultTheme: 'massitLight',
    themes: {
      massitLight,
      massitDark,
    },
  },
  defaults: {
    VCard: {
      elevation: 0,
      rounded: 'lg',
      border: true,
    },
    VBtn: {
      rounded: 'lg',
      style: 'text-transform: none; letter-spacing: 0;',
    },
    VTextField: {
      variant: 'outlined',
      density: 'comfortable',
      color: 'primary',
    },
    VSelect: {
      variant: 'outlined',
      density: 'comfortable',
      color: 'primary',
    },
    VTextarea: {
      variant: 'outlined',
      density: 'comfortable',
      color: 'primary',
    },
    VDataTable: {
      density: 'comfortable',
      hover: true,
    },
  },
});
