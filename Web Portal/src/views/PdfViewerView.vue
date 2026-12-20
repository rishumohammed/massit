<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { portalApi } from '@/api/portal';
import { extractApiError } from '@/api/client';

const route = useRoute();
const loading = ref(true);
const accessDenied = ref(false);
const errorMessage = ref<string | null>(null);
const blobUrl = ref<string | null>(null);
const mimeType = ref('application/pdf');
const textPreview = ref<string | null>(null);

const docId = computed(() => String(route.params.id));
const page = computed(() => {
  const p = Number(route.query.page);
  return Number.isFinite(p) && p > 0 ? p : 1;
});

const pdfSrc = computed(() => {
  if (!blobUrl.value) return '';
  return `${blobUrl.value}#page=${page.value}`;
});

onMounted(async () => {
  loading.value = true;
  accessDenied.value = false;
  errorMessage.value = null;
  try {
    const { blob, mimeType: mt } = await portalApi.fetchDocumentFileBlob(docId.value);
    mimeType.value = mt;
    if (mt.startsWith('text/')) {
      textPreview.value = await blob.text();
    } else {
      blobUrl.value = URL.createObjectURL(blob);
    }
  } catch (err) {
    const parsed = extractApiError(err);
    if (parsed.status === 403) {
      accessDenied.value = true;
    } else {
      errorMessage.value = parsed.message;
    }
  } finally {
    loading.value = false;
  }
});

onBeforeUnmount(() => {
  if (blobUrl.value) {
    URL.revokeObjectURL(blobUrl.value);
  }
});
</script>

<template>
  <div>
    <div class="d-flex align-center justify-space-between mb-4 flex-wrap ga-2">
      <v-btn :to="`/documents/${docId}`" variant="text" prepend-icon="mdi-arrow-left" size="small">
        Back to Document Details
      </v-btn>
      <v-chip size="small" color="primary" variant="tonal">
        Page {{ page }}
      </v-chip>
    </div>

    <v-card v-if="loading" class="pa-8 text-center">
      <v-progress-circular indeterminate color="primary" class="mb-3" />
      <div class="text-body-2 text-medium-emphasis">Loading document file...</div>
    </v-card>

    <v-card v-else-if="accessDenied" class="pa-8 text-center">
      <v-icon icon="mdi-shield-lock-outline" size="48" color="error" class="mb-3" />
      <h1 class="text-h6 font-weight-bold mb-1">Access Revoked or Denied</h1>
      <p class="text-body-2 text-medium-emphasis mb-4">
        You are no longer authorized to view this document file.
      </p>
      <v-btn to="/library" color="primary" variant="tonal">Back to Library</v-btn>
    </v-card>

    <v-alert v-else-if="errorMessage" type="error" variant="tonal">
      {{ errorMessage }}
    </v-alert>

    <v-card v-else-if="textPreview !== null" class="pa-5">
      <pre class="text-body-2" style="white-space: pre-wrap; font-family: inherit">{{ textPreview }}</pre>
    </v-card>

    <v-card v-else-if="pdfSrc" class="overflow-hidden" style="height: 78vh">
      <iframe
        :src="pdfSrc"
        title="Document PDF Viewer"
        style="width: 100%; height: 100%; border: 0"
      />
    </v-card>
  </div>
</template>
