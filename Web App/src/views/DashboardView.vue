<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { adminApi } from '@/api/admin';
import { extractApiError } from '@/api/client';
import type { AnalyticsResponse, DocumentProcessingJob } from '@/types/domain';
import StatusChip from '@/components/StatusChip.vue';

const loading = ref(true);
const error = ref<string | null>(null);
const analytics = ref<AnalyticsResponse | null>(null);
const jobs = ref<DocumentProcessingJob[]>([]);

const pendingJobsCount = computed(
  () =>
    jobs.value.filter(
      (j) => j.status !== 'published' && j.status !== 'failed',
    ).length,
);

const statCards = computed(() => {
  const s = analytics.value?.summary;
  if (!s) return [];
  return [
    {
      title: 'Total Accounts',
      value: s.totalUsers,
      subtitle: `${s.activeUsers} active · ${s.totalUsers - s.activeUsers} inactive`,
      icon: 'mdi-account-group-outline',
      color: 'primary',
    },
    {
      title: 'Published Documents',
      value: `${s.publishedDocuments} / ${s.totalDocuments}`,
      subtitle: `${s.totalDocuments - s.publishedDocuments} draft or archived`,
      icon: 'mdi-file-document-check-outline',
      color: 'success',
    },
    {
      title: 'Processing Queue',
      value: pendingJobsCount.value,
      subtitle: `${s.processingJobs.failed} failed · ${s.processingJobs.published} completed`,
      icon: 'mdi-cog-sync-outline',
      color: s.processingJobs.failed > 0 ? 'warning' : 'info',
    },
    {
      title: 'AI Usage & Cost',
      value: `$${s.usage.totalEstimatedCostUsd.toFixed(4)}`,
      subtitle: `${s.usage.totalRequests} requests · ${s.usage.totalTokens.toLocaleString()} tokens`,
      icon: 'mdi-chart-areaspline',
      color: 'secondary',
    },
  ];
});

async function loadDashboard() {
  loading.value = true;
  error.value = null;
  try {
    const [analyticsData, jobsData] = await Promise.all([
      adminApi.getAnalytics(12),
      adminApi.listProcessingJobs(),
    ]);
    analytics.value = analyticsData;
    jobs.value = jobsData;
  } catch (err) {
    error.value = extractApiError(err);
  } finally {
    loading.value = false;
  }
}

onMounted(loadDashboard);
</script>

<template>
  <div>
    <div class="d-flex align-center justify-space-between mb-6 flex-wrap ga-3">
      <div>
        <h1 class="text-h5 font-weight-bold">Overview</h1>
        <p class="text-body-2 text-medium-emphasis mb-0">
          Operational health, ingestion pipeline, and recent administrative activity
        </p>
      </div>
      <v-btn
        variant="tonal"
        prepend-icon="mdi-refresh"
        :loading="loading"
        @click="loadDashboard"
      >
        Refresh
      </v-btn>
    </div>

    <v-alert v-if="error" type="error" variant="tonal" class="mb-4">
      {{ error }}
    </v-alert>

    <v-row v-if="loading && !analytics" class="mb-6">
      <v-col v-for="n in 4" :key="n" cols="12" sm="6" lg="3">
        <v-skeleton-loader type="card" />
      </v-col>
    </v-row>

    <v-row v-else class="mb-6">
      <v-col
        v-for="card in statCards"
        :key="card.title"
        cols="12"
        sm="6"
        lg="3"
      >
        <v-card class="pa-4 h-100">
          <div class="d-flex align-center justify-space-between mb-3">
            <span class="text-caption font-weight-medium text-medium-emphasis">
              {{ card.title }}
            </span>
            <v-icon :icon="card.icon" :color="card.color" size="20" />
          </div>
          <div class="text-h5 font-weight-bold mb-1">
            {{ card.value }}
          </div>
          <div class="text-caption text-medium-emphasis">
            {{ card.subtitle }}
          </div>
        </v-card>
      </v-col>
    </v-row>

    <v-row>
      <v-col cols="12" lg="7">
        <v-card class="pa-4">
          <div class="d-flex align-center justify-space-between mb-3">
            <h2 class="text-subtitle-1 font-weight-semibold">Recent Administrative Activity</h2>
            <v-btn to="/analytics" variant="text" size="small" color="primary">
              View All
            </v-btn>
          </div>
          <v-table density="comfortable">
            <thead>
              <tr>
                <th>Action</th>
                <th>Resource</th>
                <th>Actor</th>
                <th>Timestamp</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="log in analytics?.auditLogs ?? []" :key="log.id">
                <td class="font-weight-medium">{{ log.action }}</td>
                <td>
                  <span class="text-caption text-medium-emphasis">
                    {{ log.resourceType }}
                  </span>
                </td>
                <td class="text-caption">{{ log.actorUserId ?? 'System' }}</td>
                <td class="text-caption text-medium-emphasis">
                  {{ new Date(log.createdAt).toLocaleString() }}
                </td>
              </tr>
              <tr v-if="!analytics?.auditLogs.length">
                <td colspan="4" class="text-center text-medium-emphasis py-6">
                  No administrative activity recorded yet.
                </td>
              </tr>
            </tbody>
          </v-table>
        </v-card>
      </v-col>

      <v-col cols="12" lg="5">
        <v-card class="pa-4">
          <div class="d-flex align-center justify-space-between mb-3">
            <h2 class="text-subtitle-1 font-weight-semibold">Recent Processing Jobs</h2>
            <v-btn to="/documents" variant="text" size="small" color="primary">
              Manage Documents
            </v-btn>
          </div>
          <v-list density="compact" lines="two">
            <v-list-item
              v-for="job in jobs.slice(0, 6)"
              :key="job.id"
              class="px-0"
            >
              <template #title>
                <span class="text-body-2 font-weight-medium">
                  Doc {{ job.documentId.slice(0, 8) }}
                </span>
              </template>
              <template #subtitle>
                <span class="text-caption">
                  Progress: {{ job.progress }}%
                  <template v-if="job.errorMessage">
                    · {{ job.errorMessage }}
                  </template>
                </span>
              </template>
              <template #append>
                <StatusChip :status="job.status" size="x-small" />
              </template>
            </v-list-item>
            <div v-if="!jobs.length" class="text-center text-medium-emphasis py-6 text-body-2">
              No processing jobs found.
            </div>
          </v-list>
        </v-card>
      </v-col>
    </v-row>
  </div>
</template>
