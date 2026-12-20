<script setup lang="ts">
import { computed } from 'vue';
import { useUiStore } from '@/stores/ui';

const uiStore = useUiStore();
const themeName = computed(() => (uiStore.isDark ? 'portalDark' : 'portalLight'));
</script>

<template>
  <v-app :theme="themeName">
    <router-view />
    <v-snackbar
      v-model="uiStore.snackbar.show"
      :color="uiStore.snackbar.color"
      location="bottom right"
      :timeout="4000"
    >
      {{ uiStore.snackbar.message }}
    </v-snackbar>
  </v-app>
</template>
