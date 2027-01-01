<template>
  <div class="capability-type-data">

    <LabeledInput
      multiple-inputs
      :name="`capability${capability.uuid}-speed`"
      label="Speed">
      <EditorProportionalPropertySwitcher
        :capability="capability"
        required
        property-name="speed" />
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
      hint: 'Doesn\'t activate strobe, only controls the strobe frequency when another channel is set to a ShutterStrobe capability with shutter effect \'Strobe\'.',

      /**
       * Used in {@link EditorCapabilityTypeData}
       * @public
       */
      defaultData: {
        speed: null,
        speedStart: 'Hz',
        speedEnd: 'Hz',
        comment: '',
      },
    };
  },
};
</script>
