<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { useDisplay } from 'vuetify';
import { useAuthStore } from '@/stores/auth';
import { useUiStore } from '@/stores/ui';

const router = useRouter();
const { mdAndUp } = useDisplay();
const authStore = useAuthStore();
const uiStore = useUiStore();

const drawer = ref(mdAndUp.value);

const navItems = [
  { title: 'Home', icon: 'mdi-home-outline', to: '/home' },
  { title: 'Ask AI', icon: 'mdi-message-text-outline', to: '/chat' },
  { title: 'Document Library', icon: 'mdi-bookshelf', to: '/library' },
  { title: 'History', icon: 'mdi-history', to: '/history' },
  { title: 'Settings', icon: 'mdi-cog-outline', to: '/settings' },
];

async function handleLogout() {
  await authStore.logout();
  router.push('/login');
}
</script>

<template>
  <v-layout class="min-h-screen">
    <v-navigation-drawer
      v-model="drawer"
      :permanent="mdAndUp"
      width="248"
      color="surface"
    >
      <div class="pa-4 d-flex align-center ga-3">
        <v-avatar color="primary" size="36" rounded="lg">
          <v-icon icon="mdi-book-search-outline" color="on-primary" size="20" />
        </v-avatar>
        <div>
          <div class="text-subtitle-1 font-weight-bold leading-tight">Massit</div>
          <div class="text-caption text-medium-emphasis">Document Assistant</div>
        </div>
      </div>

      <v-divider />

      <v-list nav density="comfortable" class="pa-2">
        <v-list-item
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          :prepend-icon="item.icon"
          :title="item.title"
          rounded="lg"
          color="primary"
          class="mb-1"
        />
      </v-list>

      <template #append>
        <v-divider />
        <div class="pa-3">
          <div class="mb-2 text-truncate">
            <div class="text-body-2 font-weight-medium text-truncate">
              {{ authStore.user?.fullName ?? 'User' }}
            </div>
            <div class="text-caption text-medium-emphasis text-truncate">
              {{ authStore.user?.email }}
            </div>
          </div>
          <v-btn
            block
            variant="tonal"
            color="secondary"
            size="small"
            prepend-icon="mdi-logout"
            @click="handleLogout"
          >
            Sign Out
          </v-btn>
        </div>
      </template>
    </v-navigation-drawer>

    <v-app-bar flat border="b" color="surface" height="58">
      <v-app-bar-nav-icon
        v-if="!mdAndUp"
        aria-label="Toggle navigation"
        @click="drawer = !drawer"
      />
      <v-toolbar-title class="text-subtitle-1 font-weight-semibold">
        Massit Regulatory &amp; Document Assistant
      </v-toolbar-title>
      <v-spacer />
      <v-btn
        :icon="uiStore.isDark ? 'mdi-weather-sunny' : 'mdi-weather-night'"
        variant="text"
        :aria-label="uiStore.isDark ? 'Switch to light mode' : 'Switch to dark mode'"
        @click="uiStore.toggleTheme"
      />
    </v-app-bar>

    <v-main class="bg-background">
      <v-container fluid class="pa-4 pa-md-6" style="max-width: 1200px">
        <router-view />
      </v-container>
    </v-main>
  </v-layout>
</template>
