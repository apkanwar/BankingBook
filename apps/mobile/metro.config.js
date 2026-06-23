const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const config = getDefaultConfig(__dirname);

// Let Metro bundle XML vector drawables (used by @expo/ui Jetpack Compose icons).
config.resolver.assetExts.push("xml");

module.exports = withNativeWind(config, { input: "./src/global.css" });
