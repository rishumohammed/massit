<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { adminApi } from '@/api/admin';
import { extractApiError } from '@/api/client';
import { useUiStore } from '@/stores/ui';
import type {
  AdminAccount,
  DefaultAccessPolicy,
  Document,
  DocumentPermission,
  PermissionEffect,
} from '@/types/domain';
import StatusChip from '@/components/StatusChip.vue';
import ConfirmDialog from '@/components/ConfirmDialog.vue';

const uiStore = useUiStore();
const loading = ref(false);
const saving = ref(false);

const accounts = ref<AdminAccount[]>([]);
const documents = ref<Document[]>([]);
const permissions = ref<DocumentPermission[]>([]);
const defaultPolicy = ref<DefaultAccessPolicy>('deny');

const filterUser = ref<string | null>(null);
const filterDoc = ref<string | null>(null);

const grantDialog = ref(false);
const grantForm = ref({
  documentId: '',
  userId: null as string | null,
  effect: 'allow' as PermissionEffect,
  isGlobalPlatformWide: false,
  reason: '',
  expiresAt: '',
});

const revokeConfirm = ref<{ open: boolean; perm: DocumentPermission | null }>({
  open: false,
  perm: null,
});

const filteredPermissions = computed(() =>
  permissions.value.filter((p) => {
    if (filterUser.value && p.userId !== filterUser.value) return false;
    if (filterDoc.value && p.documentId !== filterDoc.value) return false;
    return true;
  }),
);

function userName(userId: string | null): string {
  if (!userId) return 'Platform-Wide (All Users)';
  const u = accounts.value.find((a) => a.id === userId);
  return u ? `${u.fullName} (${u.email})` : userId;
}

function docTitle(docId: string): string {
  return documents.value.find((d) => d.id === docId)?.title ?? docId;
}

async function loadAll() {
  loading.value = true;
  try {
    const [accs, docs, perms, aiSettings] = await Promise.all([
      adminApi.listAccounts(),
      adminApi.listDocuments(),
      adminApi.listPermissions(),
      adminApi.getAISettings(),
    ]);
    accounts.value = accs;
    documents.value = docs;
    permissions.value = perms;
    defaultPolicy.value = aiSettings.defaultDocumentAccessPolicy;
  } catch (err) {
    uiStore.notify(extractApiError(err), 'error');
  } finally {
    loading.value = false;
  }
}

async function updateDefaultPolicy(policy: DefaultAccessPolicy) {
  try {
    await adminApi.updateSystemSetting({
      key: 'default_document_access_policy',
      value: policy,
      description: 'Global default document access policy when no explicit rule matches',
    });
    defaultPolicy.value = policy;
    uiStore.notify(`Default policy set to ${policy.toUpperCase()}`, 'success');
  } catch (err) {
    uiStore.notify(extractApiError(err), 'error');
  }
}

async function submitPermission() {
  if (!grantForm.value.documentId) return;
  saving.value = true;
  try {
    await adminApi.upsertPermission({
      documentId: grantForm.value.documentId,
      userId: grantForm.value.isGlobalPlatformWide ? null : grantForm.value.userId,
      effect: grantForm.value.effect,
      isGlobalPlatformWide: grantForm.value.isGlobalPlatformWide,
      reason: grantForm.value.reason || null,
      expiresAt: grantForm.value.expiresAt || null,
    });
    uiStore.notify('Permission rule saved', 'success');
    grantDialog.value = false;
    await loadAll();
  } catch (err) {
    uiStore.notify(extractApiError(err), 'error');
  } finally {
    saving.value = false;
  }
}

