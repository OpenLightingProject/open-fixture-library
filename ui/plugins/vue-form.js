import Vue from 'vue';
import VueForm from 'vue-form';
import { validationRules } from '../utils/validation-rules.js';

Vue.use(VueForm, {
  validators: validationRules,
});
