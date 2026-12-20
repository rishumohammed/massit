<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { portalApi } from '@/api/portal';
import { extractApiError } from '@/api/client';
import { useAuthStore } from '@/stores/auth';
import { useUiStore } from '@/stores/ui';
import type { ChatSession, Document } from '@/types/domain';

const router = useRouter();
const authStore = useAuthStore();
const uiStore = useUiStore();

const loading = ref(true);
const documents = ref<Document[]>([]);
const sessions = ref<ChatSession[]>([]);

const suggestedQuestions = [
  {
    label: 'What are the setback requirements for residential buildings under KPBR?',
    language: 'en' as const,
  },
  {
    label: 'What NHAI highway access width rules apply to commercial plots?',
    language: 'en' as const,
  },
  {
    label: 'കെ.പി.ബി.ആർ പ്രകാരം താമസ കെട്ടിടങ്ങൾക്കുള്ള സെറ്റ്ബാക്ക് നിയമങ്ങൾ എന്തെല്ലാമാണ്?',
    language: 'ml' as const,
  },
];

async function startWithQuestion(question: string, language: 'en' | 'ml') {
  try {
    const session = await portalApi.createSession({
      title: question.slice(0, 60),
      language,
    });
    router.push({
      path: `/chat/${session.id}`,
      query: { q: question, lang: language },
    });
  } catch (err) {
    uiStore.notify(extractApiError(err).message, 'error');
  }
}

onMounted(async () => {
  loading.value = true;
  try {
    const [docs, sess] = await Promise.all([
      portalApi.listDocuments(),
      portalApi.listSessions(),
    ]);
    documents.value = docs;
    sessions.value = sess;
  } catch (err) {
    uiStore.notify(extractApiError(err).message, 'error');
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <div>
    <div class="mb-6">
      <h1 class="text-h5 font-weight-bold mb-1">
        Welcome back, {{ authStore.user?.fullName ?? 'Reader' }}
      </h1>
      <p class="text-body-2 text-medium-emphasis mb-0">
        Ask questions across your authorized regulations and documents in English or Malayalam.
      </p>
    </div>

    <v-card class="pa-5 mb-6">
      <div class="d-flex align-center justify-space-between flex-wrap ga-3 mb-4">
        <div>
          <h2 class="text-subtitle-1 font-weight-semibold">Start a Verified Conversation</h2>
          <p class="text-caption text-medium-emphasis mb-0">
            Answers are grounded strictly in your permitted source documents with page citations.
          </p>
        </div>
        <v-btn color="primary" prepend-icon="mdi-plus" to="/chat">
          New Chat
        </v-btn>
      </div>

      <div class="d-flex flex-column ga-2">
        <v-btn
          v-for="item in suggestedQuestions"
          :key="item.label"
          variant="tonal"
          color="secondary"
          class="justify-start text-left h-auto py-3 px-4"
          :class="{ 'ml-text': item.language === 'ml' }"
          prepend-icon="mdi-sparkles"
          @click="startWithQuestion(item.label, item.language)"
        >
          <span class="text-wrap">{{ item.label }}</span>
        </v-btn>
      </div>
    </v-card>

    <v-row>
      <v-col cols="12" md="6">
        <v-card class="pa-4 h-100">
          <div class="d-flex align-center justify-space-between mb-3">
            <h2 class="text-subtitle-1 font-weight-semibold">
              Authorized Documents ({{ documents.length }})
            </h2>
            <v-btn to="/library" variant="text" size="small" color="primary">
              Browse Library
            </v-btn>
          </div>
          <v-list density="compact" lines="two">
            <v-list-item
              v-for="doc in documents.slice(0, 5)"
              :key="doc.id"
              :to="`/documents/${doc.id}`"
              prepend-icon="mdi-file-document-outline"
              :title="doc.title"
              :subtitle="doc.referenceNumber || doc.issuingAuthority || doc.language.toUpperCase()"
              rounded="lg"
            />
            <div v-if="!loading && !documents.length" class="text-body-2 text-medium-emphasis py-4 text-center">
              No documents are currently assigned to your account.
            </div>
          </v-list>
        </v-card>
      </v-col>

      <v-col cols="12" md="6">
        <v-card class="pa-4 h-100">
          <div class="d-flex align-center justify-space-between mb-3">
            <h2 class="text-subtitle-1 font-weight-semibold">
              Recent Conversations ({{ sessions.length }})
            </h2>
            <v-btn to="/history" variant="text" size="small" color="primary">
              View History
            </v-btn>
          </div>
          <v-list density="compact" lines="two">
            <v-list-item
              v-for="sess in sessions.slice(0, 5)"
              :key="sess.id"
              :to="`/chat/${sess.id}`"
              prepend-icon="mdi-chat-outline"
              :title="sess.title || 'Untitled Conversation'"
              :subtitle="new Date(sess.updatedAt).toLocaleString()"
              rounded="lg"
            />
            <div v-if="!loading && !sessions.length" class="text-body-2 text-medium-emphasis py-4 text-center">
              No conversations yet. Start one above!
            </div>
          </v-list>
        </v-card>
      </v-col>
    </v-row>
  </div>
</template>
