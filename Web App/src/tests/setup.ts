import { config } from '@vue/test-utils';
import { vuetify } from '@/plugins/vuetify';

config.global.plugins = [vuetify];

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  window.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
