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

    expect(evaluateField(field('dimensions', null, [{ name: 'complete-dimensions' }]))).toBe(true);
    expect(evaluateField(field('dimensions', [1, null, 3], [{ name: 'complete-dimensions' }]))).toBe('complete-dimensions');
    expect(evaluateField(field('dimensions', [1, 2, 3], [{ name: 'complete-dimensions' }]))).toBe(true);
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
});
