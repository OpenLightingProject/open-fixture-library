// @ts-check
/**
 * A validation rule: gets the field value, the rule parameter and extra context.
 * @typedef {function(unknown, unknown, unknown): boolean} ValidationRule
 */

/**
 * A validation rule component instance.
 * @typedef {object} EntityComponent
 * @property {boolean} [hasNumber] - Whether the entity has a numeric input.
 * @property {string | number | null} [selectedNumber] - The current numeric input value.
 * @property {boolean} [hasSameUnit] - Whether both entities use the same unit.
 */

/**
 * Returns the validated component instance from a validation context.
 * @param {unknown} context - The validation context.
 * @returns {EntityComponent} The component instance, if any.
 */
function getComponentInstance(context) {
  if (typeof context !== 'object' || context === null || !('componentInstance' in context)) {
    return {};
  }

  const { componentInstance } = context;
  return typeof componentInstance === 'object' && componentInstance !== null
    ? /** @type {EntityComponent} */ (componentInstance)
    : {};
}

/**
 * Email validation regex from Angular, matching vue-form's validator.
 */
const emailRegExp = /^[a-z0-9!#$%&'*+/=?^_`{|}~.-]+@[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/i;

/**
 * URL validation regex matching vue-form's validator.
 */
const urlRegExp = /^(http:\/\/|https:\/\/)(.{4,})$/;

/**
 * Validation rules for the fixture editor forms.
 * Each rule gets the field value and the matching attribute value.
 * @satisfies {Record<string, ValidationRule>}
 */
export const validationRules = {
  'step'(value, stepValue) {
    return stepValue === 'any' || Number(value) % Number(stepValue) === 0;
  },
  'data-exclusive-minimum'(value, exclusiveMinimum) {
    return Number(value) > Number(exclusiveMinimum);
  },
  'data-exclusive-maximum'(value, exclusiveMaximum) {
    return Number(value) < Number(exclusiveMaximum);
  },
  'complete-range'(range) {
    return range === null || (Array.isArray(range) && range[0] !== null && range[1] !== null);
  },
  'valid-range'(range) {
    if (!Array.isArray(range) || range[0] === null || range[1] === null) {
      return true;
    }

    const start = Number(range[0]);
    const end = Number(range[1]);

    return Number.isNaN(start) || Number.isNaN(end) || start <= end;
  },
  'categories-not-empty'(categories) {
    return Array.isArray(categories) && categories.length > 0;
  },
  'complete-dimensions'(dimensions) {
    return dimensions === null || (Array.isArray(dimensions) && dimensions[0] !== null && dimensions[1] !== null && dimensions[2] !== null);
  },
  'start-with-uppercase-or-number'(value) {
    return typeof value === 'string' && /^[\dA-Z]/.test(value);
  },
  'no-mode-name'(value) {
    return typeof value === 'string' && !/\bmode\b/i.test(value);
  },
  'no-fine-channel-name'(value) {
    return typeof value === 'string' && !/\bfine\b|\d+[\s_-]*bit/i.test(value) && !/\bLSB\b|\bMSB\b/.test(value);
  },
  'entity-complete'(value, attributeValue, context) {
    const component = getComponentInstance(context);

    return !component.hasNumber || (component.selectedNumber !== '' && component.selectedNumber !== null);
  },
  'entities-have-same-units'(value, attributeValue, context) {
    return getComponentInstance(context).hasSameUnit === true;
  },
  'valid-color-hex-list'(value) {
    return typeof value === 'string' && /^\s*#[\da-f]{6}(?:\s*,\s*#[\da-f]{6})*\s*$/i.test(value);
  },
  'max-file-size'(file, attributeValue) {
    if (typeof attributeValue === 'string' && typeof file === 'object' && file !== null && 'size' in file && typeof file.size === 'number') {
      let maxSize = Number.parseInt(attributeValue, 10);

      if (attributeValue.includes('M')) {
        maxSize *= 1000 * 1000;
      }
      else if (attributeValue.includes('k')) {
        maxSize *= 1000;
      }

      return file.size <= maxSize;
    }

    return true;
  },
};

/**
 * Checks whether a value counts as empty for non-required validators.
 * @param {unknown} value - The value to check.
 * @returns {boolean} Whether the value is empty.
 */
export function isEmptyValue(value) {
  return /** @type {unknown[]} */ (['', null, undefined]).includes(value);
}

/**
 * Returns the length of a string or array value for length validators.
 * @param {unknown} value - The value to check.
 * @returns {number} The value length or NaN for unsupported values.
 */
function getLength(value) {
  return typeof value === 'string' || Array.isArray(value) ? value.length : NaN;
}

/**
 * Validators for the constraints that come from the fixture schema.
 * @satisfies {Record<string, ValidationRule>}
 */
export const builtInRules = {
  required: (value) => !isEmptyValue(value) && (!Array.isArray(value) || value.length > 0),
  number: (value) => !Number.isNaN(Number(value)),
  email: (value) => typeof value === 'string' && emailRegExp.test(value),
  url: (value) => typeof value === 'string' && urlRegExp.test(value),
  pattern: (value, pattern) => new RegExp(`^(?:${String(pattern)})$`).test(String(value)),
  minlength: (value, minimum) => getLength(value) >= Number(minimum),
  maxlength: (value, maximum) => getLength(value) <= Number(maximum),
  min: (value, minimum) => Number(value) >= Number(minimum),
  max: (value, maximum) => Number(value) <= Number(maximum),
};

/**
 * Checks whether a rule name refers to a built-in rule.
 * @param {string} name - The rule name.
 * @returns {name is keyof typeof builtInRules} Whether the name is a built-in rule.
 */
function isBuiltInRuleName(name) {
  return Object.hasOwn(builtInRules, name);
}

/**
 * Checks whether a rule name refers to a custom validation rule.
 * @param {string} name - The rule name.
 * @returns {name is keyof typeof validationRules} Whether the name is a custom rule.
 */
function isValidationRuleName(name) {
  return Object.hasOwn(validationRules, name);
}

/**
 * Looks up a registered validation rule.
 * @param {string} name - The rule name.
 * @returns {ValidationRule | undefined} The rule, if registered.
 */
export function getRule(name) {
  if (isBuiltInRuleName(name)) {
    return builtInRules[name];
  }

  if (isValidationRuleName(name)) {
    return validationRules[name];
  }

  return undefined;
}
