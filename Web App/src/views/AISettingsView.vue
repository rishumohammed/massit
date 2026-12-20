<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { adminApi } from '@/api/admin';
import { extractApiError } from '@/api/client';
import { useUiStore } from '@/stores/ui';
import type {
  AICapability,
  AIModel,
  AIProvider,
  AIProviderType,
  ActiveProviderSummary,
} from '@/types/domain';
import StatusChip from '@/components/StatusChip.vue';

const uiStore = useUiStore();
const loading = ref(false);
const saving = ref(false);

const providers = ref<AIProvider[]>([]);
const models = ref<AIModel[]>([]);
const activeSummary = ref<ActiveProviderSummary | null>(null);

const retrievalConfig = ref({
  topK: 8,
  similarityThreshold: 0.72,
  maxResponseTokens: 1500,
  systemPrompt:
    'Answer regulatory questions strictly from verified source chunks. Cite exact sections and page numbers. Disclose uncertainty when evidence is insufficient.',
});

const DEFAULT_BASE_URLS: Record<string, string> = {
  openai: 'https://api.openai.com/v1',
  google: 'https://generativelanguage.googleapis.com/v1beta/openai/',
  anthropic: 'https://api.anthropic.com/v1',
};

const providerDialog = ref(false);
const showApiKey = ref(false);
const providerForm = ref({
  id: '' as string,
  name: '',
  providerType: 'openai' as AIProviderType,
  baseUrl: DEFAULT_BASE_URLS.openai,
  apiKey: '',
  clearApiKey: false,
  hasApiKey: false,
  maskedApiKey: null as string | null,
  isActive: true,
});

const modelDialog = ref(false);
const modelForm = ref({
  providerId: '',
  modelName: '',
  capability: 'chat' as AICapability,
  dimensions: null as number | null,
  isDefault: false,
  isActive: true,
});

async function loadSettings() {
  loading.value = true;
  try {
    const data = await adminApi.getAISettings();
    providers.value = data.providers;
    models.value = data.models;
    activeSummary.value = data.activeSummary ?? null;
  } catch (err) {
    uiStore.notify(extractApiError(err), 'error');
  } finally {
    loading.value = false;
  }
}

function openAddProvider() {
  showApiKey.value = false;
  providerForm.value = {
    id: '',
    name: '',
    providerType: 'openai',
    baseUrl: DEFAULT_BASE_URLS.openai,
    apiKey: '',
    clearApiKey: false,
    hasApiKey: false,
    maskedApiKey: null,
    isActive: true,
  };
  providerDialog.value = true;
}

function openEditProvider(p: AIProvider) {
  showApiKey.value = false;
  providerForm.value = {
    id: p.id,
    name: p.name,
    providerType: p.providerType,
    baseUrl: p.baseUrl ?? DEFAULT_BASE_URLS[p.providerType] ?? '',
    apiKey: '',
    clearApiKey: false,
    hasApiKey: Boolean(p.hasApiKey),
    maskedApiKey: p.maskedApiKey ?? null,
    isActive: p.isActive,
  };
  providerDialog.value = true;
}

function onProviderTypeChange(type: AIProviderType) {
  if (!providerForm.value.id && DEFAULT_BASE_URLS[type]) {
    providerForm.value.baseUrl = DEFAULT_BASE_URLS[type];
  }
}

async function toggleProviderActive(p: AIProvider, nextActive: boolean) {
  saving.value = true;
  try {
    await adminApi.upsertProvider({
      id: p.id,
      name: p.name,
      providerType: p.providerType,
      baseUrl: p.baseUrl,
      isActive: nextActive,
    });
    uiStore.notify(`${p.name} ${nextActive ? 'enabled' : 'disabled'}`, 'success');
    await loadSettings();
  } catch (err) {
    uiStore.notify(extractApiError(err), 'error');
  } finally {
    saving.value = false;
  }
}

async function saveProvider() {
  saving.value = true;
  try {
    const config: Record<string, unknown> = {};
    if (providerForm.value.clearApiKey) {
      config.clearApiKey = true;
    } else if (providerForm.value.apiKey.trim()) {
      config.apiKey = providerForm.value.apiKey.trim();
    }

    await adminApi.upsertProvider({
      id: providerForm.value.id || undefined,
      name: providerForm.value.name,
      providerType: providerForm.value.providerType,
      baseUrl: providerForm.value.baseUrl || null,
      isActive: providerForm.value.isActive,
      config,
    });
    uiStore.notify('AI provider saved', 'success');
    providerDialog.value = false;
    await loadSettings();
  } catch (err) {
    uiStore.notify(extractApiError(err), 'error');
  } finally {
    saving.value = false;
  }
}

async function saveModel() {
  saving.value = true;
  try {
    await adminApi.upsertModel({
      providerId: modelForm.value.providerId,
      modelName: modelForm.value.modelName,
      capability: modelForm.value.capability,
      dimensions: modelForm.value.dimensions || null,
      isDefault: modelForm.value.isDefault,
      isActive: modelForm.value.isActive,
    });
    uiStore.notify('AI model saved', 'success');
    modelDialog.value = false;
    await loadSettings();
  } catch (err) {
    uiStore.notify(extractApiError(err), 'error');
  } finally {
    saving.value = false;
  }
}

