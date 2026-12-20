<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { adminApi } from '@/api/admin';
import { extractApiError } from '@/api/client';
import { useUiStore } from '@/stores/ui';
import type { AnalyticsResponse } from '@/types/domain';

const uiStore = useUiStore();
const loading = ref(false);
const analytics = ref<AnalyticsResponse | null>(null);
const actionFilter = ref('');
const resourceFilter = ref('all');

const filteredLogs = computed(() => {
  const logs = analytics.value?.auditLogs ?? [];
  return logs.filter((log) => {
    if (resourceFilter.value !== 'all' && log.resourceType !== resourceFilter.value) {
      return false;
    }
    const q = actionFilter.value.trim().toLowerCase();
    if (!q) return true;
    return (
      log.action.toLowerCase().includes(q) ||
      log.resourceType.toLowerCase().includes(q) ||
      (log.actorUserId ?? '').toLowerCase().includes(q)
    );
  });
});

const resourceTypes = computed(() => {
  const set = new Set((analytics.value?.auditLogs ?? []).map((l) => l.resourceType));
  return ['all', ...Array.from(set)];
});

async function loadAnalytics() {
  loading.value = true;
  try {
    analytics.value = await adminApi.getAnalytics(200);
  } catch (err) {
    uiStore.notify(extractApiError(err), 'error');
  } finally {
    loading.value = false;
  }
}

onMounted(loadAnalytics);
</script>

<template>
  <div>
    <div class="d-flex align-center justify-space-between mb-5 flex-wrap ga-3">
      <div>
        <h1 class="text-h5 font-weight-bold">Analytics &amp; Audit Logs</h1>
        <p class="text-body-2 text-medium-emphasis mb-0">
          Platform usage, estimated AI cost, and immutable administrative audit trail
        </p>
      </div>
      <v-btn variant="tonal" prepend-icon="mdi-refresh" :loading="loading" @click="loadAnalytics">
        Refresh
      </v-btn>
    </div>

    <v-row v-if="analytics" class="mb-5">
      <v-col cols="12" sm="4">
        <v-card class="pa-4">
          <div class="text-caption text-medium-emphasis">Total AI Requests</div>
          <div class="text-h5 font-weight-bold mt-1">
            {{ analytics.summary.usage.totalRequests.toLocaleString() }}
          </div>
        </v-card>
      </v-col>
      <v-col cols="12" sm="4">
        <v-card class="pa-4">
          <div class="text-caption text-medium-emphasis">Total Tokens Processed</div>
          <div class="text-h5 font-weight-bold mt-1">
            {{ analytics.summary.usage.totalTokens.toLocaleString() }}
          </div>
        </v-card>
      </v-col>
      <v-col cols="12" sm="4">
        <v-card class="pa-4">
          <div class="text-caption text-medium-emphasis">Estimated AI Cost (USD)</div>
          <div class="text-h5 font-weight-bold mt-1">
            ${{ analytics.summary.usage.totalEstimatedCostUsd.toFixed(4) }}
          </div>
        </v-card>
      </v-col>
    </v-row>

    <v-card class="pa-4">
      <div class="d-flex flex-wrap ga-3 mb-4">
        <v-text-field
          v-model="actionFilter"
          label="Search action or actor"
          prepend-inner-icon="mdi-magnify"
          hide-details
          clearable
          style="max-width: 320px"
        />
        <v-select
          v-model="resourceFilter"
          label="Resource Type"
          :items="resourceTypes"
          hide-details
          style="max-width: 220px"
        />
      </div>

      <v-table density="comfortable">
        <thead>
          <tr>
            <th>Timestamp</th>
            <th>Action</th>
            <th>Resource</th>
            <th>Actor</th>
            <th>IP Address</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="log in filteredLogs" :key="log.id">
            <td class="text-caption text-medium-emphasis">
              {{ new Date(log.createdAt).toLocaleString() }}
            </td>
            <td class="font-weight-medium">{{ log.action }}</td>
            <td>
              <v-chip size="x-small" variant="outlined">{{ log.resourceType }}</v-chip>
            </td>
            <td class="text-caption">{{ log.actorUserId ?? 'System' }}</td>
            <td class="text-caption text-medium-emphasis">{{ log.ipAddress ?? '—' }}</td>
          </tr>
          <tr v-if="!loading && !filteredLogs.length">
            <td colspan="5" class="text-center text-medium-emphasis py-6">
              No audit log entries match your filter.
            </td>
          </tr>
        </tbody>
      </v-table>
    </v-card>
  </div>
</template>
