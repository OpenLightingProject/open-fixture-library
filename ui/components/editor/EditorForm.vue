<template>
  <form novalidate v-bind="$attrs" @submit.prevent="onSubmit()">
    <slot />
  </form>
</template>

<script setup>
import { provide } from 'vue';
import { createEditorForm, EDITOR_FORM_KEY } from '../../utils/editor-form.js';

const emit = defineEmits(['submit']);

const editorForm = createEditorForm();
provide(EDITOR_FORM_KEY, editorForm);

/** Validates the form and forwards the result. */
function onSubmit() {
  emit('submit', editorForm.validateAll());
}

defineExpose({
  reset: () => editorForm.reset(),
  validateAll: () => editorForm.validateAll(),
});
</script>
