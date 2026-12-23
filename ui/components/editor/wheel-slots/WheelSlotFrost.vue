<template>
  <div class="wheel-slot-type-data">

    <LabeledInput
      multiple-inputs
      :name="`wheel-slot${wheelSlot.uuid}-frostIntensity`"
      label="Frost intensity">
      <PropertyInputEntity
        v-model="wheelSlot.typeData.frostIntensity"
        :name="`wheel-slot${wheelSlot.uuid}-frostIntensity`"
        :schema-property="entitiesSchema.percent" />
    </LabeledInput>

  </div>
</template>

<script>
import { objectProp } from 'vue-ts-types';
import { entitiesSchema } from '../../../../lib/schema-properties.js';
import LabeledInput from '../../LabeledInput.vue';
import PropertyInputEntity from '../../PropertyInputEntity.vue';

export default {
  components: {
    LabeledInput,
    PropertyInputEntity,
  },
  props: {
    wheelSlot: objectProp().required,
  },
  data() {
    return {
      entitiesSchema,

      /**
       * Used in {@link EditorWheelSlot}
       * @public
       */
      defaultData: {
        frostIntensity: '',
      },
    };
  },
};
</script>
