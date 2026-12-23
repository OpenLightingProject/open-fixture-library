<template>
  <form novalidate v-bind="$attrs" @submit.prevent="$emit('submit', $event)">
    <slot />
  </form>
</template>

<script>
import { provide } from 'vue';
import { createEditorForm, EDITOR_FORM_KEY } from '../../utils/editor-form.js';

export default {
  emits: ['submit'],
  setup() {
    provide(EDITOR_FORM_KEY, createEditorForm());
  },
};
</script>
