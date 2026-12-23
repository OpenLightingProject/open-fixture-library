import { reactive } from 'vue';
import { validationRules } from './validation-rules.js';

/**
 * Checks whether a value counts as empty for non-required validators.
 * @param {unknown} value - The value to check.
 * @returns {boolean} Whether the value is empty.
 */
function isEmptyValue(value) {
  return ['', null, undefined].includes(value);
}

/** Validators for the constraints that come from the fixture schema. */
const builtInRules = {
  required: (value) => !isEmptyValue(value) && (!Array.isArray(value) || value.length > 0),
  number: (value) => !Number.isNaN(Number(value)),
  pattern: (value, pattern) => new RegExp(`^${pattern}$`).test(value),
  minlength: (value, minimum) => value.length >= Number(minimum),
  maxlength: (value, maximum) => value.length <= Number(maximum),
  min: (value, minimum) => Number(value) >= Number(minimum),
  max: (value, maximum) => Number(value) <= Number(maximum),
};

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
 * Validates a value against a Standard Schema (https://standardschema.dev).
 * @param {object} schema - A schema implementing the `~standard` interface.
 * @param {unknown} value - The value to validate.
 * @returns {Promise<{ path: (string | number)[], message: string }[]>} The issues, empty when valid.
 */
export async function validateStandardSchema(schema, value) {
  const result = await schema['~standard'].validate(value);

  if (result.issues) {
    return result.issues.map((issue) => ({
      path: issue.path?.map((segment) => (typeof segment === 'object' ? segment.key : segment)) ?? [],
      message: issue.message,
    }));
  }

  return [];
}

/**
 * Creates the reactive state for one editor form.
 * Fields register themselves; the form validates and tracks errors by field name.
 * @returns {object} The form API.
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
        form.fields = form.fields.filter((registered) => registered !== field);
        validateField(field.name);
      };
    },

    validateField,

    /**
     * Validates all fields.
     * @returns {boolean} Whether the form is valid.
     */
    validateAll() {
      form.submitted = true;
      return form.fields.every((field) => validateField(field.name) === true);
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
