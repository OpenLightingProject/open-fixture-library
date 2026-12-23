<template>
  <component :is="tag">
    <slot />
  </component>
</template>

<script setup>
import { useEditorFormField } from '../../utils/editor-form.js';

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

useEditorFormField({
  name: properties.name,
  getValue: () => properties.value,
  getRules: () => properties.rules,
  getEntityData: () => properties.entityData,
});
</script>
