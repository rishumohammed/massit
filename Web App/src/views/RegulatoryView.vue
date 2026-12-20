<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { adminApi } from '@/api/admin';
import { extractApiError } from '@/api/client';
import { useUiStore } from '@/stores/ui';
import type {
  AmendmentOperation,
  Document,
  InstrumentRelationship,
  RegulatoryInstrument,
  RegulatorySeries,
  RelationshipType,
  TimelineEntry,
} from '@/types/domain';
import StatusChip from '@/components/StatusChip.vue';

const uiStore = useUiStore();
const activeTab = ref<'timeline' | 'amendments' | 'special-orders' | 'relationships'>('timeline');
const loading = ref(false);
const saving = ref(false);

const seriesList = ref<RegulatorySeries[]>([]);
const selectedSeriesId = ref<string | null>(null);
const asOfDate = ref<string>(new Date().toISOString().slice(0, 10));
const timeline = ref<TimelineEntry[]>([]);

const documents = ref<Document[]>([]);
const amendments = ref<RegulatoryInstrument[]>([]);
const specialOrders = ref<RegulatoryInstrument[]>([]);
const relationships = ref<InstrumentRelationship[]>([]);

// Series Dialog
const seriesDialog = ref(false);
const seriesForm = ref({ name: '', code: '', jurisdiction: '', description: '' });

// Amendment Dialog
const amendmentDialog = ref(false);
const amendmentForm = ref({
  seriesId: null as string | null,
  documentId: '',
  targetInstrumentId: '',
  title: '',
  referenceNumber: '',
  issuingAuthority: '',
  publicationDate: '',
  effectiveFrom: '',
  effectiveTo: '',
  applicabilityNotes: '',
  operation: 'modify_value' as AmendmentOperation,
  sectionRef: '',
  clauseRef: '',
  summary: '',
});

// Special Order Dialog
const specialOrderDialog = ref(false);
const specialOrderForm = ref({
  seriesId: null as string | null,
  documentId: '',
  title: '',
  referenceNumber: '',
  issuingAuthority: '',
  publicationDate: '',
  effectiveFrom: '',
  effectiveTo: '',
  jurisdiction: '',
  applicabilityNotes: '',
  targetInstrumentIds: [] as string[],
});

// Relationship Dialog
const relDialog = ref(false);
const relForm = ref({
  sourceInstrumentId: '',
  targetInstrumentId: '',
  relationshipType: 'supersedes' as RelationshipType,
  description: '',
  effectiveFrom: '',
});

const allInstruments = () => [...amendments.value, ...specialOrders.value];

async function loadAll() {
  loading.value = true;
  try {
    const [ser, docs, amends, orders, rels] = await Promise.all([
      adminApi.listSeries(),
      adminApi.listDocuments(),
      adminApi.listAmendments(),
      adminApi.listSpecialOrders(),
      adminApi.listRelationships(),
    ]);
    seriesList.value = ser;
    documents.value = docs;
    amendments.value = amends;
    specialOrders.value = orders;
    relationships.value = rels;

    if (!selectedSeriesId.value && ser.length > 0) {
      selectedSeriesId.value = ser[0].id;
    }
    if (selectedSeriesId.value) {
      await loadTimeline();
    }
  } catch (err) {
    uiStore.notify(extractApiError(err), 'error');
  } finally {
    loading.value = false;
  }
}

async function loadTimeline() {
  if (!selectedSeriesId.value) {
    timeline.value = [];
    return;
  }
  try {
    timeline.value = await adminApi.getSeriesTimeline(
      selectedSeriesId.value,
      asOfDate.value || undefined,
    );
  } catch (err) {
    uiStore.notify(extractApiError(err), 'error');
  }
}

async function createSeries() {
  saving.value = true;
  try {
    const created = await adminApi.createSeries({
      name: seriesForm.value.name,
      code: seriesForm.value.code,
      jurisdiction: seriesForm.value.jurisdiction || null,
      description: seriesForm.value.description || null,
    });
    uiStore.notify('Regulatory series created', 'success');
    seriesDialog.value = false;
    seriesForm.value = { name: '', code: '', jurisdiction: '', description: '' };
    selectedSeriesId.value = created.id;
    await loadAll();
  } catch (err) {
    uiStore.notify(extractApiError(err), 'error');
  } finally {
    saving.value = false;
  }
}

