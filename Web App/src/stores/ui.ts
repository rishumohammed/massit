import { defineStore } from 'pinia';
import { ref } from 'vue';

export type NoticeColor = 'success' | 'error' | 'warning' | 'info';

export const useUiStore = defineStore('ui', () => {
  const savedTheme = localStorage.getItem('massit_admin_theme');
  const isDark = ref(savedTheme === 'dark');

  const snackbar = ref({
    show: false,
    message: '',
    color: 'info' as NoticeColor,
  });

  function toggleTheme(): void {
    isDark.value = !isDark.value;
    localStorage.setItem('massit_admin_theme', isDark.value ? 'dark' : 'light');
  }

  function notify(message: string, color: NoticeColor = 'info'): void {
    snackbar.value = { show: true, message, color };
  }

  return {
    isDark,
    snackbar,
    toggleTheme,
    notify,
  };
});
