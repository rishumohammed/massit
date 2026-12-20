<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { portalApi } from '@/api/portal';
import { extractApiError } from '@/api/client';
import { useUiStore } from '@/stores/ui';
import type { ChatSession } from '@/types/domain';

const uiStore = useUiStore();
const loading = ref(true);
const sessions = ref<ChatSession[]>([]);
const search = ref('');

const filteredSessions = computed(() => {
  const q = search.value.trim().toLowerCase();
  if (!q) return sessions.value;
  return sessions.value.filter((s) =>
    (s.title ?? 'Untitled Conversation').toLowerCase().includes(q),
  );
});

onMounted(async () => {
  loading.value = true;
  try {
    sessions.value = await portalApi.listSessions();
  } catch (err) {
    uiStore.notify(extractApiError(err).message, 'error');
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <div>
    <div class="d-flex align-center justify-space-between mb-5 flex-wrap ga-3">
      <div>
        <h1 class="text-h5 font-weight-bold mb-1">Conversation History</h1>
        <p class="text-body-2 text-medium-emphasis mb-0">
          Revisit your previous regulatory and document Q&amp;A sessions
        </p>
      </div>
      <v-btn color="primary" prepend-icon="mdi-plus" to="/chat">New Chat</v-btn>
    </div>

    <v-card class="pa-4">
      <v-text-field
        v-model="search"
        label="Search conversations"
        prepend-inner-icon="mdi-magnify"
        hide-details
        clearable
        class="mb-4"
        style="max-width: 360px"
      />

      <v-skeleton-loader v-if="loading" type="list-item-two-line@4" />

      <v-list v-else-if="filteredSessions.length" lines="two">
        <v-list-item
          v-for="s in filteredSessions"
          :key="s.id"
          :to="`/chat/${s.id}`"
          prepend-icon="mdi-chat-outline"
          :title="s.title || 'Untitled Conversation'"
          :subtitle="`${s.language.toUpperCase()} · Updated ${new Date(s.updatedAt).toLocaleString()}`"
          rounded="lg"
        >
          <template #append>
            <v-icon icon="mdi-chevron-right" size="18" color="secondary" />
          </template>
        </v-list-item>
      </v-list>

      <div v-else class="text-center text-medium-emphasis py-8">
        No conversations found.
      </div>
    </v-card>
  </div>
</template>
