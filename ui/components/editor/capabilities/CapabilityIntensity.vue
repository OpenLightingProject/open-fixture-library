<template>
  <div class="capability-type-data">

    <LabeledInput
      multiple-inputs
      :name="`capability${capability.uuid}-brightness`"
      label="Brightness">
      <EditorProportionalPropertySwitcher
        :capability="capability"
        required
        property-name="brightness" />
    </LabeledInput>

    <LabeledInput
      :name="`capability${capability.uuid}-comment`"
      label="Comment">
      <PropertyInputText
        v-model="capability.typeData.comment"
        :name="`capability${capability.uuid}-comment`"
        :schema-property="schemaDefinitions.nonEmptyString" />
    </LabeledInput>

  </div>
</template>

<script>
import { objectProp } from 'vue-ts-types';
import { schemaDefinitions } from '../../../../lib/schema-properties.js';
import LabeledInput from '../../LabeledInput.vue';
import PropertyInputText from '../../PropertyInputText.vue';
import EditorProportionalPropertySwitcher from '../EditorProportionalPropertySwitcher.vue';

export default {
  components: {
    EditorProportionalPropertySwitcher,
    LabeledInput,
    PropertyInputText,
  },
  props: {
    capability: objectProp().required,
  },
  data() {
    return {
      schemaDefinitions,

      /**
       * Used in {@link EditorCapabilityTypeData}
       * @public
       */
      hint: 'Master dimmer for the lamp\'s brightness. Use ColorIntensity for individual color components (e.g. Red, Green, Blue).',

      /**
       * Used in {@link EditorCapabilityTypeData}
       * @public
       */
      defaultData: {
        brightness: null,
        brightnessStart: 'off',
        brightnessEnd: 'bright',
        comment: '',
      },
    };
  },
};
</script>
