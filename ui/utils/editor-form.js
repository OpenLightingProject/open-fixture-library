import { reactive } from 'vue';
import { builtInRules, isEmptyValue, validationRules } from './validation-rules.js';

/**
 * Runs a field's validators and returns the first failing rule name.
 * @param {object} field - The registered field.
 * @returns {string | true} True when valid, otherwise the failing rule name.
 */
export function evaluateField(field) {
  const value = field.getValue();
  const entity = field.getEntityData?.();

  for (const rule of field.getRules()) {
    if (!rule.allowEmpty && rule.name !== 'required' && isEmptyValue(value)) {
      continue;
    }

    if (rule.run) {
      if (!rule.run()) {
        return rule.name;
      }
      continue;
    }

    const validator = builtInRules[rule.name] ?? validationRules[rule.name];
    if (!validator) {
      continue;
    }

    // The existing rules read entity data from a Vue 2 vnode; keep that
    // contract until the vue-form swap removes it.
    if (validator(value, rule.params, { componentInstance: entity }) !== true) {
      return rule.name;
    }
  }

  return true;
}

/**
 * @typedef {object} EditorFormApi
 * @property {object} state - The reactive form state.
 * @property {function(object): function(): void} registerField - Registers a field and returns its unregister function.
 * @property {function(string): (string|true)} validateField - Validates one field, returning true or the failing rule name.
 * @property {function(): boolean} validateAll - Validates all fields.
 * @property {function(): void} reset - Resets the form state.
 * @property {function(string): void} markTouched - Marks a field as touched.
 */

/**
 * Creates the reactive state for one editor form.
 * Fields register themselves; the form validates and tracks errors by field name.
 * @returns {EditorFormApi} The form API.
 */
export function createEditorForm() {
  const form = reactive({
    fields: [],
    errors: {},
    touched: {},
    submitted: false,
  });

  /**
   * Validates a single field and stores its error.
   * @param {string} name - The field name.
   * @returns {string | true} True when valid, otherwise the failing rule name.
   */
  function validateField(name) {
    const field = form.fields.find((registered) => registered.name === name);
    if (!field) {
      return true;
    }

    const result = evaluateField(field);
    const errors = { ...form.errors };

    if (result === true) {
      delete errors[name];
    }
    else {
      errors[name] = result;
    }

    form.errors = errors;
    return result;
  }

  return {
    state: form,

    /**
     * Registers a field and returns its unregister function.
     * @param {object} field - The field definition.
     * @returns {function(): void} Unregisters the field.
     */
    registerField(field) {
      form.fields.push(field);

      return () => {
        const index = form.fields.indexOf(field);
        if (index !== -1) {
          form.fields.splice(index, 1);
        }

        if (form.fields.some((registered) => registered.name === field.name)) {
          validateField(field.name);
          return;
        }

        const errors = { ...form.errors };
        delete errors[field.name];
        form.errors = errors;

        const touched = { ...form.touched };
        delete touched[field.name];
        form.touched = touched;
      };
    },

    validateField,

    /**
     * Validates all fields.
     * @returns {boolean} Whether the form is valid.
     */
    validateAll() {
      form.submitted = true;
      const results = form.fields.map((field) => validateField(field.name));
      return results.every((result) => result === true);
    },

    /** Resets the form state. */
    reset() {
      form.errors = {};
      form.touched = {};
      form.submitted = false;
    },

    /**
     * Marks a field as touched.
     * @param {string} name - The field name.
     */
    markTouched(name) {
      form.touched = { ...form.touched, [name]: true };
    },
  };
}
