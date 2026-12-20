<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { marked } from 'marked';
import { portalApi } from '@/api/portal';
import { streamChatMessage } from '@/api/sse';
import { extractApiError } from '@/api/client';
import { useUiStore } from '@/stores/ui';
import type {
  ChatMessage,
  CitationItem,
  FeedbackRating,
  LanguageCode,
} from '@/types/domain';

const route = useRoute();
const router = useRouter();
const uiStore = useUiStore();

const sessionId = ref<string | null>(
  typeof route.params.id === 'string' ? route.params.id : null,
);
const language = ref<LanguageCode>(
  (route.query.lang as LanguageCode) || 'en',
);
const asOfDate = ref('');
const input = ref('');
const streaming = ref(false);
const loadingHistory = ref(false);
const messages = ref<ChatMessage[]>([]);
const messagesEnd = ref<HTMLElement | null>(null);
let abortController: AbortController | null = null;

function renderMarkdown(content: string): string {
  return marked.parse(content, { async: false }) as string;
}

function scrollToBottom() {
  nextTick(() => {
    messagesEnd.value?.scrollIntoView({ behavior: 'smooth' });
  });
}

async function loadSession(id: string) {
  loadingHistory.value = true;
  try {
    const data = await portalApi.getSession(id);
    language.value = data.session.language;
    const sourcesByMsg = new Map<string, CitationItem[]>();
    for (const s of data.sources ?? []) {
      const list = sourcesByMsg.get(s.messageId) ?? [];
      list.push({
        documentId: s.documentId,
        documentVersionId: s.documentVersionId,
        sectionRef: s.sectionRef,
        pageNumber: s.pageNumber,
        snippet: s.snippet,
        relevanceScore: s.relevanceScore,
      });
      sourcesByMsg.set(s.messageId, list);
    }

    messages.value = data.messages.map((m) => ({
      ...m,
      citations: m.citations ?? sourcesByMsg.get(m.id) ?? [],
    }));
    scrollToBottom();
  } catch (err) {
    uiStore.notify(extractApiError(err).message, 'error');
  } finally {
    loadingHistory.value = false;
  }
}

async function sendMessage(overrideText?: string) {
  const text = (overrideText ?? input.value).trim();
  if (!text || streaming.value) return;

  if (!overrideText) {
    input.value = '';
  }

  try {
    if (!sessionId.value) {
      const sess = await portalApi.createSession({
        title: text.slice(0, 60),
        language: language.value,
      });
      sessionId.value = sess.id;
      router.replace(`/chat/${sess.id}`);
    }

    const userMsg: ChatMessage = {
      id: `temp-u-${Date.now()}`,
      sessionId: sessionId.value,
      role: 'user',
      content: text,
      language: language.value,
      insufficientEvidence: false,
      modelUsed: null,
      tokensUsed: null,
      createdAt: new Date().toISOString(),
    };

    const assistantMsg: ChatMessage = {
      id: `temp-a-${Date.now()}`,
      sessionId: sessionId.value,
      role: 'assistant',
      content: '',
      language: language.value,
      insufficientEvidence: false,
      modelUsed: null,
      tokensUsed: null,
      createdAt: new Date().toISOString(),
      citations: [],
    };

    messages.value.push(userMsg, assistantMsg);
    scrollToBottom();

    streaming.value = true;
    abortController = new AbortController();

    await streamChatMessage(
      sessionId.value,
      {
        content: text,
        language: language.value,
        asOfDate: asOfDate.value || undefined,
      },
      {
        onMeta(meta) {
          userMsg.id = meta.userMessageId;
          assistantMsg.id = meta.assistantMessageId;
          assistantMsg.insufficientEvidence = meta.insufficientEvidence;
          assistantMsg.modelUsed = meta.modelUsed;
        },
        onToken(delta) {
          assistantMsg.content += delta;
          scrollToBottom();
        },
        onCitations(payload) {
          assistantMsg.citations = payload.citations;
        },
        onDone(payload) {
          assistantMsg.id = payload.assistantMessage.id;
          assistantMsg.content = payload.assistantMessage.content;
          assistantMsg.insufficientEvidence = payload.assistantMessage.insufficientEvidence;
        },
        onError(msg) {
          if (!assistantMsg.content) {
            assistantMsg.content = `Unable to generate response: ${msg}`;
          }
          uiStore.notify(msg, 'error');
        },
      },
      abortController.signal,
    );
  } catch (err) {
    if ((err as Error).name !== 'AbortError') {
      uiStore.notify(extractApiError(err).message, 'error');
    }
  } finally {
    streaming.value = false;
    abortController = null;
    scrollToBottom();
  }
}

