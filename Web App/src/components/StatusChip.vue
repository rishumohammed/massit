<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{
  status: string;
  size?: 'x-small' | 'small' | 'default';
}>();

interface StatusConfig {
  color: string;
  icon: string;
  label: string;
}

const STATUS_MAP: Record<string, StatusConfig> = {
  active: { color: 'success', icon: 'mdi-check-circle-outline', label: 'Active' },
  published: { color: 'success', icon: 'mdi-check-circle-outline', label: 'Published' },
  approved: { color: 'success', icon: 'mdi-check-decagram-outline', label: 'Approved' },
  allow: { color: 'success', icon: 'mdi-shield-check-outline', label: 'Allow' },
  inactive: { color: 'secondary', icon: 'mdi-minus-circle-outline', label: 'Inactive' },
  draft: { color: 'secondary', icon: 'mdi-file-edit-outline', label: 'Draft' },
  archived: { color: 'secondary', icon: 'mdi-archive-outline', label: 'Archived' },
  suspended: { color: 'error', icon: 'mdi-cancel', label: 'Suspended' },
  failed: { color: 'error', icon: 'mdi-alert-circle-outline', label: 'Failed' },
  rejected: { color: 'error', icon: 'mdi-close-circle-outline', label: 'Rejected' },
  deny: { color: 'error', icon: 'mdi-shield-off-outline', label: 'Deny' },
  pending: { color: 'warning', icon: 'mdi-clock-outline', label: 'Pending' },
  pending_review: { color: 'warning', icon: 'mdi-eye-check-outline', label: 'Awaiting Review' },
  processing: { color: 'info', icon: 'mdi-cog-sync-outline', label: 'Processing' },
  queued: { color: 'info', icon: 'mdi-tray-full', label: 'Queued' },
  uploaded: { color: 'info', icon: 'mdi-cloud-upload-outline', label: 'Uploaded' },
  text_extraction: { color: 'info', icon: 'mdi-text-box-search-outline', label: 'Text Extraction' },
  ocr: { color: 'info', icon: 'mdi-ocr', label: 'OCR' },
  structure_table_extraction: { color: 'info', icon: 'mdi-table-search', label: 'Table Extraction' },
  chunking: { color: 'info', icon: 'mdi-scissors-cutting', label: 'Chunking' },
  embedding: { color: 'info', icon: 'mdi-vector-polyline', label: 'Embedding' },
  quality_checks: { color: 'info', icon: 'mdi-check-all', label: 'Quality Checks' },
};

const config = computed<StatusConfig>(() => {
  const key = props.status.toLowerCase();
  return (
    STATUS_MAP[key] ?? {
      color: 'secondary',
      icon: 'mdi-information-outline',
      label: props.status.replace(/_/g, ' '),
    }
  );
});
</script>

<template>
  <v-chip
    :color="config.color"
    :prepend-icon="config.icon"
    :size="size ?? 'small'"
    variant="tonal"
    class="font-weight-medium"
  >
    {{ config.label }}
  </v-chip>
</template>
