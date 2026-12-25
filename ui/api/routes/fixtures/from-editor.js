import importJson from '../../../../lib/import-json.js';
import CoarseChannel from '../../../../lib/model/CoarseChannel.js';
import {
  capabilityTypes,
  channelProperties,
  fixtureProperties,
  linksProperties,
  modeProperties,
  physicalProperties,
  wheelSlotTypes,
} from '../../../../lib/schema-properties.js';
import { checkFixture } from '../../../../tests/fixture-valid.js';
/** @import { Context as OpenApiBackendContext } from 'openapi-backend' */
/** @import { ApiResponse } from '../../index.js' */
/** @import { FixtureCreateResult } from '../../../../types/fixtures.js' */

/**
 * Converts the given editor fixture data into OFL fixtures and responds with a FixtureCreateResult.
 * @param {OpenApiBackendContext} ctx - Passed from OpenAPI Backend.
 * @returns {Promise<ApiResponse>} The handled response.
 */
export async function createFixtureFromEditor({ request }) {
  try {
    const fixtureCreateResult = await getFixtureCreateResult(request.requestBody);
    return {
      statusCode: 201,
      body: fixtureCreateResult,
    };
  }
  catch (error) {
    return {
      statusCode: 400,
      body: {
        error: error.message,
      },
    };
  }
}

/**
 * @param {object[]} fixtures - The raw fixture data from the Fixture Editor.
 * @returns {Promise<FixtureCreateResult>} A Promise that resolves to the created OFL fixtures (and manufacturers) with warnings and errors.
 */
