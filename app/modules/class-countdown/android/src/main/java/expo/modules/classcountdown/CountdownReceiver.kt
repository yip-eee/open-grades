package expo.modules.classcountdown

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Wakes at each bell (and every few minutes) to move the countdown on, handles the Stop button, and
 * puts the countdown back after a reboot, an app update or a clock/time zone change (alarms don't survive those).
 */
class CountdownReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      CountdownNotifier.ACTION_STOP -> CountdownNotifier.stop(context)
      CountdownNotifier.ACTION_TICK,
      Intent.ACTION_BOOT_COMPLETED,
      Intent.ACTION_MY_PACKAGE_REPLACED,
      Intent.ACTION_TIME_CHANGED,
      Intent.ACTION_TIMEZONE_CHANGED -> CountdownNotifier.render(context)
    }
  }
}
