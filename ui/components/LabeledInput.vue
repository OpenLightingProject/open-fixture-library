<template>
  <EditorField
    :name="name"
    :value="fieldValue"
    :rules="fieldRules"
    :custom="customValidators"
    :tag="multipleInputs ? 'div' : 'label'">

    <LabeledValue :name="name">
      <template #label>
        <template v-if="label">{{ label }}</template>
        <slot name="label" />
      </template>

      <slot />

      <div
        v-show="fieldState.$touched || fieldState.$submitted"
        class="error-message">
        <div v-if="isSelectField && fieldErrors.required">Please select a value.</div>
        <div v-else-if="fieldErrors.required">Please fill out this field.</div>

        <!-- custom validators -->
        <div v-else-if="fieldErrors[`complete-range`]">Please fill out both start and end of the range.</div>
        <div v-else-if="fieldErrors[`valid-range`]">The start value of a range must not be greater than its end.</div>
        <div v-else-if="fieldErrors[`categories-not-empty`]">Please select at least one category.</div>
        <div v-else-if="fieldErrors[`complete-dimensions`]">Please fill out all dimensions.</div>
        <div v-else-if="fieldErrors[`start-with-uppercase-or-number`]">Please start with an uppercase letter or a number.</div>
        <div v-else-if="fieldErrors[`no-manufacturer-name`]">Don't include the manufacturer name.</div>
        <div v-else-if="fieldErrors[`no-mode-name`]">Don't include the word "mode", it is appended automatically.</div>
        <div v-else-if="fieldErrors[`no-fine-channel-name`]">Don't create fine channels manually, set the channel resolution below instead.</div>
        <div v-else-if="fieldErrors[`entity-complete`]">Please fill out this field.</div>
        <div v-else-if="fieldErrors[`entities-have-same-units`]">Please use the same unit or select a keyword for both entities.</div>
        <div v-else-if="fieldErrors[`valid-color-hex-list`]">Please enter a list of #rrggbb (red, green, blue) hex codes.</div>
        <div v-else-if="fieldErrors[`max-file-size`]">The file size must be less or equal to {{ fieldState.$attrs[`max-file-size`] }}.</div>
        <div v-else-if="fieldErrors[`animation-gobo-end-without-start`]">AnimationGoboEnd slots must only be used directly after AnimationGoboStart slots.</div>
        <div v-else-if="fieldErrors[`must-be-animation-gobo-end`]">An AnimationGoboEnd slot must be used directly after an AnimationGoboStart slot.</div>

        <!-- general validators -->
        <div v-else-if="fieldErrors.number">Please enter a number.</div>
        <div v-else-if="fieldErrors[`data-exclusive-minimum`]">Please enter a value greater than {{ fieldState.$attrs[`data-exclusive-minimum`] }}.</div>
        <div v-else-if="fieldErrors.min ">Please enter a value greater or equal to {{ fieldState.$attrs.min }}.</div>
        <div v-else-if="fieldErrors[`data-exclusive-maximum`]">Please enter a value less than {{ fieldState.$attrs[`data-exclusive-maximum`] }}.</div>
        <div v-else-if="fieldErrors.max ">Please enter a value less or equal to {{ fieldState.$attrs.max }}.</div>
        <div v-else-if="fieldErrors.step && Number(fieldState.$attrs.step) === 1">Please enter a whole number.</div>
        <div v-else-if="fieldErrors.step">Please enter a multiple of {{ fieldState.$attrs.step }}.</div>
        <div v-else-if="fieldErrors.email">Please enter an email address.</div>
        <div v-else-if="fieldErrors.url">Please enter a URL.</div>
        <div v-else-if="fieldErrors.pattern">
          Has to match pattern<span v-if="fieldState.$attrs.title">: {{ fieldState.$attrs.title }}</span>.
        </div>
      </div>

      <div v-if="hint" class="hint">{{ hint }}</div>

    </LabeledValue>

  </EditorField>

</template>

<script setup>
import { computed, inject } from 'vue';
import { anyProp, arrayProp, booleanProp, objectProp, stringProp } from 'vue-ts-types';
import { EDITOR_FORM_KEY } from '../utils/editor-form.js';
import EditorField from './editor/EditorField.vue';
import LabeledValue from './LabeledValue.vue';

const properties = defineProps({
  /** The internal name of the input field, used for state tracking. */
  name: stringProp().optional, // TODO: make this required
  /** The visible label text for the input. */
  label: stringProp().optional,
  /** Helper text displayed below the input. */
  hint: stringProp().optional,
  /** Object containing custom validation functions. */
  customValidators: objectProp().optional,
  /**
   * Whether this component wraps multiple inputs.
   * If true, renders a `div` instead of a `label` to avoid browser issues (e.g., Safari).
   */
  multipleInputs: booleanProp().withDefault(false),
  /** The value registered with the editor form, if it is used. */
  fieldValue: anyProp(),
  /** The rules registered with the editor form, if it is used. */
  fieldRules: arrayProp().withDefault(() => []),
});

const editorForm = inject(EDITOR_FORM_KEY, null);

const fieldState = computed(() => {
  const state = editorForm?.state;
  let errorFieldName = properties.name;
  let error = state?.errors[errorFieldName];
  let isTouched = Boolean(state?.touched[errorFieldName]);

  if (!error && properties.name && state) {
    const subField = state.fields.find((field) => field.name !== properties.name
      && field.name.startsWith(properties.name)
      && state.errors[field.name]
      && (state.touched[field.name] || state.submitted));

    if (subField) {
      errorFieldName = subField.name;
      error = state.errors[errorFieldName];
      isTouched = Boolean(state.touched[errorFieldName]);
    }
  }

  return {
    $attrs: state?.ruleAttributes[errorFieldName] ?? {},
    $error: error ? { [error]: true } : {},
    $submitted: Boolean(state?.submitted),
    $touched: isTouched,
    $valid: !error,
  };
});

const fieldErrors = computed(() => {
  return !('$valid' in fieldState.value) || fieldState.value.$valid ? {} : fieldState.value.$error;
});

const isSelectField = computed(() => {
  return properties.name === 'manufacturerKey' || properties.name === 'plugin' || /^capability.*?-(?:type|shutterEffect|color|effectPreset|fogType)$/.test(properties.name);
});
</script>
