import { describe, expect, it, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { createRouter, createWebHistory } from 'vue-router';
import DashboardView from '@/views/DashboardView.vue';
import { adminApi } from '@/api/admin';

vi.mock('@/api/admin', () => ({
  adminApi: {
    getAnalytics: vi.fn(),
    listProcessingJobs: vi.fn(),
  },
}));

describe('DashboardView', () => {
  it('renders summary metrics and audit logs from backend analytics', async () => {
    vi.mocked(adminApi.getAnalytics).mockResolvedValueOnce({
      summary: {
        totalUsers: 14,
        activeUsers: 12,
        totalDocuments: 25,
        publishedDocuments: 20,
        processingJobs: { total: 25, published: 24, failed: 1 },
        usage: { totalRequests: 180, totalTokens: 42000, totalEstimatedCostUsd: 0.125 },
      },
      auditLogs: [
        {
          id: 'log-1',
          actorUserId: 'admin-1',
          action: 'document.published',
          resourceType: 'document',
          resourceId: 'doc-1',
          details: {},
          ipAddress: '127.0.0.1',
          createdAt: '2026-12-15T08:00:00Z',
        },
      ],
    });
    vi.mocked(adminApi.listProcessingJobs).mockResolvedValueOnce([]);

    const router = createRouter({
      history: createWebHistory(),
      routes: [
        { path: '/', component: DashboardView },
        { path: '/analytics', component: { template: '<div />' } },
        { path: '/documents', component: { template: '<div />' } },
      ],
    });

    const wrapper = mount(DashboardView, {
      global: { plugins: [router] },
    });

    await flushPromises();

    expect(wrapper.text()).toContain('Total Accounts');
    expect(wrapper.text()).toContain('14');
    expect(wrapper.text()).toContain('20 / 25');
    expect(wrapper.text()).toContain('$0.1250');
    expect(wrapper.text()).toContain('document.published');
  });
});
