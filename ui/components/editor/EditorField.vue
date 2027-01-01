<template>
  <component
    :is="tag"
    ref="rootElement"
    :class="{ 'field-invalid': isInvalid }"
    @focusout="onFocusOut($event)">
    <slot />
  </component>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { useEditorFormField } from '../../utils/editor-form.js';
import { validationRules } from '../../utils/validation-rules.js';

const properties = defineProps({
  name: {
    type: String,
    default: undefined,
  },
  value: {
    type: null,
    default: undefined,
  },
  rules: {
    type: Array,
    default: () => [],
  },
  custom: {
    type: Object,
    default: () => ({}),
  },
  entityData: {
    type: Object,
    default: undefined,
  },
  tag: {
    type: String,
    default: 'div',
  },
});

const rootElement = ref(null);

/**
 * Returns the first form control inside the field.
 * @returns {Element | null} The first form control.
 */
function getControl() {
  return rootElement.value?.querySelector('input, select, textarea') ?? null;
}

/**
 * Returns the field name from the prop or the inner control.
 * @returns {string} The field name.
 */
function getName() {
  return properties.name ?? getControl()?.getAttribute('name') ?? '';
}

/**
 * Returns the current field value from the prop or the inner control.
 * @returns {unknown} The current value.
 */
function getValue() {
  if (properties.value !== undefined) {
    return properties.value;
  }

  const control = getControl();
  if (!control) {
    return undefined;
  }

  switch (control.type) {
    case 'checkbox': {
      return control.checked;
    }

    case 'file': {
      return control.files?.[0];
    }

    default: {
      return control.multiple ? [...control.selectedOptions].map((option) => option.value) : control.value;
    }
  }
}

/**
 * Collects the rules expressed by the inner control's attributes.
 * @returns {object[]} The rules from the control's attributes.
 */
function getControlRules() {
  const control = getControl();
  if (!control) {
    return [];
  }

  const rules = [];
  const type = control.getAttribute('type')?.toLowerCase();
  if (['email', 'number', 'url'].includes(type)) {
    rules.push({ name: type });
  }

  if (control.hasAttribute('required')) {
    rules.push({ name: 'required' });
  }

  const attributeRules = [
    'min', 'max', 'step', 'pattern', 'minlength', 'maxlength',
    'data-exclusive-minimum', 'data-exclusive-maximum', 'max-file-size',
  ];
  for (const name of attributeRules) {
    if (control.hasAttribute(name)) {
      rules.push({ name, params: control.getAttribute(name) });
    }
  }

  return rules;
}

/**
 * Collects custom rules expressed as attributes on the field's elements.
 * @returns {object[]} The custom rules from the field's attributes.
 */
function getAttributeRules() {
  const elements = [rootElement.value, ...(rootElement.value?.querySelectorAll('*') ?? [])].filter(Boolean);
  const names = new Set();
  const rules = [];

  for (const element of elements) {
    for (const attribute of element.attributes) {
      if (!validationRules[attribute.name] || names.has(attribute.name)) {
        continue;
      }

      names.add(attribute.name);
      rules.push({ name: attribute.name, params: attribute.value });
    }
  }

  return rules;
}

/**
 * Returns the explicit, control and custom rules for the field.
 * @returns {object[]} All rules for the field.
 */
function getRules() {
  const customRules = Object.entries(properties.custom).map(([name, validator]) => ({
    name,
    run: () => (typeof validator === 'function'
      ? validator(getValue(), undefined, { componentInstance: properties.entityData })
      : validator),
  }));

  const elementRules = Array.isArray(properties.value)
    ? []
    : [...getControlRules(), ...getAttributeRules()];

  return [...properties.rules, ...elementRules, ...customRules];
}

const { form, markTouched } = useEditorFormField({
  get name() {
    return getName();
  },
  getValue,
  getRules,
  getEntityData: () => properties.entityData,
});

/**
 * Returns whether the custom validator maps differ.
 * @param {Record<string, unknown>} current - The current custom validators.
 * @param {Record<string, unknown>} [previous] - The previous custom validators.
 * @returns {boolean} Whether the validators changed.
 */
function hasCustomValidatorsChanged(current, previous = {}) {
  const currentKeys = Object.keys(current);
  const previousKeys = Object.keys(previous);

  return currentKeys.length !== previousKeys.length
    || currentKeys.some((key) => current[key] !== previous[key]);
}

const isInvalid = computed(() => {
  const name = getName();
  const hasError = Boolean(form?.state.errors[name]);
  return hasError && Boolean(form?.state.touched[name] || form?.state.submitted);
});

watch(
  () => properties.custom,
  (newCustom, oldCustom) => {
    if (!form || !hasCustomValidatorsChanged(newCustom, oldCustom)) {
      return;
    }

    const name = getName();
    if (!form.state.touched[name] && !form.state.submitted && !form.state.errors[name]) {
      return;
    }

    form.validateField(name);
  },
  { deep: true },
);

/**
 * Marks the field as touched and validates it when focus leaves it.
 * @param {FocusEvent} event - The focusout event.
 */
function onFocusOut(event) {
  if (event.relatedTarget && rootElement.value?.contains(event.relatedTarget)) {
    return;
  }

  markTouched();
  form?.validateField(getName());
}
</script>