async function createAmendment() {
  saving.value = true;
  try {
    await adminApi.createAmendment({
      seriesId: amendmentForm.value.seriesId,
      documentId: amendmentForm.value.documentId,
      targetInstrumentId: amendmentForm.value.targetInstrumentId,
      title: amendmentForm.value.title,
      referenceNumber: amendmentForm.value.referenceNumber || null,
      issuingAuthority: amendmentForm.value.issuingAuthority || null,
      publicationDate: amendmentForm.value.publicationDate || null,
      effectiveFrom: amendmentForm.value.effectiveFrom || null,
      effectiveTo: amendmentForm.value.effectiveTo || null,
      applicabilityNotes: amendmentForm.value.applicabilityNotes || null,
      affectedProvisions: amendmentForm.value.sectionRef || amendmentForm.value.summary
        ? [
            {
              sectionRef: amendmentForm.value.sectionRef || null,
              clauseRef: amendmentForm.value.clauseRef || null,
              operation: amendmentForm.value.operation,
              summary: amendmentForm.value.summary || null,
            },
          ]
        : [],
    });
    uiStore.notify('Amendment created & linked', 'success');
    amendmentDialog.value = false;
    await loadAll();
  } catch (err) {
    uiStore.notify(extractApiError(err), 'error');
  } finally {
    saving.value = false;
  }
}

async function createSpecialOrder() {
  saving.value = true;
  try {
    await adminApi.createSpecialOrder({
      seriesId: specialOrderForm.value.seriesId,
      documentId: specialOrderForm.value.documentId,
      title: specialOrderForm.value.title,
      referenceNumber: specialOrderForm.value.referenceNumber || null,
      issuingAuthority: specialOrderForm.value.issuingAuthority || null,
      publicationDate: specialOrderForm.value.publicationDate || null,
      effectiveFrom: specialOrderForm.value.effectiveFrom || null,
      effectiveTo: specialOrderForm.value.effectiveTo || null,
      jurisdiction: specialOrderForm.value.jurisdiction || null,
      applicabilityNotes: specialOrderForm.value.applicabilityNotes || null,
      targetInstrumentIds: specialOrderForm.value.targetInstrumentIds,
    });
    uiStore.notify('Special order created', 'success');
    specialOrderDialog.value = false;
    await loadAll();
  } catch (err) {
    uiStore.notify(extractApiError(err), 'error');
  } finally {
    saving.value = false;
  }
}

