import type { ConfigContext, ExpoConfig } from 'expo/config';

// app.json holds the real config. This file only adds switches for builds
// made outside the App Store (see docs/SIDELOADING.md).
//
// FREE_SIGNING=1: build for a free Apple ID (Xcode "Personal Team",
// SideStore, AltStore). Removes the push entitlement, which free accounts
// can't sign.
export default ({ config }: ConfigContext): ExpoConfig => {
  const plugins = [...(config.plugins ?? [])];
  if (process.env.FREE_SIGNING === '1') {
    // Listed first on purpose: Expo runs mods last-listed first, so this one
    // sees the entitlements after expo-notifications and expo-widgets add push.
    plugins.unshift('./plugins/withoutPushEntitlement');
  }
  return { ...config, plugins } as ExpoConfig;
};