async function confirmRevoke() {
  if (!revokeConfirm.value.perm) return;
  saving.value = true;
  try {
    await adminApi.revokePermission(revokeConfirm.value.perm.id);
    uiStore.notify('Permission revoked', 'info');
    revokeConfirm.value.open = false;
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
        <h1 class="text-h5 font-weight-bold">Document Permissions</h1>
        <p class="text-body-2 text-medium-emphasis mb-0">
          Explicit allow/deny overrides per account, platform-wide rules, and default policy
        </p>
      </div>
      <v-btn color="primary" prepend-icon="mdi-shield-plus-outline" @click="grantDialog = true">
        Add Permission Rule
      </v-btn>
    </div>

    <v-card class="pa-4 mb-4">
      <div class="d-flex align-center justify-space-between flex-wrap ga-4">
        <div>
          <div class="text-subtitle-2 font-weight-semibold">Global Default Access Policy</div>
          <div class="text-caption text-medium-emphasis">
            Applied when no explicit account-level or platform-wide permission exists. Explicit DENY always wins.
          </div>
        </div>
        <v-btn-toggle
          :model-value="defaultPolicy"
          mandatory
          color="primary"
          variant="outlined"
          @update:model-value="updateDefaultPolicy"
        >
          <v-btn value="deny">Deny by Default</v-btn>
          <v-btn value="allow">Allow by Default</v-btn>
        </v-btn-toggle>
      </div>
    </v-card>

    <v-card class="pa-4">
      <div class="d-flex flex-wrap ga-3 mb-4">
        <v-select
          v-model="filterUser"
          label="Filter by Account"
          :items="accounts.map((a) => ({ title: `${a.fullName} (${a.email})`, value: a.id }))"
          clearable
          hide-details
          style="max-width: 320px"
        />
        <v-select
          v-model="filterDoc"
          label="Filter by Document"
          :items="documents.map((d) => ({ title: d.title, value: d.id }))"
          clearable
          hide-details
          style="max-width: 320px"
        />
      </div>

      <v-table>
        <thead>
          <tr>
            <th>Document</th>
            <th>Account / Scope</th>
            <th>Effect</th>
            <th>Reason</th>
            <th>Expires</th>
            <th class="text-right">Action</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="perm in filteredPermissions" :key="perm.id">
            <td class="font-weight-medium">{{ docTitle(perm.documentId) }}</td>
            <td class="text-body-2">{{ userName(perm.userId) }}</td>
            <td><StatusChip :status="perm.effect" size="x-small" /></td>
            <td class="text-caption text-medium-emphasis">{{ perm.reason ?? '—' }}</td>
            <td class="text-caption">{{ perm.expiresAt ?? 'Never' }}</td>
            <td class="text-right">
              <v-btn
                icon="mdi-delete-outline"
                size="small"
                variant="text"
                color="error"
                title="Revoke permission"
                @click="revokeConfirm = { open: true, perm }"
              />
            </td>
          </tr>
          <tr v-if="!loading && !filteredPermissions.length">
            <td colspan="6" class="text-center text-medium-emphasis py-6">
              No explicit permission rules match the current filters.
            </td>
          </tr>
        </tbody>
      </v-table>
    </v-card>

    <!-- Add Permission Dialog -->
    <v-dialog v-model="grantDialog" max-width="520">
      <v-card class="pa-4">
        <v-card-title class="text-h6 font-weight-semibold">Add Permission Rule</v-card-title>
        <v-card-text class="pt-3">
          <v-select
            v-model="grantForm.documentId"
            label="Document"
            :items="documents.map((d) => ({ title: d.title, value: d.id }))"
            class="mb-3"
          />
          <v-checkbox
            v-model="grantForm.isGlobalPlatformWide"
            label="Apply Platform-Wide (all users)"
            hide-details
            class="mb-3"
          />
          <v-select
            v-if="!grantForm.isGlobalPlatformWide"
            v-model="grantForm.userId"
            label="Target Account"
            :items="accounts.map((a) => ({ title: `${a.fullName} (${a.email})`, value: a.id }))"
            class="mb-3"
          />
          <v-select
            v-model="grantForm.effect"
            label="Effect"
            :items="[
              { title: 'Allow', value: 'allow' },
              { title: 'Deny', value: 'deny' },
            ]"
            class="mb-3"
          />
          <v-text-field v-model="grantForm.reason" label="Audit Reason" class="mb-3" />
          <v-text-field v-model="grantForm.expiresAt" label="Expires At (optional)" type="date" />
        </v-card-text>
        <v-card-actions class="justify-end ga-2">
          <v-btn variant="text" @click="grantDialog = false">Cancel</v-btn>
          <v-btn color="primary" variant="flat" :loading="saving" @click="submitPermission">
            Save Rule
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <ConfirmDialog
      v-model="revokeConfirm.open"
      title="Revoke Permission"
      message="Revoke this document permission rule? The change takes effect immediately for all active sessions."
      confirm-text="Revoke"
      :loading="saving"
      @confirm="confirmRevoke"
    />
  </div>
</template>
