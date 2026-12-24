<template>
  <component
    :is="tag"
    ref="root"
    :class="{ 'field-invalid': isInvalid }"
    @focusout="onFocusOut()">
    <slot />
  </component>
</template>

<script setup>
import { computed, ref } from 'vue';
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

const root = ref(null);

/**
 * Returns the first form control inside the field.
 * @returns {Element | null} The first form control.
 */
function getControl() {
  return root.value?.querySelector('input, select, textarea') ?? null;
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
  const elements = [root.value, ...(root.value?.querySelectorAll('*') ?? [])].filter(Boolean);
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

const isInvalid = computed(() => Boolean(form?.state.errors[getName()]));

/** Marks the field as touched and validates it when it loses focus. */
function onFocusOut() {
  markTouched();
  form?.validateField(getName());
}
</script>
