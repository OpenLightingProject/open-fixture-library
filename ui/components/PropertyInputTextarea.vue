<template>
  <textarea
    v-model.trim="localValue"
    :required="required"
    :placeholder="hint"
    :minlength="schemaProperty.minLength"
    :maxlength="schemaProperty.maxLength"
    @input="update()" />
</template>

<script>
import { anyProp, booleanProp, objectProp, stringProp } from 'vue-ts-types';

export default {
  props: {
    schemaProperty: objectProp().required,
    required: booleanProp().withDefault(false),
    hint: stringProp().optional,
    value: anyProp().required,
  },
  emits: {
    input: (value) => true,
  },
  data() {
    return {
      localValue: '',
    };
  },
  watch: {
    value: {
      handler(newValue) {
        this.localValue = newValue ? String(newValue) : '';
      },
      immediate: true,
    },
  },
  methods: {
    /** @public */
    focus() {
      this.$el.focus();
    },
    update() {
      this.$emit('input', this.localValue);
    },
  },
};
</script>
