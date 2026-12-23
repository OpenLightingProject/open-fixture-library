import { describe, expect, it } from 'vitest';
import { createEditorForm, evaluateField, validateStandardSchema } from '../ui/utils/editor-form.js';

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

  it('marks fields as touched', () => {
    const form = createEditorForm();
    form.markTouched('author');

    expect(form.state.touched).toStrictEqual({ author: true });
  });
});

describe('validateStandardSchema', () => {
  const schema = {
    '~standard': {
      version: 1,
      vendor: 'test',
      validate: (value) => (value === 'ok'
        ? { value }
        : { issues: [{ path: ['foo', { key: 0 }], message: 'Bad value' }] }),
    },
  };

  it('returns no issues for valid values', async () => {
    expect(await validateStandardSchema(schema, 'ok')).toStrictEqual([]);
  });

  it('maps issues to paths and messages', async () => {
    expect(await validateStandardSchema(schema, 'nope')).toStrictEqual([
      { path: ['foo', 0], message: 'Bad value' },
    ]);
  });
});