function stopStreaming() {
  abortController?.abort();
  streaming.value = false;
}

async function copyAnswer(text: string) {
  await navigator.clipboard.writeText(text);
  uiStore.notify('Answer copied to clipboard', 'success');
}

async function shareAnswer(text: string) {
  if (navigator.share) {
    await navigator.share({ title: 'Massit Regulatory Answer', text });
  } else {
    await copyAnswer(text);
  }
}

async function submitFeedback(msg: ChatMessage, rating: FeedbackRating) {
  if (!sessionId.value) return;
  try {
    await portalApi.submitFeedback(sessionId.value, {
      messageId: msg.id,
      rating,
    });
    msg.feedback = rating;
    uiStore.notify('Feedback recorded', 'success');
  } catch (err) {
    uiStore.notify(extractApiError(err).message, 'error');
  }
}

function openCitation(cit: CitationItem) {
  router.push({
    path: `/documents/${cit.documentId}/viewer`,
    query: cit.pageNumber ? { page: String(cit.pageNumber) } : undefined,
  });
}

watch(
  () => route.params.id,
  (newId) => {
    const id = typeof newId === 'string' ? newId : null;
    sessionId.value = id;
    if (id && !streaming.value) {
      loadSession(id);
    } else if (!id) {
      messages.value = [];
    }
  },
);

onMounted(async () => {
  if (sessionId.value) {
    await loadSession(sessionId.value);
  }
  const initialQ = typeof route.query.q === 'string' ? route.query.q : '';
  if (initialQ) {
    await sendMessage(initialQ);
  }
});
</script>

