<template>
  <span class="range">
    <EditorField :value="start" tag="span">
      <PropertyInputNumber
        ref="firstInput"
        v-model="start"
        :name="`${name}-start`"
        :schema-property="schemaProperty.items"
        :minimum="rangeMin"
        :maximum="end === `invalid` ? rangeMax : end"
        :required="required || rangeIncomplete"
        :hint="startHint"
        lazy
        @focus="onFocus($event)"
        @blur="onBlur($event)" />
    </EditorField>
    …
    <EditorField :value="end" tag="span">
      <PropertyInputNumber
        v-model="end"
        :name="`${name}-end`"
        :schema-property="schemaProperty.items"
        :minimum="start === `invalid` ? rangeMin : start"
        :maximum="rangeMax"
        :required="required || rangeIncomplete"
        :hint="endHint"
        lazy
        @focus="onFocus($event)"
        @blur="onBlur($event)" />
    </EditorField>
    {{ unit }}
  </span>
</template>

<script>
import { arrayProp, booleanProp, numberProp, objectProp, stringProp } from 'vue-ts-types';
import EditorField from './editor/EditorField.vue';
import PropertyInputNumber from './PropertyInputNumber.vue';

export default {
  components: {
    EditorField,
    PropertyInputNumber,
  },
  model: {
    prop: 'model-value',
    event: 'update:model-value',
  },
  props: {
    modelValue: arrayProp().withDefault(null),
    name: stringProp().required,
    startHint: stringProp().withDefault('start'),
    endHint: stringProp().withDefault('end'),
    rangeMin: numberProp().optional,
    rangeMax: numberProp().optional,
    schemaProperty: objectProp().required,
    unit: stringProp().optional,
    required: booleanProp().withDefault(false),
    formstate: objectProp().required,
  },
  emits: {
    'update:model-value': (range) => true,
    'start-updated': () => true,
    'end-updated': () => true,
    'focus': () => true,
    'blur': () => true,
    'vf:validate': (validationData) => true,
  },
  data() {
    return {
      validationData: {
        'complete-range': '',
        'valid-range': '',
      },
    };
  },
  computed: {
    start: {
      get() {
        return this.modelValue ? this.modelValue[0] : null;
      },
      set(startInput) {
        this.$emit('update:model-value', getRange(startInput, this.end));
        this.$emit('start-updated');
      },
    },
    end: {
      get() {
        return this.modelValue ? this.modelValue[1] : null;
      },
      set(endInput) {
        this.$emit('update:model-value', getRange(this.start, endInput));
        this.$emit('end-updated');
      },
    },
    rangeIncomplete() {
      return this.modelValue && (this.start === null || this.end === null);
    },
  },
  mounted() {
    this.$emit('vf:validate', this.validationData);
  },
  methods: {
    /** @public */
    focus() {
      this.$refs.firstInput.focus();
    },
    onFocus(event) {
      this.$emit('focus');
    },
    onBlur(event) {
      if (!(event.target && event.relatedTarget) || event.target.closest('.range') !== event.relatedTarget.closest('.range')) {
        this.$emit('blur');
      }
    },
  },
};

/**
 * @param {number | null} start - Start value of the range or null.
 * @param {number | null} end - End value of the range or null.
 * @returns {[number, number] | null} Range array with the inputs or null if both inputs were null.
 */
function getRange(start, end) {
  return start === null && end === null ? null : [start, end];
}
</script>
