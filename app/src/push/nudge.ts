// Registers this device with the optional nudge server so it gets silent wake-up pushes.
// Sends only the raw APNs/FCM token and platform: no name, district, grades or credentials.

export async function registerWithNudgeServer(_serverUrl: string): Promise<void> {
  // TODO:
  // const token = await Notifications.getDevicePushTokenAsync(); // { type: 'ios' | 'android', data }
  // POST `${serverUrl}/v1/devices` { token: token.data, platform: token.type }
  // Notifications.addPushTokenListener(...) to re-register when the token rotates.
  throw new Error('TODO: registerWithNudgeServer');
}

export async function unregisterFromNudgeServer(_serverUrl: string): Promise<void> {
  throw new Error('TODO: unregisterFromNudgeServer (DELETE /v1/devices/:token)');
}
