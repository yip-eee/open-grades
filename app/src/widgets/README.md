# Widgets and the class countdown

Built with `expo-widgets`: SwiftUI on iOS and Jetpack Compose (Glance) on Android, through Expo UI.
Widgets never call the portal. They show props that the app builds from its own stores.

## What's here

| Widget | iOS | Android |
| --- | --- | --- |
| Grades (`GradesWidget`) | Home screen small/medium/large. Edit the widget to show one class big. | Home screen, resizable |
| Next class (`NextClassWidget`) | Home screen small/medium, Lock Screen circular/rectangular/inline. Live countdown; a timeline entry per bell keeps it right all day. | Home screen: current class and the rest of today with times |
| GPA (`GpaWidget`) | Home screen small, Lock Screen circular/rectangular/inline | Home screen |
| Recently graded (`RecentWidget`) | Home screen medium/large | Home screen |
| Class countdown | Live Activity: Lock Screen and Dynamic Island | Live Update on Android 16+ (`ProgressStyle`, one segment per class); ongoing notification with a countdown on older versions |

## How data flows

- `model.ts` (pure, tested in `widgets.test.ts`) turns classes, assignments, settings and today's schedule
  into small, already formatted props. Layouts can't call helpers, so every string is built here.
- `sync.ts` listens to `useGrades` and `useSettings` and republishes on change, so every refresh path
  (foreground, pull, background task, nudge push) updates the widgets. It's started from `index.ts`.
- `publish.ios.ts` / `publish.android.ts` push the props to the native widgets. `publish.ts` is the web no-op.
- `ios/*.tsx` and `android/*.tsx` are the layouts. They start with the `'widget'` directive and run in the
  widget's own JS runtime: no imports, hooks or outside values inside the function.
- Today's schedule comes from `entriesForDay` in `features/planner.ts`. Swap it with `setScheduleSource()`.

## Privacy

`blurInWidgets` or the privacy lock replaces every grade, percent, score and GPA with `•••` before the
props leave the app. iOS also marks grade text `privacySensitive()`, so it's redacted on a locked phone.
Call `clearWidgets()` on sign-out to wipe the widgets and end the countdown.

## Class countdown API (for the Planner screen)

```ts
import { startClassCountdown, stopClassCountdown, isClassCountdownRunning } from '@/widgets';
```

- `startClassCountdown()` starts today's countdown and turns on auto-start for later school days.
  Resolves `false` when there's no class left today or notifications are off. On iOS, call it while the app is open.
- `stopClassCountdown()` ends it and turns auto-start off.
- Android: `modules/class-countdown` (local Kotlin module) gets the whole day and advances itself with alarms,
  so it needs no JS or network after it starts.
- iOS: the timers tick on their own. The activity is updated whenever the app runs; if a bell passes first,
  it goes stale and shows the next class. Remote updates through APNs (via the nudge server) would need
  `enablePushNotifications` and a paid Apple team.

## IDs

- App: `io.github.yipeee.opengrades` (`ios.bundleIdentifier` and `android.package` in `app.json`).
- Widget extension: `io.github.yipeee.opengrades.ExpoWidgetsTarget`. App group shared by the app and the widgets:
  `group.io.github.yipeee.opengrades`. Both are set in the `expo-widgets` plugin options; change them together with the app ID.
