<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { adminApi } from '@/api/admin';
import { extractApiError } from '@/api/client';
import { useUiStore } from '@/stores/ui';
import type {
  DefaultAccessPolicy,
  Document,
  DocumentCategory,
  DocumentProcessingJob,
  DocumentVersion,
  InstrumentType,
  LanguageCode,
} from '@/types/domain';
import StatusChip from '@/components/StatusChip.vue';
import ConfirmDialog from '@/components/ConfirmDialog.vue';

const uiStore = useUiStore();
const activeTab = ref<'library' | 'categories' | 'jobs'>('library');
const loading = ref(false);
const saving = ref(false);

const documents = ref<Document[]>([]);
const categories = ref<DocumentCategory[]>([]);
const jobs = ref<DocumentProcessingJob[]>([]);

const search = ref('');
const statusFilter = ref('all');
const categoryFilter = ref('all');

// Upload Dialog (supports multi-file PDF/DOCX/TXT)
const uploadDialog = ref(false);
const uploadFiles = ref<File[]>([]);
const uploadForm = ref({
  title: '',
  categoryId: null as string | null,
  referenceNumber: '',
  issuingAuthority: '',
  language: 'en' as LanguageCode,
  defaultAccessPolicy: 'deny' as DefaultAccessPolicy,
  isPlatformWide: false,
  versionNumber: '1.0',
  publicationDate: '',
  effectiveFrom: '',
  effectiveTo: '',
  instrumentType: '' as InstrumentType | '',
  autoPublish: false,
});

// Detail & Version Drawer
const detailDialog = ref(false);
const selectedDoc = ref<Document | null>(null);
const selectedVersions = ref<DocumentVersion[]>([]);
const selectedJobs = ref<DocumentProcessingJob[]>([]);
const editMeta = ref({
  title: '',
  categoryId: null as string | null,
  referenceNumber: '',
  issuingAuthority: '',
  language: 'en' as LanguageCode,
  defaultAccessPolicy: 'deny' as DefaultAccessPolicy,
  isPlatformWide: false,
});

// New Version Upload
const versionDialog = ref(false);
const versionFile = ref<File | null>(null);
const versionForm = ref({
  versionNumber: '2.0',
  publicationDate: '',
  effectiveFrom: '',
  effectiveTo: '',
  notes: '',
  autoPublish: false,
});

// Category Dialog
const categoryDialog = ref(false);
const categoryForm = ref({ name: '', slug: '', description: '' });

// Archive confirmation
const archiveConfirm = ref<{ open: boolean; doc: Document | null }>({
  open: false,
  doc: null,
});

const docHeaders = [
  { title: 'Title', key: 'title' },
  { title: 'Category', key: 'categoryId' },
  { title: 'Language', key: 'language' },
  { title: 'Policy', key: 'defaultAccessPolicy' },
  { title: 'Status', key: 'status' },
  { title: 'Actions', key: 'actions', sortable: false, align: 'end' as const },
];