async function getFixtureCreateResult(fixtures) {
  const result = {
    manufacturers: {},
    fixtures: {},
    warnings: {},
    errors: {},
  };

  const manufacturers = await importJson('../../../../fixtures/manufacturers.json', import.meta.url);

  // { 'uuid 1': 'new channel key 1', ... }
  const channelKeyMapping = {};

  await Promise.all(fixtures.map((fixture) => addFixture(fixture)));

  return result;

  /**
   * @param {object} fixture - The editor fixture object.
   */
  async function addFixture(fixture) {
    const manufacturerKey = getManufacturerKey(fixture);
    const fixtureKey = getFixtureKey(fixture, manufacturerKey);
    const key = `${manufacturerKey}/${fixtureKey}`;

    result.fixtures[key] = {
      $schema: 'https://raw.githubusercontent.com/OpenLightingProject/open-fixture-library/master/schemas/fixture.json',
    };

    for (const property of Object.keys(fixtureProperties)) {
      addFixtureProperty(fixture, key, property);
    }

    const checkResult = await checkFixture(manufacturerKey, fixtureKey, result.fixtures[key]);

    result.warnings[key] = checkResult.warnings;
    result.errors[key] = checkResult.errors;
  }

  /**
   * Adds a single editor fixture property to the resulting OFL fixture.
   * @param {object} fixture - The editor fixture object.
   * @param {string} key - The fixture's manufacturer/fixture key.
   * @param {string} property - The fixture property to add.
   */
  function addFixtureProperty(fixture, key, property) {
    switch (property) {
      case 'physical': {
        const physical = getPhysical(fixture.physical);
        if (!isEmptyObject(physical)) {
          result.fixtures[key].physical = physical;
        }
        return;
      }
      case 'meta': {
        const now = new Date().toISOString().replace(/T.*/, '');

        result.fixtures[key].meta = {
          authors: [fixture.metaAuthor],
          createDate: now,
          lastModifyDate: now,
        };
        return;
      }
      case 'links': {
        addLinks(result.fixtures[key], fixture.links);
        return;
      }
      case 'availableChannels': {
        result.fixtures[key].availableChannels = {};
        for (const channelId of Object.keys(fixture.availableChannels)) {
          addAvailableChannel(key, fixture.availableChannels, channelId);
        }
        return;
      }
      default: {
        if (property === 'rdm' && doesPropertyExistIn('rdmModelId', fixture)) {
          result.fixtures[key].rdm = {
            modelId: fixture.rdmModelId,
          };
          if (doesPropertyExistIn('rdmSoftwareVersion', fixture)) {
            result.fixtures[key].rdm.softwareVersion = fixture.rdmSoftwareVersion;
          }
        }
        else if (property === 'modes') {
          result.fixtures[key].modes = [];
          for (const mode of fixture.modes) {
            addMode(key, mode);
          }
        }
        else if (property === 'wheels') {
          addWheels(result.fixtures[key], fixture);
        }
        else if (doesPropertyExistIn(property, fixture)) {
          result.fixtures[key][property] = fixture[property];
        }
      }
    }
  }

  /**
   * If a new manufacturer was entered in the editor, it is also saved here.
   * @param {object} fixture - The editor fixture object.
   * @returns {string} The manufacturer key.
   */
  function getManufacturerKey(fixture) {
    if (fixture.useExistingManufacturer) {
      result.manufacturers[fixture.manufacturerKey] = manufacturers[fixture.manufacturerKey];
      return fixture.manufacturerKey;
    }

    // add new manufacturer
    const manufacturerKey = slugify(fixture.newManufacturerName);

    result.manufacturers[manufacturerKey] = {
      name: fixture.newManufacturerName,
    };

    if (doesPropertyExistIn('newManufacturerComment', fixture)) {
      result.manufacturers[manufacturerKey].comment = fixture.newManufacturerComment;
    }

    if (doesPropertyExistIn('newManufacturerWebsite', fixture)) {
      result.manufacturers[manufacturerKey].website = fixture.newManufacturerWebsite;
    }

    if (doesPropertyExistIn('newManufacturerRdmId', fixture)) {
      result.manufacturers[manufacturerKey].rdmId = fixture.newManufacturerRdmId;
    }

    return manufacturerKey;
  }

  /**
   * @param {object} fixture - The editor fixture object.
   * @param {string} manufacturerKey - The manufacturer key of the fixture.
   * @returns {string} The fixture key.
   */
  function getFixtureKey(fixture, manufacturerKey) {
    if ('key' in fixture && fixture.key !== '[new]') {
      return fixture.key;
    }

    let fixtureKey = slugify(fixture.name);

    const otherFixtureKeys = new Set(Object.keys(result.fixtures).filter(
      (key) => key.startsWith(manufacturerKey),
    ).map((key) => key.slice(manufacturerKey.length + 1)));

    while (otherFixtureKeys.has(fixtureKey)) {
      fixtureKey += '-2';
    }

    return fixtureKey;
  }

  /**
   * @param {object} from - The editor physical object.
   * @returns {object} The OFL physical object.
   */
  function getPhysical(from) {
    const physical = {};

    for (const [property, propertyDefinition] of Object.entries(physicalProperties)) {
      if (propertyDefinition.type === 'object') {
        physical[property] = {};

        for (const subProperty of Object.keys(propertyDefinition.properties)) {
          if (doesPropertyExistIn(subProperty, from[property])) {
            physical[property][subProperty] = getComboboxInput(subProperty, from[property]);
          }
        }

        if (isEmptyObject(physical[property])) {
          delete physical[property];
        }
      }
      else if (doesPropertyExistIn(property, from)) {
        physical[property] = getComboboxInput(property, from);
      }
    }

    return physical;
  }

  /**
   * @param {object} fixture - The OFL fixture object to save the links to.
   * @param {object[]} editorLinksArray - The editor link object array.
   */
  function addLinks(fixture, editorLinksArray) {
    fixture.links = {};

    const resolveShortenedYouTubeUrl = (url) => {
      if (url.startsWith('https://youtu.be/')) {
        const urlObject = new URL(url);

        const videoId = urlObject.pathname.slice(1);
        const queryParameters = [['v', videoId], ...urlObject.searchParams];
        const queryParameterString = new URLSearchParams(Object.fromEntries(queryParameters));

        urlObject.host = 'www.youtube.com';
        urlObject.pathname = 'watch';
        urlObject.search = `?${queryParameterString}`;

        return urlObject.href;
      }

      return url;
    };

    const linkTypes = Object.keys(linksProperties);

    for (const linkType of linkTypes) {
      const linksOfType = editorLinksArray
        .filter(({ type }) => type === linkType)
        .map(({ url }) => resolveShortenedYouTubeUrl(url));

      if (linksOfType.length > 0) {
        fixture.links[linkType] = linksOfType;
      }
    }
  }

  /**
   * Sanitize and save wheels from the editor's channel objects, if there are any.
   * @param {object} fixture - The OFL fixture object to save the wheels to.
   * @param {object} editorFixture - The editor fixture object to get the wheels from.
   */
  function addWheels(fixture, editorFixture) {
    const editorWheelChannels = Object.values(editorFixture.availableChannels).filter(
      (editorChannel) => editorChannel.wheel && editorChannel.wheel.slots.some(
        (editorWheelSlot) => editorWheelSlot !== null && editorWheelSlot.type !== '',
      ),
    );

    if (editorWheelChannels.length === 0) {
      return;
    }

    fixture.wheels = {};

    for (const editorChannel of editorWheelChannels) {
      const slots = editorChannel.wheel.slots.map((editorWheelSlot) => {
        if (editorWheelSlot === null || editorWheelSlot.type === '') {
          return null;
        }

        const wheelSlot = {
          type: editorWheelSlot.type,
        };

        const wheelSlotSchema = wheelSlotTypes[wheelSlot.type];

        for (const slotProperty of Object.keys(wheelSlotSchema.properties)) {
          if (doesPropertyExistIn(slotProperty, editorWheelSlot.typeData)) {
            wheelSlot[slotProperty] = editorWheelSlot.typeData[slotProperty];
          }
        }

        return wheelSlot;
      });

      // remove trailing null slots
      while (slots.at(-1) === null) {
        slots.pop();
      }

      fixture.wheels[editorChannel.name] = {
        slots,
      };
    }
  }

  /**
   * @param {string} fixtureKey - The key of the fixture to add the channel to.
   * @param {object} availableChannels - All available channels of the editor fixture.
   * @param {string} channelId - The UUID of the channel to add.
   */
  function addAvailableChannel(fixtureKey, availableChannels, channelId) {
    const from = availableChannels[channelId];

    if ('coarseChannelId' in from) {
      // we already handled this fine channel with its coarse channel
      return;
    }

    const channel = {};

    for (const property of Object.keys(channelProperties)) {
      if (property === 'capabilities') {
        const capabilities = getCapabilities(from);

        if (capabilities.length === 1) {
          delete capabilities[0].dmxRange;
          channel.capability = capabilities[0];
        }
        else {
          channel.capabilities = capabilities;
        }
      }
      else if (property === 'fineChannelAliases' && from.resolution > CoarseChannel.RESOLUTION_8BIT) {
        channel.fineChannelAliases = [];
      }
      else if (property === 'dmxValueResolution') {
        if (from.resolution !== from.dmxValueResolution && from.capabilities.length > 1) {
          channel.dmxValueResolution = `${from.dmxValueResolution * 8}bit`;
        }
      }
      else if (doesPropertyExistIn(property, from)) {
        channel[property] = getComboboxInput(property, from);
      }
    }

    const channelKey = getChannelKey(channel, fixtureKey);

    if ('fineChannelAliases' in channel) {
      // find all referencing fine channels
      for (const otherChannel of Object.values(availableChannels)) {
        if (!('coarseChannelId' in otherChannel && otherChannel.coarseChannelId === channelId)) {
          continue;
        }

        const alias = getFineChannelAlias(channelKey, otherChannel.resolution);
        channel.fineChannelAliases[otherChannel.resolution - 2] = alias;
        channelKeyMapping[otherChannel.uuid] = alias;
      }
    }

    if (channel.name === channelKey) {
      delete channel.name;
    }

    channelKeyMapping[from.uuid] = channelKey;
    result.fixtures[fixtureKey].availableChannels[channelKey] = channel;
  }

  /**
   * @param {object} channel - The OFL channel object.
   * @param {string} fixtureKey - The key of the fixture the channel belongs to.
   * @returns {string} A unique channel key for the fixture.
   */
  function getChannelKey(channel, fixtureKey) {
    let channelKey = channel.name;
    const availableChannelKeys = Object.keys(result.fixtures[fixtureKey].availableChannels);

    if (availableChannelKeys.includes(channelKey)) {
      let appendNumber = 2;
      while (availableChannelKeys.includes(`${channelKey} ${appendNumber}`)) {
        appendNumber++;
      }
      channelKey += ` ${appendNumber}`;
    }

    return channelKey;
  }

  /**
   * @param {string} channelKey - The key of the coarse channel.
   * @param {number} resolution - The resolution of the fine channel.
   * @returns {string} The fine channel alias.
   */
  function getFineChannelAlias(channelKey, resolution) {
    const suffix = resolution > CoarseChannel.RESOLUTION_16BIT ? `^${resolution - 1}` : '';
    return `${channelKey} fine${suffix}`;
  }

  /**
   * @param {object} channel - The editor channel object.
   * @returns {object[]} The OFL capability objects.
   */
  function getCapabilities(channel) {
    return channel.capabilities.map((editorCapability) => {
      const capability = {};

      const capabilitySchema = capabilityTypes[editorCapability.type];

      for (const capabilityProperty of Object.keys(capabilitySchema.properties)) {
        if (doesPropertyExistIn(capabilityProperty, editorCapability)) {
          capability[capabilityProperty] = editorCapability[capabilityProperty];
        }
        else if (doesPropertyExistIn(capabilityProperty, editorCapability.typeData)) {
          capability[capabilityProperty] = editorCapability.typeData[capabilityProperty];
        }
      }

      if (capability.brightnessStart === 'off' && capability.brightnessEnd === 'bright') {
        delete capability.brightnessStart;
        delete capability.brightnessEnd;
      }

      return capability;
    });
  }

  /**
   * @param {string} fixtureKey - The key of the fixture to add the mode to.
   * @param {object} from - The editor mode object.
   */
  function addMode(fixtureKey, from) {
    const mode = {};

    for (const property of Object.keys(modeProperties)) {
      if (property === 'physical') {
        const physical = getPhysical(from.physical);
        if (!isEmptyObject(physical)) {
          mode.physical = physical;
        }
      }
      else if (property === 'channels') {
        mode.channels = from.channels.map((uuid) => channelKeyMapping[uuid]);
      }
      else if (doesPropertyExistIn(property, from)) {
        mode[property] = from[property];
      }
    }

    result.fixtures[fixtureKey].modes.push(mode);
  }
}

