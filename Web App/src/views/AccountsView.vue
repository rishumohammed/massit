<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { adminApi } from '@/api/admin';
import { extractApiError } from '@/api/client';
import { useUiStore } from '@/stores/ui';
import type {
  AccountStatus,
  AdminAccount,
  Document,
  DocumentPermission,
  UserRoleName,
} from '@/types/domain';
import StatusChip from '@/components/StatusChip.vue';

const uiStore = useUiStore();
const loading = ref(false);
const saving = ref(false);
const search = ref('');
const statusFilter = ref<string>('all');
const accounts = ref<AdminAccount[]>([]);
const documents = ref<Document[]>([]);

// Create / Edit Dialog
const accountDialog = ref(false);
const editingAccount = ref<AdminAccount | null>(null);
const form = ref({
  email: '',
  password: '',
  fullName: '',
  role: 'individual_user' as UserRoleName,
  status: 'active' as AccountStatus,
  usageLimitTokens: null as number | null,
});

// Reset Password Dialog
const resetDialog = ref(false);
const resetTarget = ref<AdminAccount | null>(null);
const newPassword = ref('');

// Assigned Documents / Permissions Drawer
const accessDialog = ref(false);
const accessTarget = ref<AdminAccount | null>(null);
const userPermissions = ref<DocumentPermission[]>([]);

const headers = [
  { title: 'Name', key: 'fullName' },
  { title: 'Email', key: 'email' },
  { title: 'Role', key: 'roles' },
  { title: 'Status', key: 'status' },
  { title: 'Token Limit', key: 'usageLimitTokens' },
  { title: 'Actions', key: 'actions', sortable: false, align: 'end' as const },
];

const filteredAccounts = computed(() =>
  accounts.value.filter((acc) => {
    if (statusFilter.value !== 'all' && acc.status !== statusFilter.value) {
      return false;
    }
    const q = search.value.trim().toLowerCase();
    if (!q) return true;
    return (
      acc.fullName.toLowerCase().includes(q) ||
      acc.email.toLowerCase().includes(q)
    );
  }),
);

async function loadAccounts() {
  loading.value = true;
  try {
    const [accs, docs] = await Promise.all([
      adminApi.listAccounts(),
      adminApi.listDocuments(),
    ]);
    accounts.value = accs;
    documents.value = docs;
  } catch (err) {
    uiStore.notify(extractApiError(err), 'error');
  } finally {
    loading.value = false;
  }
}

function openCreate() {
  editingAccount.value = null;
  form.value = {
    email: '',
    password: '',
    fullName: '',
    role: 'individual_user',
    status: 'active',
    usageLimitTokens: null,
  };
  accountDialog.value = true;
}

function openEdit(acc: AdminAccount) {
  editingAccount.value = acc;
  form.value = {
    email: acc.email,
    password: '',
    fullName: acc.fullName,
    role: acc.roles[0] ?? 'individual_user',
    status: acc.status,
    usageLimitTokens: acc.usageLimitTokens,
  };
  accountDialog.value = true;
}

async function saveAccount() {
  saving.value = true;
  try {
    if (editingAccount.value) {
      await adminApi.updateAccount(editingAccount.value.id, {
        fullName: form.value.fullName,
        role: form.value.role,
        status: form.value.status,
        usageLimitTokens: form.value.usageLimitTokens || null,
      });
      uiStore.notify('Account updated', 'success');
    } else {
      await adminApi.createAccount({
        email: form.value.email,
        password: form.value.password,
        fullName: form.value.fullName,
        role: form.value.role,
        status: form.value.status,
        usageLimitTokens: form.value.usageLimitTokens || null,
      });
      uiStore.notify('Account created', 'success');
    }
    accountDialog.value = false;
    await loadAccounts();
  } catch (err) {
    uiStore.notify(extractApiError(err), 'error');
  } finally {
    saving.value = false;
  }
}

