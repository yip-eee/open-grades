package expo.modules.classcountdown

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Wakes at each bell (and every few minutes) to move the countdown on; also handles the Stop button. */
class CountdownReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      CountdownNotifier.ACTION_STOP -> CountdownNotifier.stop(context)
      CountdownNotifier.ACTION_TICK -> CountdownNotifier.render(context)
    }
  }
}
