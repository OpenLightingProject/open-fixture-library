import { describe, expect, it } from 'vitest';
import { createEditorForm, evaluateField } from '../ui/utils/editor-form.js';

/**
 * Builds a field definition for the evaluator.
 * @param {string} name - The field name.
 * @param {unknown} value - The current value.
 * @param {object[]} rules - The field rules.
 * @param {object} [entity] - Entity data for entity rules.
 * @returns {object} The field definition.
 */
function field(name, value, rules, entity) {
  return {
    name,
    getValue: () => value,
    getRules: () => rules,
    getEntityData: () => entity,
  };
}

describe('evaluateField', () => {
  it('fails required fields with empty values', () => {
    expect(evaluateField(field('author', '', [{ name: 'required' }]))).toBe('required');
    expect(evaluateField(field('author', 'Tester', [{ name: 'required' }]))).toBe(true);
  });

  it('skips non-required rules for empty values', () => {
    expect(evaluateField(field('number', '', [{ name: 'number' }]))).toBe(true);
    expect(evaluateField(field('number', 'abc', [{ name: 'number' }]))).toBe('number');
  });

  it('anchors patterns with top-level alternatives', () => {
    const rules = [{ name: 'pattern', params: 'red|blue' }];

    expect(evaluateField(field('color', 'redX', rules))).toBe('pattern');
    expect(evaluateField(field('color', 'blue', rules))).toBe(true);
  });

  it('passes rule parameters to the validator', () => {
    expect(evaluateField(field('number', '5', [{ name: 'min', params: 10 }]))).toBe('min');
    expect(evaluateField(field('number', '15', [{ name: 'min', params: 10 }]))).toBe(true);
  });

  it('runs inline rules', () => {
    expect(evaluateField(field('categories', [], [{ name: 'categories-not-empty', run: () => false }]))).toBe('categories-not-empty');
    expect(evaluateField(field('categories', [], [{ name: 'categories-not-empty', run: () => true }]))).toBe(true);
  });

  it('passes entity data to entity rules', () => {
    const rules = [{ name: 'entity-complete' }];

    expect(evaluateField(field('wheel', 1, rules, { hasNumber: true, selectedNumber: '' }))).toBe('entity-complete');
    expect(evaluateField(field('wheel', 1, rules, { hasNumber: true, selectedNumber: '4' }))).toBe(true);
  });

  it('validates compound ranges and dimensions', () => {
    expect(evaluateField(field('range', null, [{ name: 'complete-range' }]))).toBe(true);
    expect(evaluateField(field('range', [10, null], [{ name: 'complete-range' }]))).toBe('complete-range');
    expect(evaluateField(field('range', [10, 20], [{ name: 'complete-range' }]))).toBe(true);
    expect(evaluateField(field('range', [20, 10], [{ name: 'valid-range' }]))).toBe('valid-range');
    expect(evaluateField(field('range', [10, 20], [{ name: 'valid-range' }]))).toBe(true);
    expect(evaluateField(field('range', [10, null], [{ name: 'valid-range' }]))).toBe(true);
    expect(evaluateField(field('range', ['invalid', 10], [{ name: 'valid-range' }]))).toBe(true);

    expect(evaluateField(field('dimensions', null, [{ name: 'complete-dimensions' }]))).toBe(true);
    expect(evaluateField(field('dimensions', [1, null, 3], [{ name: 'complete-dimensions' }]))).toBe('complete-dimensions');
    expect(evaluateField(field('dimensions', [1, 2, 3], [{ name: 'complete-dimensions' }]))).toBe(true);
  });

  it('validates built-in constraints', () => {
    expect(evaluateField(field('items', [], [{ name: 'required' }]))).toBe('required');
    expect(evaluateField(field('items', [1], [{ name: 'required' }]))).toBe(true);

    expect(evaluateField(field('name', 'ab', [{ name: 'minlength', params: 3 }]))).toBe('minlength');
    expect(evaluateField(field('name', 'abc', [{ name: 'minlength', params: 3 }]))).toBe(true);
    expect(evaluateField(field('name', 'abcd', [{ name: 'maxlength', params: 3 }]))).toBe('maxlength');
    expect(evaluateField(field('name', 'abc', [{ name: 'maxlength', params: 3 }]))).toBe(true);

    const fileRule = [{ name: 'max-file-size', params: '50k' }];
    expect(evaluateField(field('file', { size: 40_000 }, fileRule))).toBe(true);
    expect(evaluateField(field('file', { size: 60_000 }, fileRule))).toBe('max-file-size');
  });

  it('validates URLs and email addresses', () => {
    const urlRules = [{ name: 'url' }];
    expect(evaluateField(field('url', 'https://example.org', urlRules))).toBe(true);
    // eslint-disable-next-line sonarjs/no-clear-text-protocols -- HTTP links are valid fixture definitions
    expect(evaluateField(field('url', 'http://a.bc', urlRules))).toBe(true);
    expect(evaluateField(field('url', 'ftp://example.org', urlRules))).toBe('url');
    expect(evaluateField(field('url', 'https://', urlRules))).toBe('url');
    expect(evaluateField(field('url', '', urlRules))).toBe(true);

    const emailRules = [{ name: 'email' }];
    expect(evaluateField(field('email', 'user@example.org', emailRules))).toBe(true);
    expect(evaluateField(field('email', 'not-an-email', emailRules))).toBe('email');
    expect(evaluateField(field('email', '', emailRules))).toBe(true);
  });

  it('throws on unknown validation rules', () => {
    const unknownRule = [{ name: 'unknown-rule' }];
    expect(() => evaluateField(field('field', 'value', unknownRule))).toThrow('Unknown validation rule "unknown-rule" on field "field"');
    expect(() => evaluateField(field('empty', '', unknownRule))).toThrow('Unknown validation rule "unknown-rule" on field "empty"');

    expect(evaluateField(field('custom', 'value', [{ name: 'unknown-inline-rule', run: () => false }]))).toBe('unknown-inline-rule');
  });
});

