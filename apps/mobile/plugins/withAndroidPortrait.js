const { withAndroidManifest, AndroidConfig } = require('expo/config-plugins');

// Locks the Android app to portrait. app.json's "orientation" stays "default"
// because iOS needs it: the iPhone Duo's open screen rotates, and
// withSceneDelegate keeps every other iPhone portrait. Android has no such
// device, so its main activity is pinned here instead.
module.exports = function withAndroidPortrait(config) {
  return withAndroidManifest(config, (cfg) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(cfg.modResults);
    activity.$['android:screenOrientation'] = 'portrait';
    return cfg;
  });
};
