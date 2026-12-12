// JS side of the local Android module that shows the class countdown as a Live Update.
// On iOS and web the native module doesn't exist and these calls do nothing.
import { requireOptionalNativeModule } from 'expo';

interface ClassCountdownNative {
  start(dayJson: string): boolean;
  stop(): void;
  isRunning(): boolean;
}

const native = requireOptionalNativeModule<ClassCountdownNative>('ClassCountdown');

export interface CountdownSegment {
  title: string;
  room: string;
  period: string;
  start: number; // epoch ms
  end: number;
  color: string; // #RRGGBB
}

/** Hands today's classes to the native side, which keeps the notification current with alarms. */
export function startAndroidCountdown(day: { accent: string; segments: CountdownSegment[] }): boolean {
  if (!native) return false;
  return native.start(JSON.stringify(day));
}

export function stopAndroidCountdown(): void {
  native?.stop();
}

export function isAndroidCountdownRunning(): boolean {
  return native?.isRunning() ?? false;
}