describe('createEditorForm', () => {
  it('tracks errors per field and resets', () => {
    const form = createEditorForm();
    const unregister = form.registerField(field('author', '', [{ name: 'required' }]));

    expect(form.validateField('author')).toBe('required');
    expect(form.state.errors).toStrictEqual({ author: 'required' });
    expect(form.validateAll()).toBe(false);
    expect(form.state.submitted).toBe(true);

    form.reset();
    expect(form.state.errors).toStrictEqual({});
    expect(form.state.submitted).toBe(false);

    unregister();
    expect(form.state.fields).toHaveLength(0);
  });

  it('validates every field even after the first invalid one', () => {
    const form = createEditorForm();
    form.registerField(field('first', '', [{ name: 'required' }]));
    form.registerField(field('second', '', [{ name: 'required' }]));

    expect(form.validateAll()).toBe(false);
    expect(form.state.errors).toStrictEqual({ first: 'required', second: 'required' });
  });

  it('clears the error and touched state when the last field is unregistered', () => {
    const form = createEditorForm();
    const unregister = form.registerField(field('author', '', [{ name: 'required' }]));
    form.validateField('author');
    form.markTouched('author');

    expect(form.state.errors).toStrictEqual({ author: 'required' });
    expect(form.state.touched).toStrictEqual({ author: true });

    unregister();

    expect(form.state.errors).toStrictEqual({});
    expect(form.state.touched).toStrictEqual({});
  });

  it('marks fields as touched', () => {
    const form = createEditorForm();
    form.markTouched('author');

    expect(form.state.touched).toStrictEqual({ author: true });
  });

  it('revalidates duplicate fields when one is unregistered', () => {
    const form = createEditorForm();
    const unregisterInvalid = form.registerField(field('author', '', [{ name: 'required' }]));
    const unregisterValid = form.registerField(field('author', 'Tester', [{ name: 'required' }]));

    expect(form.validateField('author')).toBe('required');

    unregisterInvalid();

    expect(form.state.errors).toStrictEqual({});
    expect(form.state.fields).toHaveLength(1);

    unregisterValid();
    expect(form.state.fields).toHaveLength(0);
  });

  it('stores rule attributes for validation messages', () => {
    const form = createEditorForm();
    const unregister = form.registerField(field('number', '5', [{ name: 'min', params: '10' }]));

    expect(form.validateField('number')).toBe('min');
    expect(form.state.ruleAttributes).toStrictEqual({ number: { min: '10' } });

    unregister();
    expect(form.state.ruleAttributes).toStrictEqual({});

    const resetUnregister = form.registerField(field('number', '5', [{ name: 'min', params: '10' }]));
    form.validateField('number');
    form.reset();
    expect(form.state.ruleAttributes).toStrictEqual({});
    resetUnregister();
  });

  it('moves validation state when a field is renamed', () => {
    const form = createEditorForm();
    let fieldName = 'old-name';
    form.registerField({
      get name() {
        return fieldName;
      },
      getValue: () => '',
      getRules: () => [{ name: 'required' }],
    });

    form.validateField(fieldName);
    form.markTouched(fieldName);
    expect(form.state.errors).toStrictEqual({ 'old-name': 'required' });
    expect(form.state.touched).toStrictEqual({ 'old-name': true });

    fieldName = 'new-name';
    form.renameField('old-name', 'new-name');

    expect(form.state.errors).toStrictEqual({ 'new-name': 'required' });
    expect(form.state.touched).toStrictEqual({ 'new-name': true });
    expect(form.state.ruleAttributes['old-name']).toBeUndefined();
    expect(form.state.ruleAttributes['new-name']).toStrictEqual({ required: undefined });
  });
});
