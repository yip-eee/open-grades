# class-countdown (local Expo module, Android only)

Shows today's class countdown as an ongoing notification that updates itself with alarms at each bell.
On Android 16+ it uses `Notification.ProgressStyle` and asks to be promoted, so it appears as a Live Update
(status bar chip and top of the shade). Older Android versions get a regular ongoing notification with a
count-down chronometer and progress bar.

The JS side lives in `index.ts`; the app calls it through `@/widgets` (`startClassCountdown()`).
Nothing here touches the network: it only reads the bell times the app hands it.
