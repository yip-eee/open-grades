// Drops the push notification entitlement from the iOS app.
//
// A free Apple ID ("Personal Team" in Xcode) can't sign an app that asks for
// push notifications, so free sideload builds turn this on with
// FREE_SIGNING=1 (see app.config.ts and docs/SIDELOADING.md). Everything else
// still works: local alerts, widgets, the class countdown Live Activity and
// background refresh. Only the nudge server's silent pushes stop reaching the
// phone.
const { withEntitlementsPlist, withInfoPlist } = require('expo/config-plugins');

module.exports = function withoutPushEntitlement(config) {
  config = withEntitlementsPlist(config, (mod) => {
    delete mod.modResults['aps-environment'];
    return mod;
  });
  return withInfoPlist(config, (mod) => {
    const modes = mod.modResults.UIBackgroundModes;
    if (Array.isArray(modes)) {
      mod.modResults.UIBackgroundModes = modes.filter((m) => m !== 'remote-notification');
    }
    return mod;
  });
};
