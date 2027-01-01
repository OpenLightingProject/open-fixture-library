// @ts-check
import { inject, onBeforeUnmount, onMounted, reactive, watch } from 'vue';
import { getRule, isEmptyValue } from './validation-rules.js';

/** Injection key for the form API provided by EditorForm. */
export const EDITOR_FORM_KEY = Symbol('editor-form');

/**
 * A rule attached to a field.
 * @typedef {object} EditorFieldRule
 * @property {string} name - The registered rule name.
 * @property {unknown} [params] - The rule parameter.
 * @property {function(): boolean} [run] - Inline predicate for component rules.
 * @property {boolean} [allowEmpty] - Run even for empty values.
 */

/**
 * A field registered with the form.
 * @typedef {object} EditorField
 * @property {string} name - The field name.
 * @property {function(): unknown} getValue - Returns the current value.
 * @property {function(): EditorFieldRule[]} getRules - Returns the rules to evaluate.
 * @property {function(): object} [getEntityData] - Returns entity data for entity rules.
 */

/**
 * The reactive form state.
 * @typedef {object} EditorFormState
 * @property {EditorField[]} fields - The registered fields.
 * @property {Record<string, string>} errors - The failing rule per field name.
 * @property {Record<string, boolean>} touched - Which fields have been touched.
 * @property {Record<string, Record<string, unknown>>} ruleAttributes - The rule attributes per field name.
 * @property {boolean} submitted - Whether the form has been submitted.
 */

/**
 * @typedef {object} EditorFormApi
 * @property {EditorFormState} state - The reactive form state.
 * @property {function(EditorField): function(): void} registerField - Registers a field and returns its unregister function.
 * @property {function(string): (string|true)} validateField - Validates one field, returning true or the failing rule name.
 * @property {function(): boolean} validateAll - Validates all fields.
 * @property {function(): void} reset - Resets the form state.
 * @property {function(string): void} markTouched - Marks a field as touched.
 * @property {function(string, string): void} renameField - Moves the state of a field to a new name.
 */

/**
 * Runs a field's validators and returns the first failing rule name.
 * @param {EditorField} field - The registered field.
 * @param {EditorFieldRule[]} [rules] - The field rules to evaluate instead of fetching them.
 * @returns {string | true} True when valid, otherwise the failing rule name.
 */
export function evaluateField(field, rules) {
  const value = field.getValue();
  const entity = field.getEntityData?.();
  const fieldRules = rules ?? field.getRules();

  for (const rule of fieldRules) {
    if (rule.run) {
      if (!rule.allowEmpty && rule.name !== 'required' && isEmptyValue(value)) {
        continue;
      }

      if (!rule.run()) {
        return rule.name;
      }
      continue;
    }

    const validator = getRule(rule.name);
    if (!validator) {
      throw new Error(`Unknown validation rule "${rule.name}" on field "${field.name}"`);
    }

    if (!rule.allowEmpty && rule.name !== 'required' && isEmptyValue(value)) {
      continue;
    }

    if (validator(value, rule.params, { componentInstance: entity }) !== true) {
      return rule.name;
    }
  }

  return true;
}

/**
 * Creates the reactive state for one editor form.
 * Fields register themselves; the form validates and tracks errors by field name.
 * @returns {EditorFormApi} The form API.
 */
export function createEditorForm() {
  /** @type {EditorFormState} */
  const form = reactive({
    fields: [],
    errors: {},
    touched: {},
    ruleAttributes: {},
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

    const rules = field.getRules();
    const result = evaluateField(field, rules);
    const errors = { ...form.errors };

    if (result === true) {
      delete errors[name];
    }
    else {
      errors[name] = result;
    }

    form.errors = errors;
    form.ruleAttributes = {
      ...form.ruleAttributes,
      [name]: Object.fromEntries(rules.map((rule) => [rule.name, rule.params])),
    };
    return result;
  }

  return {
    state: form,

    /**
     * Registers a field and returns its unregister function.
     * @param {EditorField} field - The field definition.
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

        const ruleAttributes = { ...form.ruleAttributes };
        delete ruleAttributes[field.name];
        form.ruleAttributes = ruleAttributes;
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
      form.ruleAttributes = {};
      form.submitted = false;
    },

    /**
     * Marks a field as touched.
     * @param {string} name - The field name.
     */
    markTouched(name) {
      form.touched = { ...form.touched, [name]: true };
    },

    /**
     * Moves the state of a field when its name changes.
     * @param {string} oldName - The previous field name.
     * @param {string} newName - The new field name.
     */
    renameField(oldName, newName) {
      if (oldName === newName) {
        return;
      }

      const errors = { ...form.errors };
      const hasError = oldName in errors;
      delete errors[oldName];
      form.errors = errors;

      const touched = { ...form.touched };
      const wasTouched = oldName in touched;
      delete touched[oldName];
      if (wasTouched && newName) {
        touched[newName] = true;
      }
      form.touched = touched;

      const ruleAttributes = { ...form.ruleAttributes };
      delete ruleAttributes[oldName];
      form.ruleAttributes = ruleAttributes;

      if (newName && (hasError || wasTouched || form.submitted)) {
        validateField(newName);
      }
    },
  };
}

/**
 * Registers a field with the editor form provided by the closest EditorForm.
 * @param {EditorField} field - The field definition.
 * @returns {{ form: EditorFormApi | null, markTouched: function(): void }} The form and helpers for the field.
 */
export function useEditorFormField(field) {
  const editorForm = /** @type {EditorFormApi | null} */ (inject(EDITOR_FORM_KEY, null));
  /** @type {(() => void) | undefined} */
  let unregister;
  let isMounted = false;

  const unregisterField = () => {
    unregister?.();
    unregister = undefined;
  };

  // TODO: simplify with VueUse's tryOnMounted/tryOnScopeDispose once on Vue 3.
  onMounted(() => {
    isMounted = true;
    if (editorForm && field.name) {
      unregister = editorForm.registerField(field);
    }
    else if (editorForm) {
      console.warn('Editor form field is missing a name; it will not be validated.');
    }
  });
  onBeforeUnmount(() => {
    isMounted = false;
    unregisterField();
  });

  if (editorForm) {
    watch(
      () => field.name,
      (newName, oldName) => {
        if (oldName === newName) {
          return;
        }

        if (oldName) {
          editorForm.renameField(oldName, newName);
        }

        if (!isMounted) {
          return;
        }

        if (!newName && unregister) {
          unregisterField();
        }
        else if (newName && !unregister) {
          unregister = editorForm.registerField(field);
        }
      },
    );
  }

  return {
    form: editorForm,
    markTouched: () => editorForm?.markTouched(field.name),
  };
}
