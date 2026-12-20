import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import AdminLayout from '@/layouts/AdminLayout.vue';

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
      component: AdminLayout,
      redirect: '/dashboard',
      children: [
        {
          path: 'dashboard',
          name: 'dashboard',
          component: () => import('@/views/DashboardView.vue'),
        },
        {
          path: 'accounts',
          name: 'accounts',
          component: () => import('@/views/AccountsView.vue'),
        },
        {
          path: 'documents',
          name: 'documents',
          component: () => import('@/views/DocumentsView.vue'),
        },
        {
          path: 'regulatory',
          name: 'regulatory',
          component: () => import('@/views/RegulatoryView.vue'),
        },
        {
          path: 'permissions',
          name: 'permissions',
          component: () => import('@/views/PermissionsView.vue'),
        },
        {
          path: 'ai-settings',
          name: 'ai-settings',
          component: () => import('@/views/AISettingsView.vue'),
        },
        {
          path: 'analytics',
          name: 'analytics',
          component: () => import('@/views/AnalyticsView.vue'),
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
    if (authStore.isAuthenticated && authStore.isAdmin) {
      return '/dashboard';
    }
    return true;
  }

  if (!authStore.isAuthenticated || !authStore.isAdmin) {
    return { path: '/login', query: { redirect: to.fullPath } };
  }

  return true;
});

export default router;
