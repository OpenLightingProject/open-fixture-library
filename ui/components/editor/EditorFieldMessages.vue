<template>
  <div v-if="isShown" class="error-message">
    <slot :name="error" :error="error">
      {{ error }}
    </slot>
  </div>
</template>

<script setup>
import { computed, inject } from 'vue';
import { EDITOR_FORM_KEY } from '../../utils/editor-form.js';

const properties = defineProps({
  name: {
    type: String,
    required: true,
  },
  show: {
    type: String,
    default: '',
  },
});

const form = inject(EDITOR_FORM_KEY, null);
const error = computed(() => form?.state.errors[properties.name]);
const isShown = computed(() => {
  return Boolean(error.value)
    && (Boolean(form?.state.touched[properties.name]) || Boolean(form?.state.submitted))
    && (properties.show !== '$submitted' || Boolean(form?.state.submitted));
});
</script>