async function toggleStatus(acc: AdminAccount) {
  const nextStatus: AccountStatus = acc.status === 'active' ? 'inactive' : 'active';
  try {
    await adminApi.updateAccount(acc.id, { status: nextStatus });
    uiStore.notify(`Account marked ${nextStatus}`, 'success');
    await loadAccounts();
  } catch (err) {
    uiStore.notify(extractApiError(err), 'error');
  }
}

function openResetPassword(acc: AdminAccount) {
  resetTarget.value = acc;
  newPassword.value = '';
  resetDialog.value = true;
}

async function submitResetPassword() {
  if (!resetTarget.value || newPassword.value.length < 6) return;
  saving.value = true;
  try {
    await adminApi.resetPassword(resetTarget.value.id, newPassword.value);
    uiStore.notify('Password reset successfully', 'success');
    resetDialog.value = false;
  } catch (err) {
    uiStore.notify(extractApiError(err), 'error');
  } finally {
    saving.value = false;
  }
}

async function openAssignedDocs(acc: AdminAccount) {
  accessTarget.value = acc;
  accessDialog.value = true;
  try {
    userPermissions.value = await adminApi.listPermissions({ userId: acc.id });
  } catch (err) {
    uiStore.notify(extractApiError(err), 'error');
  }
}

function docTitle(docId: string): string {
  return documents.value.find((d) => d.id === docId)?.title ?? docId;
}

onMounted(loadAccounts);
</script>