async function saveRetrievalConfig() {
  saving.value = true;
  try {
    await adminApi.updateSystemSetting({
      key: 'rag_retrieval_config',
      value: retrievalConfig.value,
      description: 'Retrieval top-K, similarity threshold, response token limits, and system prompt',
    });
    uiStore.notify('Retrieval & prompt configuration saved', 'success');
  } catch (err) {
    uiStore.notify(extractApiError(err), 'error');
  } finally {
    saving.value = false;
  }
}

function providerName(id: string): string {
  return providers.value.find((p) => p.id === id)?.name ?? id;
}

onMounted(loadSettings);
</script>

<template>
  <div>
    <div class="d-flex align-center justify-space-between mb-5 flex-wrap ga-3">
      <div>
        <h1 class="text-h5 font-weight-bold">AI &amp; Retrieval Configuration</h1>
        <p class="text-body-2 text-medium-emphasis mb-0">
          Enable or disable OpenAI, Google Gemini, and Anthropic Claude keys at runtime
        </p>
      </div>
      <div class="d-flex ga-2">
        <v-btn variant="tonal" prepend-icon="mdi-plus" @click="openAddProvider">
          Add Provider
        </v-btn>
        <v-btn color="primary" prepend-icon="mdi-chip" @click="modelDialog = true">
          Add Model
        </v-btn>
      </div>
    </div>

    <v-alert
      v-if="activeSummary"
      type="info"
      variant="tonal"
      class="mb-4"
      density="compact"
    >
      <div class="d-flex flex-wrap ga-4 text-caption">
        <span>
          <strong>Active Chat:</strong> {{ activeSummary.chat.providerName }} ({{ activeSummary.chat.modelName }})
        </span>
        <span>
          <strong>Active Embeddings:</strong> {{ activeSummary.embedding.providerName }} ({{ activeSummary.embedding.modelName }})
        </span>
        <span>
          <strong>Active OCR:</strong> {{ activeSummary.ocr.providerName }} ({{ activeSummary.ocr.modelName }})
        </span>
      </div>
    </v-alert>

    <v-row>
      <v-col cols="12" lg="7">
        <v-card class="pa-4 mb-4">
          <h2 class="text-subtitle-1 font-weight-semibold mb-3">AI Providers &amp; API Keys</h2>
          <v-table density="comfortable">
            <thead>
              <tr>
                <th>Provider</th>
                <th>API Key</th>
                <th>Enabled</th>
                <th class="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="p in providers" :key="p.id">
                <td>
                  <div class="font-weight-medium">{{ p.name }}</div>
                  <div class="text-caption text-medium-emphasis">{{ p.providerType }}</div>
                </td>
                <td>
                  <v-chip
                    v-if="p.hasApiKey"
                    size="x-small"
                    color="success"
                    variant="tonal"
                    prepend-icon="mdi-key-variant"
                  >
                    {{ p.maskedApiKey }}
                  </v-chip>
                  <v-chip v-else size="x-small" color="warning" variant="tonal">
                    Not configured
                  </v-chip>
                </td>
                <td>
                  <div class="d-flex align-center ga-2">
                    <v-switch
                      :model-value="p.isActive"
                      color="primary"
                      density="compact"
                      hide-details
                      :disabled="saving"
                      @update:model-value="(val) => toggleProviderActive(p, Boolean(val))"
                    />
                    <StatusChip :status="p.isActive ? 'active' : 'inactive'" size="x-small" />
                  </div>
                </td>
                <td class="text-right">
                  <v-btn
                    size="small"
                    variant="text"
                    prepend-icon="mdi-key-change"
                    @click="openEditProvider(p)"
                  >
                    Configure Key
                  </v-btn>
                </td>
              </tr>
              <tr v-if="!loading && !providers.length">
                <td colspan="4" class="text-center text-medium-emphasis py-4">
                  No providers configured yet.
                </td>
              </tr>
            </tbody>
          </v-table>
        </v-card>

        <v-card class="pa-4">
          <h2 class="text-subtitle-1 font-weight-semibold mb-3">Models</h2>
          <v-table density="comfortable">
            <thead>
              <tr>
                <th>Model</th>
                <th>Provider</th>
                <th>Capability</th>
                <th>Default</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="m in models" :key="m.id">
                <td class="font-weight-medium">{{ m.modelName }}</td>
                <td class="text-caption">{{ providerName(m.providerId) }}</td>
                <td>
                  <v-chip size="x-small" variant="outlined">{{ m.capability }}</v-chip>
                </td>
                <td>
                  <v-icon
                    v-if="m.isDefault"
                    icon="mdi-star"
                    color="warning"
                    size="18"
                  />
                </td>
              </tr>
              <tr v-if="!loading && !models.length">
                <td colspan="4" class="text-center text-medium-emphasis py-4">
                  No models configured yet.
                </td>
              </tr>
            </tbody>
          </v-table>
        </v-card>
      </v-col>

      <v-col cols="12" lg="5">
        <v-card class="pa-4">
          <h2 class="text-subtitle-1 font-weight-semibold mb-3">
            Retrieval &amp; Response Parameters
          </h2>
          <v-row>
            <v-col cols="12" sm="4">
              <v-text-field
                v-model.number="retrievalConfig.topK"
                label="Top-K Chunks"
                type="number"
              />
            </v-col>
            <v-col cols="12" sm="4">
              <v-text-field
                v-model.number="retrievalConfig.similarityThreshold"
                label="Min Similarity"
                type="number"
                step="0.05"
              />
            </v-col>
            <v-col cols="12" sm="4">
              <v-text-field
                v-model.number="retrievalConfig.maxResponseTokens"
                label="Max Response Tokens"
                type="number"
              />
            </v-col>
          </v-row>
          <v-textarea
            v-model="retrievalConfig.systemPrompt"
            label="Groundedness System Prompt"
            rows="4"
            class="mb-3"
          />
          <div class="d-flex justify-end">
            <v-btn color="primary" variant="flat" :loading="saving" @click="saveRetrievalConfig">
              Save Retrieval Settings
            </v-btn>
          </div>
        </v-card>
      </v-col>
    </v-row>

    <!-- Add / Configure Provider Dialog -->
    <v-dialog v-model="providerDialog" max-width="500">
      <v-card class="pa-4">
        <v-card-title class="text-h6 font-weight-semibold">
          {{ providerForm.id ? `Configure ${providerForm.name}` : 'Add AI Provider' }}
        </v-card-title>
        <v-card-text class="pt-3">
          <v-text-field v-model="providerForm.name" label="Display Name" class="mb-3" />
          <v-select
            v-model="providerForm.providerType"
            label="Provider Type"
            :items="[
              { title: 'OpenAI', value: 'openai' },
              { title: 'Google Gemini', value: 'google' },
              { title: 'Anthropic Claude', value: 'anthropic' },
              { title: 'Custom / OpenAI-Compatible', value: 'custom' },
              { title: 'Mock (Development)', value: 'mock' },
            ]"
            class="mb-3"
            @update:model-value="onProviderTypeChange"
          />
          <v-text-field
            v-model="providerForm.baseUrl"
            label="API Base URL"
            class="mb-3"
          />
          <v-text-field
            v-model="providerForm.apiKey"
            :type="showApiKey ? 'text' : 'password'"
            :label="providerForm.hasApiKey ? `New API Key (current: ${providerForm.maskedApiKey})` : 'API Key'"
            :placeholder="providerForm.hasApiKey ? 'Leave blank to keep existing key' : 'Paste API key...'"
            :append-inner-icon="showApiKey ? 'mdi-eye-off' : 'mdi-eye'"
            class="mb-2"
            @click:append-inner="showApiKey = !showApiKey"
          />
          <v-checkbox
            v-if="providerForm.hasApiKey"
            v-model="providerForm.clearApiKey"
            label="Remove saved API key"
            color="error"
            density="compact"
            hide-details
            class="mb-2"
          />
          <v-switch
            v-model="providerForm.isActive"
            label="Enable this provider"
            color="primary"
            hide-details
          />
        </v-card-text>
        <v-card-actions class="justify-end ga-2">
          <v-btn variant="text" @click="providerDialog = false">Cancel</v-btn>
          <v-btn color="primary" variant="flat" :loading="saving" @click="saveProvider">Save</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Add Model Dialog -->
    <v-dialog v-model="modelDialog" max-width="460">
      <v-card class="pa-4">
        <v-card-title class="text-h6 font-weight-semibold">Add AI Model</v-card-title>
        <v-card-text class="pt-3">
          <v-select
            v-model="modelForm.providerId"
            label="Provider"
            :items="providers.map((p) => ({ title: p.name, value: p.id }))"
            class="mb-3"
          />
          <v-text-field
            v-model="modelForm.modelName"
            label="Model ID (e.g. gpt-4o-mini, gemini-3.5-flash-lite, claude-3-7-sonnet-latest)"
            class="mb-3"
          />
          <v-select
            v-model="modelForm.capability"
            label="Capability"
            :items="[
              { title: 'Chat', value: 'chat' },
              { title: 'Embedding', value: 'embedding' },
              { title: 'Rerank', value: 'rerank' },
              { title: 'OCR', value: 'ocr' },
            ]"
            class="mb-3"
          />
          <v-text-field
            v-if="modelForm.capability === 'embedding'"
            v-model.number="modelForm.dimensions"
            label="Embedding Dimensions"
            type="number"
            class="mb-2"
          />
          <v-checkbox v-model="modelForm.isDefault" label="Set as default for capability" hide-details />
        </v-card-text>
        <v-card-actions class="justify-end ga-2">
          <v-btn variant="text" @click="modelDialog = false">Cancel</v-btn>
          <v-btn color="primary" variant="flat" :loading="saving" @click="saveModel">Save</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>
