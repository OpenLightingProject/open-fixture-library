<template>
  <component
    :is="validationWrapper"
    v-if="editorForm || formstate"
    v-bind="validationWrapperProps"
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

  </component>

  <label v-else>
    <LabeledValue>
      <template #label>
        <template v-if="label">{{ label }}</template>
        <slot name="label" />
      </template>

      <slot />
      <div v-if="hint" class="hint">{{ hint }}</div>
    </LabeledValue>
  </label>
</template>

<script>
import { anyProp, arrayProp, booleanProp, objectProp, stringProp } from 'vue-ts-types';
import { EDITOR_FORM_KEY } from '../utils/editor-form.js';
import EditorField from './editor/EditorField.vue';
import LabeledValue from './LabeledValue.vue';

export default {
  components: {
    EditorField,
    LabeledValue,
  },
  inject: {
    editorForm: { from: EDITOR_FORM_KEY, default: null },
  },
  props: {
    /** The internal name of the input field, used for state tracking. */
    name: stringProp().optional, // TODO: make this required
    /** The visible label text for the input. */
    label: stringProp().optional,
    /** Helper text displayed below the input. */
    hint: stringProp().optional,
    /** The validation state object from the parent form. */
    formstate: objectProp().optional, // TODO: make this required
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
  },
  computed: {
    validationWrapper() {
      return this.editorForm ? 'EditorField' : 'Validate';
    },
    validationWrapperProps() {
      if (this.editorForm) {
        return {
          name: this.name,
          value: this.fieldValue,
          rules: this.fieldRules,
          custom: this.customValidators,
        };
      }

      return {
        state: this.formstate,
        custom: this.customValidators,
      };
    },
    /**
     * Retrieves the specific state object for this field from the global formstate.
     * Handles nested fields and prevents access errors if formstate is not yet initialized.
     * @returns {object|null} The field's state object or null if not found.
     */
    fieldState() {
      if (this.editorForm) {
        const state = this.editorForm.state;
        let errorFieldName = this.name;
        let error = state.errors[errorFieldName];
        let isTouched = Boolean(state.touched[errorFieldName]);

        if (!error && this.name) {
          const subField = state.fields.find((field) => field.name !== this.name
            && field.name.startsWith(this.name)
            && state.errors[field.name]
            && (state.touched[field.name] || state.submitted));

          if (subField) {
            errorFieldName = subField.name;
            error = state.errors[errorFieldName];
            isTouched = Boolean(state.touched[errorFieldName]);
          }
        }

        return {
          $attrs: state.ruleAttributes[errorFieldName] ?? {},
          $error: error ? { [error]: true } : {},
          $submitted: state.submitted,
          $touched: isTouched,
          $valid: !error,
        };
      }

      if (!this.formstate) {
        return null;
      }

      if (this.formstate.$error[this.name]) {
        return this.formstate[this.name];
      }

      const subFieldNames = Object.keys(this.formstate).filter(
        (subFieldName) => subFieldName.startsWith(this.name),
      );

      for (const subFieldName of subFieldNames) {
        if (!this.formstate.$error[subFieldName]) {
          continue;
        }

        const fieldState = this.formstate[subFieldName];

        if (fieldState.$touched || fieldState.$submitted) {
          return fieldState;
        }
      }

      return {};
    },
    fieldErrors() {
      return !('$valid' in this.fieldState) || this.fieldState.$valid ? {} : this.fieldState.$error;
    },
    isSelectField() {
      return this.name === 'manufacturerKey' || this.name === 'plugin' || /^capability.*?-(?:type|shutterEffect|color|effectPreset|fogType)$/.test(this.name);
    },
  },
};
</script>
