<script setup lang="ts">
defineProps<{
  modelValue: boolean;
  title: string;
  message: string;
  confirmText?: string;
  confirmColor?: string;
  loading?: boolean;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
  confirm: [];
}>();
</script>

<template>
  <v-dialog
    :model-value="modelValue"
    max-width="440"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <v-card class="pa-2">
      <v-card-title class="text-h6 font-weight-semibold">
        {{ title }}
      </v-card-title>
      <v-card-text class="text-body-2 text-medium-emphasis">
        {{ message }}
      </v-card-text>
      <v-card-actions class="justify-end gap-2 px-4 pb-3">
        <v-btn
          variant="text"
          :disabled="loading"
          @click="emit('update:modelValue', false)"
        >
          Cancel
        </v-btn>
        <v-btn
          :color="confirmColor ?? 'error'"
          variant="flat"
          :loading="loading"
          @click="emit('confirm')"
        >
          {{ confirmText ?? 'Confirm' }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
