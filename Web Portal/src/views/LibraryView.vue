<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { portalApi } from '@/api/portal';
import { extractApiError } from '@/api/client';
import { useUiStore } from '@/stores/ui';
import type { Document, DocumentCategory } from '@/types/domain';

const uiStore = useUiStore();
const loading = ref(true);
const documents = ref<Document[]>([]);
const categories = ref<DocumentCategory[]>([]);

const search = ref('');
const selectedCategory = ref<string>('all');
const selectedLanguage = ref<string>('all');

const filteredDocuments = computed(() =>
  documents.value.filter((doc) => {
    if (selectedCategory.value !== 'all' && doc.categoryId !== selectedCategory.value) {
      return false;
    }
    if (selectedLanguage.value !== 'all' && doc.language !== selectedLanguage.value) {
      return false;
    }
    const q = search.value.trim().toLowerCase();
    if (!q) return true;
    return (
      doc.title.toLowerCase().includes(q) ||
      (doc.referenceNumber ?? '').toLowerCase().includes(q) ||
      (doc.issuingAuthority ?? '').toLowerCase().includes(q)
    );
  }),
);

function categoryName(id: string | null): string {
  if (!id) return 'General';
  return categories.value.find((c) => c.id === id)?.name ?? 'General';
}

onMounted(async () => {
  loading.value = true;
  try {
    const [docs, cats] = await Promise.all([
      portalApi.listDocuments(),
      portalApi.listCategories(),
    ]);
    documents.value = docs;
    categories.value = cats;
  } catch (err) {
    uiStore.notify(extractApiError(err).message, 'error');
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <div>
    <div class="mb-5">
      <h1 class="text-h5 font-weight-bold mb-1">Document Library</h1>
      <p class="text-body-2 text-medium-emphasis mb-0">
        Browse regulations, amendments, special orders, and circulars authorized for your account
      </p>
    </div>

    <v-card class="pa-4 mb-5">
      <div class="d-flex flex-wrap ga-3">
        <v-text-field
          v-model="search"
          label="Search title, reference #, authority"
          prepend-inner-icon="mdi-magnify"
          hide-details
          clearable
          style="min-width: 240px; flex: 1"
        />
        <v-select
          v-model="selectedCategory"
          label="Category"
          :items="[
            { title: 'All Categories', value: 'all' },
            ...categories.map((c) => ({ title: c.name, value: c.id })),
          ]"
          hide-details
          style="max-width: 240px"
        />
        <v-select
          v-model="selectedLanguage"
          label="Language"
          :items="[
            { title: 'All Languages', value: 'all' },
            { title: 'English', value: 'en' },
            { title: 'Malayalam', value: 'ml' },
            { title: 'Mixed', value: 'mixed' },
          ]"
          hide-details
          style="max-width: 180px"
        />
      </div>
    </v-card>

    <v-row v-if="loading">
      <v-col v-for="n in 6" :key="n" cols="12" sm="6" lg="4">
        <v-skeleton-loader type="article" />
      </v-col>
    </v-row>

    <v-row v-else-if="filteredDocuments.length">
      <v-col
        v-for="doc in filteredDocuments"
        :key="doc.id"
        cols="12"
        sm="6"
        lg="4"
      >
        <v-card :to="`/documents/${doc.id}`" class="pa-4 h-100 d-flex flex-column justify-space-between">
          <div>
            <div class="d-flex align-center justify-space-between mb-2">
              <v-chip size="x-small" color="primary" variant="tonal">
                {{ categoryName(doc.categoryId) }}
              </v-chip>
              <v-chip size="x-small" variant="outlined">
                {{ doc.language.toUpperCase() }}
              </v-chip>
            </div>
            <h2 class="text-subtitle-1 font-weight-semibold mb-1">
              {{ doc.title }}
            </h2>
            <p class="text-caption text-medium-emphasis mb-2">
              {{ doc.referenceNumber || 'No reference number' }}
              <template v-if="doc.issuingAuthority">
                · {{ doc.issuingAuthority }}
              </template>
            </p>
          </div>

          <div class="d-flex align-center justify-space-between pt-2">
            <span class="text-caption text-medium-emphasis">
              {{ doc.publishedAt ? `Published ${new Date(doc.publishedAt).toLocaleDateString()}` : 'Available' }}
            </span>
            <v-icon icon="mdi-chevron-right" size="18" color="secondary" />
          </div>
        </v-card>
      </v-col>
    </v-row>

    <v-card v-else class="pa-8 text-center">
      <v-icon icon="mdi-file-search-outline" size="42" color="secondary" class="mb-2" />
      <div class="text-subtitle-1 font-weight-medium">No matching documents</div>
      <div class="text-body-2 text-medium-emphasis">
        Try adjusting your search or filters, or contact your administrator for access.
      </div>
    </v-card>
  </div>
</template>
