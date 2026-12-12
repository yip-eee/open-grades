// Lets expo-sqlite's web build bundle its .wasm file (needed for `expo start --web`).
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('wasm');

module.exports = config;
