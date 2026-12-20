<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { portalApi } from '@/api/portal';
import { extractApiError } from '@/api/client';
import type {
  Document,
  DocumentVersion,
  RegulatoryInstrument,
  RelatedInstrumentItem,
} from '@/types/domain';

const route = useRoute();
const loading = ref(true);
const accessDenied = ref(false);
const errorMessage = ref<string | null>(null);

const document = ref<Document | null>(null);
const versions = ref<DocumentVersion[]>([]);
const instruments = ref<RegulatoryInstrument[]>([]);
const related = ref<RelatedInstrumentItem[]>([]);
const asOfDate = ref('');

async function loadRelated() {
  const id = String(route.params.id);
  try {
    related.value = await portalApi.getRelatedInstruments(
      id,
      asOfDate.value || undefined,
    );
  } catch {
    // Ignore if related fails independently
  }
}

onMounted(async () => {
  const id = String(route.params.id);
  loading.value = true;
  accessDenied.value = false;
  errorMessage.value = null;

  try {
    const detail = await portalApi.getDocumentDetail(id);
    document.value = detail.document;
    versions.value = detail.versions;
    instruments.value = detail.instruments;
    await loadRelated();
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
</script>

<template>
  <div>
    <div class="mb-4">
      <v-btn to="/library" variant="text" prepend-icon="mdi-arrow-left" size="small">
        Back to Library
      </v-btn>
    </div>

    <v-skeleton-loader v-if="loading" type="article, table" />

    <v-card v-else-if="accessDenied" class="pa-8 text-center">
      <v-icon icon="mdi-shield-lock-outline" size="48" color="error" class="mb-3" />
      <h1 class="text-h6 font-weight-bold mb-1">Document Access Denied</h1>
      <p class="text-body-2 text-medium-emphasis mb-4">
        Your permission to view this document has been revoked or is not granted.
      </p>
      <v-btn to="/library" color="primary" variant="tonal">Return to Library</v-btn>
    </v-card>

    <v-alert v-else-if="errorMessage" type="error" variant="tonal">
      {{ errorMessage }}
    </v-alert>

    <template v-else-if="document">
      <v-card class="pa-5 mb-5">
        <div class="d-flex align-start justify-space-between flex-wrap ga-4">
          <div>
            <div class="d-flex ga-2 mb-2">
              <v-chip size="x-small" color="primary" variant="tonal">
                {{ document.language.toUpperCase() }}
              </v-chip>
              <v-chip v-if="document.referenceNumber" size="x-small" variant="outlined">
                {{ document.referenceNumber }}
              </v-chip>
            </div>
            <h1 class="text-h5 font-weight-bold mb-1">{{ document.title }}</h1>
            <p class="text-body-2 text-medium-emphasis mb-0">
              Issuing Authority: {{ document.issuingAuthority ?? 'Not specified' }}
            </p>
          </div>
          <v-btn
            color="primary"
            prepend-icon="mdi-file-pdf-box"
            :to="`/documents/${document.id}/viewer`"
          >
            Open PDF Viewer
          </v-btn>
        </div>
      </v-card>

      <v-row>
        <v-col cols="12" md="6">
          <v-card class="pa-4 h-100">
            <h2 class="text-subtitle-1 font-weight-semibold mb-3">Versions</h2>
            <v-table density="compact">
              <thead>
                <tr>
                  <th>Version</th>
                  <th>Publication</th>
                  <th>Effective</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="v in versions" :key="v.id">
                  <td class="font-weight-medium">v{{ v.versionNumber }}</td>
                  <td class="text-caption">{{ v.publicationDate ?? '—' }}</td>
                  <td class="text-caption">
                    {{ v.effectiveFrom ?? '—' }} → {{ v.effectiveTo ?? 'Present' }}
                  </td>
                </tr>
                <tr v-if="!versions.length">
                  <td colspan="3" class="text-center text-medium-emphasis py-4">No versions listed.</td>
                </tr>
              </tbody>
            </v-table>
          </v-card>
        </v-col>

        <v-col cols="12" md="6">
          <v-card class="pa-4 h-100">
            <div class="d-flex align-center justify-space-between mb-3 flex-wrap ga-2">
              <h2 class="text-subtitle-1 font-weight-semibold">Related Amendments &amp; Orders</h2>
              <v-text-field
                v-model="asOfDate"
                label="As-of Date"
                type="date"
                density="compact"
                hide-details
                style="max-width: 170px"
                @change="loadRelated"
              />
            </div>
            <v-list density="compact" lines="two">
              <v-list-item
                v-for="(item, idx) in related"
                :key="idx"
                :to="`/documents/${item.instrument.documentId}`"
                :title="item.instrument.title"
                :subtitle="`${item.relationshipType ?? item.instrument.instrumentType} · Effective ${item.instrument.effectiveFrom ?? '—'}`"
                rounded="lg"
              />
              <div v-if="!related.length && !instruments.length" class="text-body-2 text-medium-emphasis py-4 text-center">
                No linked regulatory instruments.
              </div>
            </v-list>
          </v-card>
        </v-col>
      </v-row>
    </template>
  </div>
</template>
