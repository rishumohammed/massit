<script setup lang="ts">
import { useRouter } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import { useUiStore } from '@/stores/ui';

const router = useRouter();
const authStore = useAuthStore();
const uiStore = useUiStore();

async function handleLogout() {
  await authStore.logout();
  router.push('/login');
}
</script>

<template>
  <div style="max-width: 680px">
    <h1 class="text-h5 font-weight-bold mb-5">Account &amp; Appearance</h1>

    <v-card class="pa-5 mb-4">
      <h2 class="text-subtitle-1 font-weight-semibold mb-3">Profile</h2>
      <div class="d-flex flex-column ga-2 text-body-2">
        <div><strong>Name:</strong> {{ authStore.user?.fullName }}</div>
        <div><strong>Email:</strong> {{ authStore.user?.email }}</div>
        <div>
          <strong>Roles:</strong>
          {{ authStore.user?.roles.map((r) => r.replace(/_/g, ' ')).join(', ') }}
        </div>
      </div>
    </v-card>

    <v-card class="pa-5 mb-4">
      <div class="d-flex align-center justify-space-between">
        <div>
          <h2 class="text-subtitle-1 font-weight-semibold">Appearance</h2>
          <p class="text-caption text-medium-emphasis mb-0">
            Switch between Apple-inspired Light and Dark themes
          </p>
        </div>
        <v-switch
          :model-value="uiStore.isDark"
          label="Dark Mode"
          color="primary"
          hide-details
          @update:model-value="uiStore.toggleTheme"
        />
      </div>
    </v-card>

    <v-card class="pa-5">
      <div class="d-flex align-center justify-space-between">
        <div>
          <h2 class="text-subtitle-1 font-weight-semibold">Session</h2>
          <p class="text-caption text-medium-emphasis mb-0">
            Sign out and revoke your active refresh token
          </p>
        </div>
        <v-btn color="error" variant="tonal" prepend-icon="mdi-logout" @click="handleLogout">
          Sign Out
        </v-btn>
      </div>
    </v-card>
  </div>
</template>