const filteredDocuments = computed(() =>
  documents.value.filter((doc) => {
    if (statusFilter.value !== 'all' && doc.status !== statusFilter.value) return false;
    if (categoryFilter.value !== 'all' && doc.categoryId !== categoryFilter.value) return false;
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
  if (!id) return 'Uncategorized';
  return categories.value.find((c) => c.id === id)?.name ?? 'Unknown';
}

async function loadAll() {
  loading.value = true;
  try {
    const [docs, cats, jobList] = await Promise.all([
      adminApi.listDocuments(),
      adminApi.listCategories(),
      adminApi.listProcessingJobs(),
    ]);
    documents.value = docs;
    categories.value = cats;
    jobs.value = jobList;
  } catch (err) {
    uiStore.notify(extractApiError(err), 'error');
  } finally {
    loading.value = false;
  }
}

async function submitUpload() {
  if (!uploadFiles.value.length) return;
  saving.value = true;
  try {
    for (const file of uploadFiles.value) {
      const fd = new FormData();
      fd.append('file', file);
      fd.append(
        'title',
        uploadFiles.value.length === 1 && uploadForm.value.title.trim()
          ? uploadForm.value.title.trim()
          : file.name.replace(/\.[^.]+$/, ''),
      );
      if (uploadForm.value.categoryId) fd.append('categoryId', uploadForm.value.categoryId);
      if (uploadForm.value.referenceNumber) fd.append('referenceNumber', uploadForm.value.referenceNumber);
      if (uploadForm.value.issuingAuthority) fd.append('issuingAuthority', uploadForm.value.issuingAuthority);
      fd.append('language', uploadForm.value.language);
      fd.append('defaultAccessPolicy', uploadForm.value.defaultAccessPolicy);
      fd.append('isPlatformWide', String(uploadForm.value.isPlatformWide));
      fd.append('versionNumber', uploadForm.value.versionNumber || '1.0');
      if (uploadForm.value.publicationDate) fd.append('publicationDate', uploadForm.value.publicationDate);
      if (uploadForm.value.effectiveFrom) fd.append('effectiveFrom', uploadForm.value.effectiveFrom);
      if (uploadForm.value.effectiveTo) fd.append('effectiveTo', uploadForm.value.effectiveTo);
      if (uploadForm.value.instrumentType) fd.append('instrumentType', uploadForm.value.instrumentType);
      fd.append('autoPublish', String(uploadForm.value.autoPublish));

      await adminApi.uploadDocument(fd);
    }
    uiStore.notify(`Uploaded ${uploadFiles.value.length} document(s)`, 'success');
    uploadDialog.value = false;
    uploadFiles.value = [];
    await loadAll();
  } catch (err) {
    uiStore.notify(extractApiError(err), 'error');
  } finally {
    saving.value = false;
  }
}

async function openDetail(doc: Document) {
  selectedDoc.value = doc;
  editMeta.value = {
    title: doc.title,
    categoryId: doc.categoryId,
    referenceNumber: doc.referenceNumber ?? '',
    issuingAuthority: doc.issuingAuthority ?? '',
    language: doc.language,
    defaultAccessPolicy: doc.defaultAccessPolicy,
    isPlatformWide: doc.isPlatformWide,
  };
  detailDialog.value = true;
  try {
    const detail = await adminApi.getDocumentDetail(doc.id);
    selectedVersions.value = detail.versions;
    selectedJobs.value = detail.jobs;
  } catch (err) {
    uiStore.notify(extractApiError(err), 'error');
  }
}

async function saveMetadata() {
  if (!selectedDoc.value) return;
  saving.value = true;
  try {
    await adminApi.updateDocument(selectedDoc.value.id, {
      title: editMeta.value.title,
      categoryId: editMeta.value.categoryId,
      referenceNumber: editMeta.value.referenceNumber || null,
      issuingAuthority: editMeta.value.issuingAuthority || null,
      language: editMeta.value.language,
      defaultAccessPolicy: editMeta.value.defaultAccessPolicy,
      isPlatformWide: editMeta.value.isPlatformWide,
    });
    uiStore.notify('Document metadata updated', 'success');
    await loadAll();
  } catch (err) {
    uiStore.notify(extractApiError(err), 'error');
  } finally {
    saving.value = false;
  }
}

async function togglePublish(doc: Document) {
  try {
    if (doc.status === 'published') {
      await adminApi.unpublishDocument(doc.id);
      uiStore.notify('Document unpublished', 'info');
    } else {
      await adminApi.publishDocument(doc.id);
      uiStore.notify('Document published', 'success');
    }
    await loadAll();
  } catch (err) {
    uiStore.notify(extractApiError(err), 'error');
  }
}

async function confirmArchive() {
  if (!archiveConfirm.value.doc) return;
  saving.value = true;
  try {
    await adminApi.archiveDocument(archiveConfirm.value.doc.id);
    uiStore.notify('Document archived', 'info');
    archiveConfirm.value.open = false;
    await loadAll();
  } catch (err) {
    uiStore.notify(extractApiError(err), 'error');
  } finally {
    saving.value = false;
  }
}

async function reprocess(docId: string) {
  try {
    await adminApi.reprocessDocument(docId);
    uiStore.notify('Reprocessing queued', 'success');
    await loadAll();
  } catch (err) {
    uiStore.notify(extractApiError(err), 'error');
  }
}

async function retryJob(jobId: string) {
  try {
    await adminApi.retryProcessingJob(jobId);
    uiStore.notify('Job retry queued', 'success');
    await loadAll();
  } catch (err) {
    uiStore.notify(extractApiError(err), 'error');
  }
}

async function submitNewVersion() {
  if (!selectedDoc.value || !versionFile.value) return;
  saving.value = true;
  try {
    const fd = new FormData();
    fd.append('documentId', selectedDoc.value.id);
    fd.append('file', versionFile.value);
    fd.append('versionNumber', versionForm.value.versionNumber);
    if (versionForm.value.publicationDate) fd.append('publicationDate', versionForm.value.publicationDate);
    if (versionForm.value.effectiveFrom) fd.append('effectiveFrom', versionForm.value.effectiveFrom);
    if (versionForm.value.effectiveTo) fd.append('effectiveTo', versionForm.value.effectiveTo);
    if (versionForm.value.notes) fd.append('notes', versionForm.value.notes);
    fd.append('autoPublish', String(versionForm.value.autoPublish));

    await adminApi.addDocumentVersion(fd);
    uiStore.notify('New version uploaded', 'success');
    versionDialog.value = false;
    versionFile.value = null;
    await openDetail(selectedDoc.value);
    await loadAll();
  } catch (err) {
    uiStore.notify(extractApiError(err), 'error');
  } finally {
    saving.value = false;
  }
}

async function approveVersion(versionId: string) {
  if (!selectedDoc.value) return;
  try {
    await adminApi.approveVersion(versionId);
    uiStore.notify('Version approved', 'success');
    await openDetail(selectedDoc.value);
    await loadAll();
  } catch (err) {
    uiStore.notify(extractApiError(err), 'error');
  }
}

async function createCategory() {
  if (!categoryForm.value.name || !categoryForm.value.slug) return;
  saving.value = true;
  try {
    await adminApi.createCategory({
      name: categoryForm.value.name,
      slug: categoryForm.value.slug,
      description: categoryForm.value.description || null,
    });
    uiStore.notify('Category created', 'success');
    categoryDialog.value = false;
    categoryForm.value = { name: '', slug: '', description: '' };
    await loadAll();
  } catch (err) {
    uiStore.notify(extractApiError(err), 'error');
  } finally {
    saving.value = false;
  }
}

onMounted(loadAll);
</script>

<template>
  <div>
    <div class="d-flex align-center justify-space-between mb-5 flex-wrap ga-3">
      <div>
        <h1 class="text-h5 font-weight-bold">Documents &amp; Categories</h1>
        <p class="text-body-2 text-medium-emphasis mb-0">
          Upload PDFs, manage metadata, inspect ingestion logs, and maintain versions
        </p>
      </div>
      <div class="d-flex ga-2">
        <v-btn
          variant="tonal"
          prepend-icon="mdi-folder-plus-outline"
          @click="categoryDialog = true"
        >
          New Category
        </v-btn>
        <v-btn
          color="primary"
          prepend-icon="mdi-cloud-upload-outline"
          @click="uploadDialog = true"
        >
          Upload Documents
        </v-btn>
      </div>
    </div>

    <v-tabs v-model="activeTab" color="primary" class="mb-4">
      <v-tab value="library">Document Library ({{ documents.length }})</v-tab>
      <v-tab value="categories">Categories ({{ categories.length }})</v-tab>
      <v-tab value="jobs">Processing Jobs ({{ jobs.length }})</v-tab>
    </v-tabs>

    <!-- Document Library Tab -->
    <v-card v-if="activeTab === 'library'" class="pa-4">
      <div class="d-flex flex-wrap ga-3 mb-4">
        <v-text-field
          v-model="search"
          label="Search title, reference, authority"
          prepend-inner-icon="mdi-magnify"
          hide-details
          clearable
          style="max-width: 340px"
        />
        <v-select
          v-model="categoryFilter"
          label="Category"
          :items="[
            { title: 'All Categories', value: 'all' },
            ...categories.map((c) => ({ title: c.name, value: c.id })),
          ]"
          hide-details
          style="max-width: 220px"
        />
        <v-select
          v-model="statusFilter"
          label="Status"
          :items="[
            { title: 'All Statuses', value: 'all' },
            { title: 'Published', value: 'published' },
            { title: 'Draft', value: 'draft' },
            { title: 'Processing', value: 'processing' },
            { title: 'Awaiting Review', value: 'pending_review' },
            { title: 'Failed', value: 'failed' },
            { title: 'Archived', value: 'archived' },
          ]"
          hide-details
          style="max-width: 200px"
        />
      </div>

      <v-data-table
        :headers="docHeaders"
        :items="filteredDocuments"
        :loading="loading"
        item-value="id"
      >
        <template #item.title="{ item }">
          <div>
            <div class="font-weight-medium">{{ item.title }}</div>
            <div class="text-caption text-medium-emphasis">
              {{ item.referenceNumber || 'No ref #' }}
              <template v-if="item.issuingAuthority">
                · {{ item.issuingAuthority }}
              </template>
            </div>
          </div>
        </template>

        <template #item.categoryId="{ item }">
          {{ categoryName(item.categoryId) }}
        </template>

        <template #item.language="{ item }">
          <v-chip size="x-small" variant="outlined">
            {{ item.language.toUpperCase() }}
          </v-chip>
        </template>

        <template #item.defaultAccessPolicy="{ item }">
          <StatusChip :status="item.defaultAccessPolicy" size="x-small" />
        </template>

        <template #item.status="{ item }">
          <StatusChip :status="item.status" />
        </template>

        <template #item.actions="{ item }">
          <div class="d-flex justify-end ga-1">
            <v-btn
              icon="mdi-eye-outline"
              size="small"
              variant="text"
              title="Details, versions & metadata"
              @click="openDetail(item)"
            />
            <v-btn
              :icon="item.status === 'published' ? 'mdi-cloud-off-outline' : 'mdi-publish'"
              size="small"
              variant="text"
              :title="item.status === 'published' ? 'Unpublish' : 'Publish'"
              @click="togglePublish(item)"
            />
            <v-btn
              icon="mdi-refresh"
              size="small"
              variant="text"
              title="Reprocess"
              @click="reprocess(item.id)"
            />
            <v-btn
              icon="mdi-archive-outline"
              size="small"
              variant="text"
              color="error"
              title="Archive"
              @click="archiveConfirm = { open: true, doc: item }"
            />
          </div>
        </template>
      </v-data-table>
    </v-card>

    <!-- Categories Tab -->
    <v-card v-else-if="activeTab === 'categories'" class="pa-4">
      <v-table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Slug</th>
            <th>Description</th>
            <th>Created</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="cat in categories" :key="cat.id">
            <td class="font-weight-medium">{{ cat.name }}</td>
            <td class="text-caption">{{ cat.slug }}</td>
            <td class="text-body-2 text-medium-emphasis">{{ cat.description ?? '—' }}</td>
            <td class="text-caption">{{ new Date(cat.createdAt).toLocaleDateString() }}</td>
          </tr>
        </tbody>
      </v-table>
    </v-card>

    <!-- Processing Jobs Tab -->
    <v-card v-else class="pa-4">
      <v-table>
        <thead>
          <tr>
            <th>Job ID</th>
            <th>Document ID</th>
            <th>Status</th>
            <th>Progress</th>
            <th>OCR / Flags</th>
            <th>Error</th>
            <th class="text-right">Action</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="job in jobs" :key="job.id">
            <td class="text-caption">{{ job.id.slice(0, 8) }}</td>
            <td class="text-caption">{{ job.documentId.slice(0, 8) }}</td>
            <td><StatusChip :status="job.status" size="x-small" /></td>
            <td>{{ job.progress }}%</td>
            <td class="text-caption">
              {{ job.ocrEngine ?? 'native' }}
              <span v-if="job.ocrConfidence != null">
                ({{ Math.round(job.ocrConfidence * 100) }}%)
              </span>
            </td>
            <td class="text-caption text-error">{{ job.errorMessage ?? '—' }}</td>
            <td class="text-right">
              <v-btn
                v-if="job.status === 'failed'"
                size="small"
                variant="tonal"
                color="warning"
                prepend-icon="mdi-replay"
                @click="retryJob(job.id)"
              >
                Retry
              </v-btn>
            </td>
          </tr>
        </tbody>
      </v-table>
    </v-card>

    <!-- Multi-File Upload Dialog -->
    <v-dialog v-model="uploadDialog" max-width="640">
      <v-card class="pa-4">
        <v-card-title class="text-h6 font-weight-semibold">Upload Documents</v-card-title>
        <v-card-text class="pt-3">
          <v-file-input
            v-model="uploadFiles"
            label="Select PDF, DOCX, or TXT files"
            multiple
            accept=".pdf,.txt,.md,.docx"
            prepend-icon="mdi-paperclip"
            chips
            show-size
            class="mb-3"
          />
          <v-text-field
            v-if="uploadFiles.length <= 1"
            v-model="uploadForm.title"
            label="Document Title (defaults to filename)"
            class="mb-3"
          />
          <v-row>
            <v-col cols="12" sm="6">
              <v-select
                v-model="uploadForm.categoryId"
                label="Category"
                :items="categories.map((c) => ({ title: c.name, value: c.id }))"
                clearable
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-select
                v-model="uploadForm.language"
                label="Language"
                :items="[
                  { title: 'English (en)', value: 'en' },
                  { title: 'Malayalam (ml)', value: 'ml' },
                  { title: 'Mixed (en + ml)', value: 'mixed' },
                ]"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field v-model="uploadForm.referenceNumber" label="Reference Number" />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field v-model="uploadForm.issuingAuthority" label="Issuing Authority" />
            </v-col>
            <v-col cols="12" sm="4">
              <v-text-field
                v-model="uploadForm.publicationDate"
                label="Publication Date"
                type="date"
              />
            </v-col>
            <v-col cols="12" sm="4">
              <v-text-field
                v-model="uploadForm.effectiveFrom"
                label="Effective From"
                type="date"
              />
            </v-col>
            <v-col cols="12" sm="4">
              <v-text-field
                v-model="uploadForm.effectiveTo"
                label="Effective To"
                type="date"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-select
                v-model="uploadForm.defaultAccessPolicy"
                label="Default Access Policy"
                :items="[
                  { title: 'Deny by default (explicit allow)', value: 'deny' },
                  { title: 'Allow by default', value: 'allow' },
                ]"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-select
                v-model="uploadForm.instrumentType"
                label="Regulatory Instrument Type (optional)"
                clearable
                :items="[
                  { title: 'Principal Regulation', value: 'principal_regulation' },
                  { title: 'Major Release', value: 'major_release' },
                  { title: 'Amendment', value: 'amendment' },
                  { title: 'Special Order', value: 'special_order' },
                  { title: 'Circular', value: 'circular' },
                ]"
              />
            </v-col>
          </v-row>
          <div class="d-flex ga-4 mt-1">
            <v-checkbox v-model="uploadForm.isPlatformWide" label="Platform-wide access" hide-details />
            <v-checkbox v-model="uploadForm.autoPublish" label="Auto-publish after ingestion" hide-details />
          </div>
        </v-card-text>
        <v-card-actions class="justify-end ga-2">
          <v-btn variant="text" @click="uploadDialog = false">Cancel</v-btn>
          <v-btn
            color="primary"
            variant="flat"
            :loading="saving"
            :disabled="!uploadFiles.length"
            @click="submitUpload"
          >
            Upload
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Document Detail, Metadata & Versions Dialog -->
    <v-dialog v-model="detailDialog" max-width="820">
      <v-card class="pa-4">
        <v-card-title class="d-flex align-center justify-space-between">
          <span class="text-h6 font-weight-semibold">{{ selectedDoc?.title }}</span>
          <StatusChip v-if="selectedDoc" :status="selectedDoc.status" />
        </v-card-title>
        <v-card-text class="pt-3">
          <h3 class="text-subtitle-2 font-weight-semibold mb-2">Metadata</h3>
          <v-row>
            <v-col cols="12" sm="6">
              <v-text-field v-model="editMeta.title" label="Title" />
            </v-col>
            <v-col cols="12" sm="6">
              <v-select
                v-model="editMeta.categoryId"
                label="Category"
                :items="categories.map((c) => ({ title: c.name, value: c.id }))"
                clearable
              />
            </v-col>
            <v-col cols="12" sm="4">
              <v-text-field v-model="editMeta.referenceNumber" label="Reference Number" />
            </v-col>
            <v-col cols="12" sm="4">
              <v-text-field v-model="editMeta.issuingAuthority" label="Issuing Authority" />
            </v-col>
            <v-col cols="12" sm="4">
              <v-select
                v-model="editMeta.defaultAccessPolicy"
                label="Default Policy"
                :items="[
                  { title: 'Deny', value: 'deny' },
                  { title: 'Allow', value: 'allow' },
                ]"
              />
            </v-col>
          </v-row>
          <div class="d-flex justify-end mb-4">
            <v-btn color="primary" variant="flat" :loading="saving" @click="saveMetadata">
              Save Metadata
            </v-btn>
          </div>

          <v-divider class="mb-4" />

          <div class="d-flex align-center justify-space-between mb-2">
            <h3 class="text-subtitle-2 font-weight-semibold">Version History</h3>
            <v-btn
              size="small"
              variant="tonal"
              prepend-icon="mdi-plus"
              @click="versionDialog = true"
            >
              Upload New Version
            </v-btn>
          </div>
          <v-table density="compact" class="mb-4">
            <thead>
              <tr>
                <th>Version</th>
                <th>Publication</th>
                <th>Effective</th>
                <th>Status</th>
                <th class="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="ver in selectedVersions" :key="ver.id">
                <td class="font-weight-medium">v{{ ver.versionNumber }}</td>
                <td class="text-caption">{{ ver.publicationDate ?? '—' }}</td>
                <td class="text-caption">
                  {{ ver.effectiveFrom ?? '—' }} → {{ ver.effectiveTo ?? 'Present' }}
                </td>
                <td><StatusChip :status="ver.status" size="x-small" /></td>
                <td class="text-right">
                  <v-btn
                    v-if="ver.status !== 'published'"
                    size="x-small"
                    color="success"
                    variant="tonal"
                    @click="approveVersion(ver.id)"
                  >
                    Approve
                  </v-btn>
                </td>
              </tr>
            </tbody>
          </v-table>

          <h3 class="text-subtitle-2 font-weight-semibold mb-2">Processing Logs</h3>
          <v-table density="compact">
            <thead>
              <tr>
                <th>Status</th>
                <th>Progress</th>
                <th>Flags</th>
                <th>Error</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="job in selectedJobs" :key="job.id">
                <td><StatusChip :status="job.status" size="x-small" /></td>
                <td>{{ job.progress }}%</td>
                <td class="text-caption">{{ job.qualityFlags.join(', ') || 'None' }}</td>
                <td class="text-caption text-error">{{ job.errorMessage ?? '—' }}</td>
              </tr>
            </tbody>
          </v-table>
        </v-card-text>
        <v-card-actions class="justify-end">
          <v-btn variant="text" @click="detailDialog = false">Close</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- New Version Dialog -->
    <v-dialog v-model="versionDialog" max-width="480">
      <v-card class="pa-4">
        <v-card-title class="text-h6 font-weight-semibold">Upload New Version</v-card-title>
        <v-card-text class="pt-3">
          <v-file-input v-model="versionFile" label="File" accept=".pdf,.txt,.md,.docx" class="mb-3" />
          <v-text-field v-model="versionForm.versionNumber" label="Version Number" class="mb-3" />
          <v-text-field v-model="versionForm.publicationDate" label="Publication Date" type="date" class="mb-3" />
          <v-text-field v-model="versionForm.effectiveFrom" label="Effective From" type="date" class="mb-3" />
          <v-textarea v-model="versionForm.notes" label="Release Notes" rows="2" />
          <v-checkbox v-model="versionForm.autoPublish" label="Auto-publish" hide-details />
        </v-card-text>
        <v-card-actions class="justify-end ga-2">
          <v-btn variant="text" @click="versionDialog = false">Cancel</v-btn>
          <v-btn color="primary" variant="flat" :loading="saving" @click="submitNewVersion">
            Upload Version
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Create Category Dialog -->
    <v-dialog v-model="categoryDialog" max-width="440">
      <v-card class="pa-4">
        <v-card-title class="text-h6 font-weight-semibold">New Category</v-card-title>
        <v-card-text class="pt-3">
          <v-text-field v-model="categoryForm.name" label="Category Name" class="mb-3" />
          <v-text-field v-model="categoryForm.slug" label="Slug (e.g. building-rules)" class="mb-3" />
          <v-textarea v-model="categoryForm.description" label="Description" rows="2" />
        </v-card-text>
        <v-card-actions class="justify-end ga-2">
          <v-btn variant="text" @click="categoryDialog = false">Cancel</v-btn>
          <v-btn color="primary" variant="flat" :loading="saving" @click="createCategory">
            Create
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <ConfirmDialog
      v-model="archiveConfirm.open"
      title="Archive Document"
      :message="`Archive '${archiveConfirm.doc?.title}'? It will no longer be available for AI retrieval.`"
      confirm-text="Archive"
      :loading="saving"
      @confirm="confirmArchive"
    />
  </div>
</template>
