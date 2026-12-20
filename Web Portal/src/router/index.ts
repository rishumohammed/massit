import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import PortalLayout from '@/layouts/PortalLayout.vue';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/LoginView.vue'),
      meta: { public: true },
    },
    {
      path: '/',
      component: PortalLayout,
      redirect: '/home',
      children: [
        {
          path: 'home',
          name: 'home',
          component: () => import('@/views/HomeView.vue'),
        },
        {
          path: 'library',
          name: 'library',
          component: () => import('@/views/LibraryView.vue'),
        },
        {
          path: 'documents/:id',
          name: 'document-detail',
          component: () => import('@/views/DocumentDetailView.vue'),
        },
        {
          path: 'documents/:id/viewer',
          name: 'pdf-viewer',
          component: () => import('@/views/PdfViewerView.vue'),
        },
        {
          path: 'chat',
          name: 'chat-new',
          component: () => import('@/views/ChatView.vue'),
        },
        {
          path: 'chat/:id',
          name: 'chat-session',
          component: () => import('@/views/ChatView.vue'),
        },
        {
          path: 'history',
          name: 'history',
          component: () => import('@/views/HistoryView.vue'),
        },
        {
          path: 'settings',
          name: 'settings',
          component: () => import('@/views/SettingsView.vue'),
        },
      ],
    },
  ],
});

router.beforeEach(async (to) => {
  const authStore = useAuthStore();
  if (!authStore.initialized) {
    await authStore.fetchCurrentUser();
  }

  if (to.meta.public) {
    if (authStore.isAuthenticated) {
      return '/home';
    }
    return true;
  }

  if (!authStore.isAuthenticated) {
    return { path: '/login', query: { redirect: to.fullPath } };
  }

  return true;
});

export default router;