<template>
  <div class="d-flex flex-column" style="height: calc(100vh - 110px)">
    <!-- Top Controls -->
    <v-card class="pa-3 mb-4 d-flex align-center justify-space-between flex-wrap ga-3">
      <div class="d-flex align-center ga-3 flex-wrap">
        <v-btn-toggle v-model="language" mandatory density="compact" color="primary" variant="outlined">
          <v-btn value="en" size="small">English</v-btn>
          <v-btn value="ml" size="small">മലയാളം</v-btn>
          <v-btn value="mixed" size="small">Mixed</v-btn>
        </v-btn-toggle>

        <v-text-field
          v-model="asOfDate"
          label="Rules As-Of Date (optional)"
          type="date"
          density="compact"
          hide-details
          clearable
          style="max-width: 210px"
        />
      </div>

      <v-btn
        variant="tonal"
        size="small"
        prepend-icon="mdi-plus"
        to="/chat"
        :disabled="streaming"
      >
        New Chat
      </v-btn>
    </v-card>

    <!-- Message Feed -->
    <div class="flex-grow-1 overflow-y-auto pr-1 mb-4">
      <v-skeleton-loader v-if="loadingHistory" type="paragraph, paragraph" />

      <div v-else-if="!messages.length" class="text-center py-12">
        <v-icon icon="mdi-message-text-outline" size="48" color="primary" class="mb-3" />
        <h2 class="text-h6 font-weight-semibold mb-1">Ask about your regulations</h2>
        <p class="text-body-2 text-medium-emphasis">
          Ask in English or Malayalam. Every answer includes verifiable source citations.
        </p>
      </div>

      <div v-else class="d-flex flex-column ga-4">
        <div
          v-for="msg in messages"
          :key="msg.id"
          class="d-flex"
          :class="msg.role === 'user' ? 'justify-end' : 'justify-start'"
        >
          <v-card
            :color="msg.role === 'user' ? 'primary' : 'surface'"
            :class="[
              'pa-4',
              msg.language === 'ml' ? 'ml-text' : '',
            ]"
            style="max-width: 820px; width: fit-content"
          >
            <div v-if="msg.role === 'user'" class="text-body-1">
              {{ msg.content }}
            </div>

            <template v-else>
              <v-alert
                v-if="msg.insufficientEvidence"
                type="warning"
                variant="tonal"
                density="compact"
                class="mb-3"
                icon="mdi-alert-circle-outline"
              >
                Insufficient verified evidence in your authorized documents to answer completely.
              </v-alert>

              <!-- eslint-disable-next-line vue/no-v-html -->
              <div class="markdown-body" v-html="renderMarkdown(msg.content || '...')" />

              <!-- Citations -->
              <div v-if="msg.citations?.length" class="mt-3 pt-3 border-t">
                <div class="text-caption font-weight-semibold text-medium-emphasis mb-2">
                  Sources &amp; Citations
                </div>
                <div class="d-flex flex-wrap ga-2">
                  <v-chip
                    v-for="(cit, idx) in msg.citations"
                    :key="idx"
                    size="small"
                    color="primary"
                    variant="tonal"
                    prepend-icon="mdi-file-document-outline"
                    @click="openCitation(cit)"
                  >
                    {{ cit.documentTitle || `Doc ${cit.documentId.slice(0, 8)}` }}
                    <template v-if="cit.sectionRef"> · {{ cit.sectionRef }}</template>
                    <template v-if="cit.pageNumber"> · p.{{ cit.pageNumber }}</template>
                  </v-chip>
                </div>
              </div>

              <!-- Actions -->
              <div class="d-flex align-center justify-end ga-1 mt-2">
                <v-btn
                  icon="mdi-content-copy"
                  size="x-small"
                  variant="text"
                  title="Copy answer"
                  @click="copyAnswer(msg.content)"
                />
                <v-btn
                  icon="mdi-share-variant-outline"
                  size="x-small"
                  variant="text"
                  title="Share answer"
                  @click="shareAnswer(msg.content)"
                />
                <v-btn
                  icon="mdi-thumb-up-outline"
                  size="x-small"
                  variant="text"
                  :color="msg.feedback === 'helpful' ? 'success' : undefined"
                  title="Helpful"
                  @click="submitFeedback(msg, 'helpful')"
                />
                <v-btn
                  icon="mdi-thumb-down-outline"
                  size="x-small"
                  variant="text"
                  :color="msg.feedback === 'unhelpful' ? 'error' : undefined"
                  title="Unhelpful"
                  @click="submitFeedback(msg, 'unhelpful')"
                />
              </div>
            </template>
          </v-card>
        </div>
        <div ref="messagesEnd" />
      </div>
    </div>

    <!-- Composer -->
    <v-card class="pa-3">
      <div class="d-flex align-end ga-2">
        <v-textarea
          v-model="input"
          :placeholder="language === 'ml' ? 'നിങ്ങളുടെ ചോദ്യം ടൈപ്പ് ചെയ്യുക...' : 'Ask a question about KPBR, NHAI, or your documents...'"
          rows="1"
          max-rows="4"
          auto-grow
          hide-details
          :class="{ 'ml-text': language === 'ml' }"
          @keydown.enter.exact.prevent="sendMessage()"
        />
        <v-btn
          v-if="streaming"
          color="error"
          variant="tonal"
          icon="mdi-stop"
          title="Stop streaming"
          @click="stopStreaming"
        />
        <v-btn
          v-else
          color="primary"
          icon="mdi-send"
          :disabled="!input.trim()"
          title="Send message"
          @click="sendMessage()"
        />
      </div>
    </v-card>
  </div>
</template>