async function createRelationship() {
  saving.value = true;
  try {
    await adminApi.createRelationship({
      sourceInstrumentId: relForm.value.sourceInstrumentId,
      targetInstrumentId: relForm.value.targetInstrumentId,
      relationshipType: relForm.value.relationshipType,
      description: relForm.value.description || null,
      effectiveFrom: relForm.value.effectiveFrom || null,
    });
    uiStore.notify('Relationship recorded', 'success');
    relDialog.value = false;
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
        <h1 class="text-h5 font-weight-bold">Regulatory Management</h1>
        <p class="text-body-2 text-medium-emphasis mb-0">
          Series hierarchy, amendments with affected provisions, special orders, and date-aware applicability
        </p>
      </div>
      <div class="d-flex flex-wrap ga-2">
        <v-btn variant="tonal" prepend-icon="mdi-plus" @click="seriesDialog = true">
          New Series
        </v-btn>
        <v-btn variant="tonal" prepend-icon="mdi-file-edit-outline" @click="amendmentDialog = true">
          New Amendment
        </v-btn>
        <v-btn color="primary" prepend-icon="mdi-gavel" @click="specialOrderDialog = true">
          New Special Order
        </v-btn>
      </div>
    </div>

    <v-tabs v-model="activeTab" color="primary" class="mb-4">
      <v-tab value="timeline">Series Timeline</v-tab>
      <v-tab value="amendments">Amendments ({{ amendments.length }})</v-tab>
      <v-tab value="special-orders">Special Orders ({{ specialOrders.length }})</v-tab>
      <v-tab value="relationships">Relationships ({{ relationships.length }})</v-tab>
    </v-tabs>

    <!-- Timeline Tab -->
    <v-card v-if="activeTab === 'timeline'" class="pa-4">
      <div class="d-flex flex-wrap ga-3 align-center mb-4">
        <v-select
          v-model="selectedSeriesId"
          label="Regulatory Series"
          :items="seriesList.map((s) => ({ title: `${s.name} (${s.code})`, value: s.id }))"
          hide-details
          style="max-width: 340px"
          @update:model-value="loadTimeline"
        />
        <v-text-field
          v-model="asOfDate"
          label="Applicability As-Of Date"
          type="date"
          hide-details
          style="max-width: 220px"
          @change="loadTimeline"
        />
        <v-btn variant="tonal" prepend-icon="mdi-calendar-search" @click="loadTimeline">
          Evaluate Date
        </v-btn>
      </div>

      <v-timeline v-if="timeline.length" density="compact" side="end">
        <v-timeline-item
          v-for="entry in timeline"
          :key="entry.instrument.id"
          :dot-color="entry.isEffectiveOnDate === false ? 'secondary' : 'primary'"
          size="small"
        >
          <v-card class="pa-3 mb-2">
            <div class="d-flex align-center justify-space-between flex-wrap ga-2 mb-1">
              <div class="font-weight-semibold">
                {{ entry.instrument.title }}
                <span class="text-caption text-medium-emphasis ml-2">
                  ({{ entry.instrument.instrumentType.replace(/_/g, ' ') }})
                </span>
              </div>
              <div class="d-flex ga-2">
                <v-chip
                  v-if="entry.isEffectiveOnDate !== undefined"
                  size="x-small"
                  :color="entry.isEffectiveOnDate ? 'success' : 'secondary'"
                  variant="tonal"
                >
                  {{ entry.isEffectiveOnDate ? 'Effective on date' : 'Not active on date' }}
                </v-chip>
                <StatusChip :status="entry.instrument.reviewStatus" size="x-small" />
              </div>
            </div>
            <div class="text-caption text-medium-emphasis">
              Ref: {{ entry.instrument.referenceNumber ?? '—' }} ·
              Published: {{ entry.instrument.publicationDate ?? '—' }} ·
              Effective: {{ entry.instrument.effectiveFrom ?? '—' }} → {{ entry.instrument.effectiveTo ?? 'Present' }}
            </div>
            <div v-if="entry.affectedProvisions.length" class="mt-2">
              <v-chip
                v-for="ap in entry.affectedProvisions"
                :key="ap.id"
                size="x-small"
                variant="outlined"
                class="mr-1 mb-1"
              >
                {{ ap.operation.replace(/_/g, ' ') }}: {{ ap.sectionRef || ap.clauseRef || 'General' }}
              </v-chip>
            </div>
          </v-card>
        </v-timeline-item>
      </v-timeline>
      <div v-else class="text-center text-medium-emphasis py-8">
        Select or create a regulatory series to inspect its chronological timeline.
      </div>
    </v-card>

    <!-- Amendments Tab -->
    <v-card v-else-if="activeTab === 'amendments'" class="pa-4">
      <v-table>
        <thead>
          <tr>
            <th>Title</th>
            <th>Reference</th>
            <th>Effective From</th>
            <th>Review Status</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="am in amendments" :key="am.id">
            <td class="font-weight-medium">{{ am.title }}</td>
            <td class="text-caption">{{ am.referenceNumber ?? '—' }}</td>
            <td class="text-caption">{{ am.effectiveFrom ?? '—' }}</td>
            <td><StatusChip :status="am.reviewStatus" size="x-small" /></td>
          </tr>
          <tr v-if="!amendments.length">
            <td colspan="4" class="text-center text-medium-emphasis py-6">
              No amendments recorded yet.
            </td>
          </tr>
        </tbody>
      </v-table>
    </v-card>

    <!-- Special Orders Tab -->
    <v-card v-else-if="activeTab === 'special-orders'" class="pa-4">
      <v-table>
        <thead>
          <tr>
            <th>Title</th>
            <th>Reference</th>
            <th>Jurisdiction</th>
            <th>Effective</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="so in specialOrders" :key="so.id">
            <td class="font-weight-medium">{{ so.title }}</td>
            <td class="text-caption">{{ so.referenceNumber ?? '—' }}</td>
            <td class="text-caption">{{ so.jurisdiction ?? 'All' }}</td>
            <td class="text-caption">{{ so.effectiveFrom ?? '—' }} → {{ so.effectiveTo ?? 'Present' }}</td>
            <td><StatusChip :status="so.reviewStatus" size="x-small" /></td>
          </tr>
          <tr v-if="!specialOrders.length">
            <td colspan="5" class="text-center text-medium-emphasis py-6">
              No special orders recorded yet.
            </td>
          </tr>
        </tbody>
      </v-table>
    </v-card>

    <!-- Relationships Tab -->
    <v-card v-else class="pa-4">
      <div class="d-flex justify-end mb-3">
        <v-btn size="small" color="primary" prepend-icon="mdi-link-plus" @click="relDialog = true">
          Add Relationship
        </v-btn>
      </div>
      <v-table>
        <thead>
          <tr>
            <th>Source Instrument</th>
            <th>Relationship</th>
            <th>Target Instrument</th>
            <th>Description</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="rel in relationships" :key="rel.id">
            <td class="text-caption">{{ rel.sourceInstrumentId }}</td>
            <td>
              <v-chip size="x-small" color="primary" variant="tonal">
                {{ rel.relationshipType.replace(/_/g, ' ') }}
              </v-chip>
            </td>
            <td class="text-caption">{{ rel.targetInstrumentId }}</td>
            <td class="text-body-2 text-medium-emphasis">{{ rel.description ?? '—' }}</td>
          </tr>
        </tbody>
      </v-table>
    </v-card>

    <!-- Create Series Dialog -->
    <v-dialog v-model="seriesDialog" max-width="460">
      <v-card class="pa-4">
        <v-card-title class="text-h6 font-weight-semibold">New Regulatory Series</v-card-title>
        <v-card-text class="pt-3">
          <v-text-field v-model="seriesForm.name" label="Series Name (e.g. KPBR)" class="mb-3" />
          <v-text-field v-model="seriesForm.code" label="Code (e.g. KPBR)" class="mb-3" />
          <v-text-field v-model="seriesForm.jurisdiction" label="Jurisdiction" class="mb-3" />
          <v-textarea v-model="seriesForm.description" label="Description" rows="2" />
        </v-card-text>
        <v-card-actions class="justify-end ga-2">
          <v-btn variant="text" @click="seriesDialog = false">Cancel</v-btn>
          <v-btn color="primary" variant="flat" :loading="saving" @click="createSeries">Create</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Create Amendment Dialog -->
    <v-dialog v-model="amendmentDialog" max-width="640">
      <v-card class="pa-4">
        <v-card-title class="text-h6 font-weight-semibold">Create Amendment</v-card-title>
        <v-card-text class="pt-3">
          <v-row>
            <v-col cols="12" sm="6">
              <v-select
                v-model="amendmentForm.seriesId"
                label="Regulatory Series"
                :items="seriesList.map((s) => ({ title: s.name, value: s.id }))"
                clearable
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-select
                v-model="amendmentForm.documentId"
                label="Source Document"
                :items="documents.map((d) => ({ title: d.title, value: d.id }))"
              />
            </v-col>
            <v-col cols="12">
              <v-text-field v-model="amendmentForm.title" label="Amendment Title" />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model="amendmentForm.targetInstrumentId"
                label="Target Instrument ID"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field v-model="amendmentForm.referenceNumber" label="Reference Number" />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field v-model="amendmentForm.effectiveFrom" label="Effective From" type="date" />
            </v-col>
            <v-col cols="12" sm="6">
              <v-select
                v-model="amendmentForm.operation"
                label="Affected Provision Operation"
                :items="[
                  { title: 'Insert provision', value: 'insert_provision' },
                  { title: 'Replace provision', value: 'replace_provision' },
                  { title: 'Delete provision', value: 'delete_provision' },
                  { title: 'Modify value', value: 'modify_value' },
                  { title: 'Add exception', value: 'add_exception' },
                  { title: 'Clarify provision', value: 'clarify_provision' },
                ]"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field v-model="amendmentForm.sectionRef" label="Section / Rule Ref" />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field v-model="amendmentForm.clauseRef" label="Clause Ref" />
            </v-col>
            <v-col cols="12">
              <v-textarea v-model="amendmentForm.summary" label="Provision Change Summary" rows="2" />
            </v-col>
          </v-row>
        </v-card-text>
        <v-card-actions class="justify-end ga-2">
          <v-btn variant="text" @click="amendmentDialog = false">Cancel</v-btn>
          <v-btn color="primary" variant="flat" :loading="saving" @click="createAmendment">
            Save Amendment
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Create Special Order Dialog -->
    <v-dialog v-model="specialOrderDialog" max-width="600">
      <v-card class="pa-4">
        <v-card-title class="text-h6 font-weight-semibold">Create Special Order</v-card-title>
        <v-card-text class="pt-3">
          <v-select
            v-model="specialOrderForm.documentId"
            label="Source Document"
            :items="documents.map((d) => ({ title: d.title, value: d.id }))"
            class="mb-3"
          />
          <v-text-field v-model="specialOrderForm.title" label="Order Title" class="mb-3" />
          <v-row>
            <v-col cols="12" sm="6">
              <v-text-field v-model="specialOrderForm.referenceNumber" label="Reference Number" />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field v-model="specialOrderForm.jurisdiction" label="Jurisdiction" />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field v-model="specialOrderForm.effectiveFrom" label="Effective From" type="date" />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field v-model="specialOrderForm.effectiveTo" label="Effective To" type="date" />
            </v-col>
          </v-row>
          <v-textarea v-model="specialOrderForm.applicabilityNotes" label="Applicability Conditions" rows="2" />
        </v-card-text>
        <v-card-actions class="justify-end ga-2">
          <v-btn variant="text" @click="specialOrderDialog = false">Cancel</v-btn>
          <v-btn color="primary" variant="flat" :loading="saving" @click="createSpecialOrder">
            Create Order
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Create Relationship Dialog -->
    <v-dialog v-model="relDialog" max-width="480">
      <v-card class="pa-4">
        <v-card-title class="text-h6 font-weight-semibold">Link Instruments</v-card-title>
        <v-card-text class="pt-3">
          <v-select
            v-model="relForm.sourceInstrumentId"
            label="Source Instrument"
            :items="allInstruments().map((i) => ({ title: i.title, value: i.id }))"
            class="mb-3"
          />
          <v-select
            v-model="relForm.relationshipType"
            label="Relationship Type"
            :items="[
              { title: 'Amends', value: 'amends' },
              { title: 'Supersedes', value: 'supersedes' },
              { title: 'Superseded By', value: 'superseded_by' },
              { title: 'Applies To', value: 'applies_to' },
              { title: 'Clarifies', value: 'clarifies' },
              { title: 'Depends On', value: 'depends_on' },
            ]"
            class="mb-3"
          />
          <v-select
            v-model="relForm.targetInstrumentId"
            label="Target Instrument"
            :items="allInstruments().map((i) => ({ title: i.title, value: i.id }))"
            class="mb-3"
          />
          <v-textarea v-model="relForm.description" label="Notes" rows="2" />
        </v-card-text>
        <v-card-actions class="justify-end ga-2">
          <v-btn variant="text" @click="relDialog = false">Cancel</v-btn>
          <v-btn color="primary" variant="flat" :loading="saving" @click="createRelationship">
            Link
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>
