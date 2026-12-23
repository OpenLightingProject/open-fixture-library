<template>
  <component
    :is="tag"
    :class="{ 'field-invalid': isInvalid }"
    @focusout="markTouched()">
    <slot />
  </component>
</template>

<script setup>
import { computed } from 'vue';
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

const { form, markTouched } = useEditorFormField({
  name: properties.name,
  getValue: () => properties.value,
  getRules: () => properties.rules,
  getEntityData: () => properties.entityData,
});

const isInvalid = computed(() => Boolean(form?.state.errors[properties.name]));
</script>
