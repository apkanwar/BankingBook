// React Native's test environment, keeping Node's own network access: the
// presets replace it with native modules that don't exist here.
const preset = require('jest-expo/ios/jest-preset.js');
const Base = require(preset.testEnvironment);

module.exports = class extends Base {
  async setup() {
    await super.setup();
    this.global.__node = { fetch, Headers, Request, Response, AbortController, AbortSignal };
    this.global.__crypto = require('node:crypto');
  }
};
