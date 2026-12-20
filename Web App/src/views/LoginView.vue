<script setup lang="ts">
import { ref } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import { useUiStore } from '@/stores/ui';

const router = useRouter();
const route = useRoute();
const authStore = useAuthStore();
const uiStore = useUiStore();

const email = ref('');
const password = ref('');
const showPassword = ref(false);
const formValid = ref(false);

const emailRules = [
  (v: string) => Boolean(v) || 'Email is required',
  (v: string) => /.+@.+\..+/.test(v) || 'Enter a valid email address',
];

const passwordRules = [(v: string) => Boolean(v) || 'Password is required'];

async function handleSubmit() {
  if (!formValid.value) return;
  const ok = await authStore.login(email.value.trim(), password.value);
  if (ok) {
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/dashboard';
    router.push(redirect);
  }
}
</script>

<template>
  <v-main class="bg-background d-flex align-center justify-center min-h-screen pa-4">
    <v-card max-width="420" width="100%" class="pa-6 pa-sm-8">
      <div class="d-flex justify-space-between align-start mb-6">
        <div class="d-flex align-center ga-3">
          <v-avatar color="primary" size="42" rounded="lg">
            <v-icon icon="mdi-file-search-outline" color="on-primary" size="22" />
          </v-avatar>
          <div>
            <h1 class="text-h6 font-weight-bold">Massit Admin</h1>
            <p class="text-caption text-medium-emphasis mb-0">
              Regulatory &amp; Document Intelligence
            </p>
          </div>
        </div>
        <v-btn
          :icon="uiStore.isDark ? 'mdi-weather-sunny' : 'mdi-weather-night'"
          variant="text"
          size="small"
          :aria-label="uiStore.isDark ? 'Switch to light mode' : 'Switch to dark mode'"
          @click="uiStore.toggleTheme"
        />
      </div>

      <v-alert
        v-if="authStore.error"
        type="error"
        variant="tonal"
        class="mb-4"
        density="compact"
      >
        {{ authStore.error }}
      </v-alert>

      <v-form v-model="formValid" @submit.prevent="handleSubmit">
        <v-text-field
          v-model="email"
          label="Administrator Email"
          type="email"
          autocomplete="email"
          :rules="emailRules"
          prepend-inner-icon="mdi-email-outline"
          class="mb-3"
        />

        <v-text-field
          v-model="password"
          label="Password"
          :type="showPassword ? 'text' : 'password'"
          autocomplete="current-password"
          :rules="passwordRules"
          prepend-inner-icon="mdi-lock-outline"
          :append-inner-icon="showPassword ? 'mdi-eye-off-outline' : 'mdi-eye-outline'"
          class="mb-5"
          @click:append-inner="showPassword = !showPassword"
        />

        <v-btn
          type="submit"
          color="primary"
          block
          size="large"
          :loading="authStore.loading"
          :disabled="!formValid"
        >
          Sign In
        </v-btn>
      </v-form>
    </v-card>
  </v-main>
</template>
