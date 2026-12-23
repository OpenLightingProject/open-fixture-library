/**
 * A validation rule: gets the field value, the rule parameter and extra context.
 * @typedef {function(unknown, unknown, unknown): boolean} ValidationRule
 */

/**
 * Validation rules for the fixture editor forms.
 * Each rule gets the field value and the matching attribute value.
 * @type {Record<string, ValidationRule>}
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
    return range === null || (range[0] !== null && range[1] !== null);
  },
  'valid-range'(range) {
    return (
      range === null // allowed range
      || range[0] === null || range[1] === null // let complete-range validator handle this
      || Number.isNaN(range[0]) || Number.isNaN(range[1]) // let number validator handle this
      || range[0] <= range[1]
    );
  },
  'categories-not-empty'(categories) {
    return categories.length > 0;
  },
  'complete-dimensions'(dimensions) {
    return dimensions === null || (dimensions[0] !== null && dimensions[1] !== null && dimensions[2] !== null);
  },
  'start-with-uppercase-or-number'(value) {
    return /^[\dA-Z]/.test(value);
  },
  'no-mode-name'(value) {
    return !/\bmode\b/i.test(value);
  },
  'no-fine-channel-name'(value) {
    return !/\bfine\b|\d+[\s_-]*bit/i.test(value) && !/\bLSB\b|\bMSB\b/.test(value);
  },
  'entity-complete'(value, attributeValue, vnode) {
    const component = vnode.componentInstance;

    return !component.hasNumber || (component.selectedNumber !== '' && component.selectedNumber !== null);
  },
  'entities-have-same-units'(value, attributeValue, vnode) {
    return vnode.componentInstance.hasSameUnit;
  },
  'valid-color-hex-list'(value) {
    return /^\s*#[\da-f]{6}(?:\s*,\s*#[\da-f]{6})*\s*$/i.test(value);
  },
  'max-file-size'(file, attributeValue) {
    if (typeof file === 'object') {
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
  return ['', null, undefined].includes(value);
}

/**
 * Validators for the constraints that come from the fixture schema.
 * @type {Record<string, ValidationRule>}
 */
export const builtInRules = {
  required: (value) => !isEmptyValue(value) && (!Array.isArray(value) || value.length > 0),
  number: (value) => !Number.isNaN(Number(value)),
  pattern: (value, pattern) => new RegExp(`^(?:${pattern})$`).test(value),
  minlength: (value, minimum) => value.length >= Number(minimum),
  maxlength: (value, maximum) => value.length <= Number(maximum),
  min: (value, minimum) => Number(value) >= Number(minimum),
  max: (value, maximum) => Number(value) <= Number(maximum),
};
