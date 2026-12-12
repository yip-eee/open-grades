# Widgets and Live Activities

Built with `expo-widgets` (SwiftUI on iOS, Jetpack Compose on Android via Expo UI).
Planned for the MVP:

- Class countdown: iOS Live Activity + Dynamic Island; Android 16 Live Update (ProgressStyle) or an ongoing countdown notification on older versions (needs a small Kotlin Expo module).
- Grades, next class, GPA and recent-changes widgets (home screen on both; lock screen on iOS).

Widgets read a small JSON blob that `sync/refresh.ts` writes after each refresh; they never call the portal themselves.
