<template>
  <form novalidate v-bind="$attrs" @submit.prevent="$emit('submit', $event)">
    <slot />
  </form>
</template>

<script setup>
import { provide } from 'vue';
import { createEditorForm, EDITOR_FORM_KEY } from '../../utils/editor-form.js';

defineEmits(['submit']);

provide(EDITOR_FORM_KEY, createEditorForm());
</script>
