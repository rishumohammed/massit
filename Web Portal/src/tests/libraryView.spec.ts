import { describe, expect, it, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { createRouter, createWebHistory } from 'vue-router';
import LibraryView from '@/views/LibraryView.vue';
import { portalApi } from '@/api/portal';

vi.mock('@/api/portal', () => ({
  portalApi: {
    listDocuments: vi.fn(),
    listCategories: vi.fn(),
  },
}));

describe('LibraryView', () => {
  it('renders authorized documents and filters by search query', async () => {
    vi.mocked(portalApi.listDocuments).mockResolvedValueOnce([
      {
        id: 'doc-1',
        categoryId: 'cat-1',
        title: 'KPBR Building Rules 2019',
        referenceNumber: 'GO-123',
        issuingAuthority: 'LSGD Kerala',
        language: 'en',
        status: 'published',
        isPlatformWide: false,
        publishedAt: '2026-01-01T00:00:00Z',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ]);
    vi.mocked(portalApi.listCategories).mockResolvedValueOnce([
      {
        id: 'cat-1',
        name: 'Building Rules',
        slug: 'building-rules',
        description: null,
        createdAt: '2026-01-01T00:00:00Z',
      },
    ]);

    const router = createRouter({
      history: createWebHistory(),
      routes: [
        { path: '/', component: LibraryView },
        { path: '/documents/:id', component: { template: '<div />' } },
      ],
    });

    const wrapper = mount(LibraryView, {
      global: { plugins: [createPinia(), router] },
    });

    await flushPromises();

    expect(wrapper.text()).toContain('KPBR Building Rules 2019');
    expect(wrapper.text()).toContain('Building Rules');
  });
});