<template>
  <div>
    <div class="d-flex align-center justify-space-between mb-6 flex-wrap ga-3">
      <div>
        <h1 class="text-h5 font-weight-bold">Accounts</h1>
        <p class="text-body-2 text-medium-emphasis mb-0">
          Manage individual user and administrator accounts, roles, and token limits
        </p>
      </div>
      <v-btn color="primary" prepend-icon="mdi-account-plus-outline" @click="openCreate">
        New Account
      </v-btn>
    </div>

    <v-card class="pa-4">
      <div class="d-flex flex-wrap ga-3 mb-4">
        <v-text-field
          v-model="search"
          label="Search by name or email"
          prepend-inner-icon="mdi-magnify"
          hide-details
          clearable
          style="max-width: 340px"
        />
        <v-select
          v-model="statusFilter"
          label="Status"
          :items="[
            { title: 'All Statuses', value: 'all' },
            { title: 'Active', value: 'active' },
            { title: 'Inactive', value: 'inactive' },
            { title: 'Suspended', value: 'suspended' },
          ]"
          hide-details
          style="max-width: 200px"
        />
      </div>

      <v-data-table
        :headers="headers"
        :items="filteredAccounts"
        :loading="loading"
        item-value="id"
      >
        <template #item.roles="{ item }">
          <v-chip
            v-for="role in item.roles"
            :key="role"
            size="small"
            variant="outlined"
            class="mr-1"
          >
            {{ role.replace(/_/g, ' ') }}
          </v-chip>
        </template>

        <template #item.status="{ item }">
          <StatusChip :status="item.status" />
        </template>

        <template #item.usageLimitTokens="{ item }">
          {{ item.usageLimitTokens ? item.usageLimitTokens.toLocaleString() : 'Unlimited' }}
        </template>

        <template #item.actions="{ item }">
          <div class="d-flex justify-end ga-1">
            <v-btn
              icon="mdi-file-key-outline"
              size="small"
              variant="text"
              title="View assigned documents"
              @click="openAssignedDocs(item)"
            />
            <v-btn
              icon="mdi-pencil-outline"
              size="small"
              variant="text"
              title="Edit account"
              @click="openEdit(item)"
            />
            <v-btn
              :icon="item.status === 'active' ? 'mdi-account-off-outline' : 'mdi-account-check-outline'"
              size="small"
              variant="text"
              :title="item.status === 'active' ? 'Deactivate' : 'Activate'"
              @click="toggleStatus(item)"
            />
            <v-btn
              icon="mdi-lock-reset"
              size="small"
              variant="text"
              title="Reset password"
              @click="openResetPassword(item)"
            />
          </div>
        </template>
      </v-data-table>
    </v-card>

    <!-- Create / Edit Account Dialog -->
    <v-dialog v-model="accountDialog" max-width="500">
      <v-card class="pa-4">
        <v-card-title class="text-h6 font-weight-semibold">
          {{ editingAccount ? 'Edit Account' : 'Create Account' }}
        </v-card-title>
        <v-card-text class="pt-3">
          <v-text-field
            v-model="form.fullName"
            label="Full Name"
            class="mb-3"
          />
          <v-text-field
            v-if="!editingAccount"
            v-model="form.email"
            label="Email Address"
            type="email"
            class="mb-3"
          />
          <v-text-field
            v-if="!editingAccount"
            v-model="form.password"
            label="Initial Password (min 6 chars)"
            type="password"
            class="mb-3"
          />
          <v-select
            v-model="form.role"
            label="Role"
            :items="[
              { title: 'Individual User', value: 'individual_user' },
              { title: 'Admin', value: 'admin' },
              { title: 'Super Admin', value: 'super_admin' },
            ]"
            class="mb-3"
          />
          <v-select
            v-model="form.status"
            label="Status"
            :items="[
              { title: 'Active', value: 'active' },
              { title: 'Inactive', value: 'inactive' },
              { title: 'Suspended', value: 'suspended' },
            ]"
            class="mb-3"
          />
          <v-text-field
            v-model.number="form.usageLimitTokens"
            label="Monthly Token Limit (optional)"
            type="number"
            clearable
          />
        </v-card-text>
        <v-card-actions class="justify-end ga-2">
          <v-btn variant="text" @click="accountDialog = false">Cancel</v-btn>
          <v-btn color="primary" variant="flat" :loading="saving" @click="saveAccount">
            Save
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Reset Password Dialog -->
    <v-dialog v-model="resetDialog" max-width="420">
      <v-card class="pa-4">
        <v-card-title class="text-h6 font-weight-semibold">Reset Password</v-card-title>
        <v-card-text>
          <p class="text-body-2 text-medium-emphasis mb-3">
            Set a new password for <strong>{{ resetTarget?.email }}</strong>.
          </p>
          <v-text-field
            v-model="newPassword"
            label="New Password (min 6 characters)"
            type="password"
          />
        </v-card-text>
        <v-card-actions class="justify-end ga-2">
          <v-btn variant="text" @click="resetDialog = false">Cancel</v-btn>
          <v-btn
            color="primary"
            variant="flat"
            :loading="saving"
            :disabled="newPassword.length < 6"
            @click="submitResetPassword"
          >
            Reset Password
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Assigned Documents Dialog -->
    <v-dialog v-model="accessDialog" max-width="640">
      <v-card class="pa-4">
        <v-card-title class="text-h6 font-weight-semibold">
          Assigned Document Permissions — {{ accessTarget?.fullName }}
        </v-card-title>
        <v-card-text>
          <v-table density="compact">
            <thead>
              <tr>
                <th>Document</th>
                <th>Effect</th>
                <th>Reason</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="perm in userPermissions" :key="perm.id">
                <td>{{ docTitle(perm.documentId) }}</td>
                <td><StatusChip :status="perm.effect" size="x-small" /></td>
                <td class="text-caption text-medium-emphasis">{{ perm.reason ?? '—' }}</td>
              </tr>
              <tr v-if="!userPermissions.length">
                <td colspan="3" class="text-center text-medium-emphasis py-4">
                  No explicit document permissions assigned to this account.
                </td>
              </tr>
            </tbody>
          </v-table>
        </v-card-text>
        <v-card-actions class="justify-end">
          <v-btn variant="text" @click="accessDialog = false">Close</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>