// helper functions

/**
 * @param {object | null} object - The object to check.
 * @returns {boolean} Whether the given object literal has no own properties, i.e. that its JSON equivalent is '{}'
 */
function isEmptyObject(object) {
  return JSON.stringify(object) === '{}';
}

/**
 * @param {string} property - The property key to check.
 * @param {object | null} object - The object to check. If it's null, false is returned.
 * @returns {boolean} Whether the given property key is present in the object and its value is non-null and non-empty.
 */
function doesPropertyExistIn(property, object) {
  const isObjectValid = object !== undefined && object !== null;
  return isObjectValid && object[property] !== undefined && object[property] !== null && object[property] !== '';
}

/**
 * @param {string} property - The property key to get the value for.
 * @param {object} from - The editor object to get the value from.
 * @returns {string} The value from the combobox input, preferring any newly added value.
 */
function getComboboxInput(property, from) {
  return from[(from[property] === '[add-value]' && from[`${property}New`] !== '') ? `${property}New` : property];
}

/**
 * @param {string} string - The string to slugify.
 * @returns {string} A slugified version of the string, i.e. only containing lowercase letters, numbers and dashes.
 */
function slugify(string) {
  return string.toLowerCase().replaceAll(/[^\da-z-]+/g, ' ').trim().replaceAll(/\s+/g, '-');
}
