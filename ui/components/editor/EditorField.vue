<template>
  <component :is="tag">
    <slot />
  </component>
</template>

<script>
import { inject, onBeforeUnmount, onMounted } from 'vue';
import { EDITOR_FORM_KEY } from '../../utils/editor-form.js';

export default {
  props: {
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
  },
  setup(properties) {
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
  },
};
</script>
