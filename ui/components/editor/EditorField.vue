<template>
  <component :is="tag">
    <slot />
  </component>
</template>

<script setup>
import { inject, onBeforeUnmount, onMounted } from 'vue';
import { EDITOR_FORM_KEY } from '../../utils/editor-form.js';

const properties = defineProps({
  name: {
    type: String,
    required: true,
  },
  value: {
    type: null,
    required: true,
  },
  rules: {
    type: Array,
    default: () => [],
  },
  entityData: {
    type: Object,
    default: undefined,
  },
  tag: {
    type: String,
    default: 'div',
  },
});

const editorForm = inject(EDITOR_FORM_KEY, null);
let unregister;

onMounted(() => {
  unregister = editorForm?.registerField({
    name: properties.name,
    getValue: () => properties.value,
    getRules: () => properties.rules,
    getEntityData: () => properties.entityData,
  });
});
onBeforeUnmount(() => unregister?.());
</script>
