package expo.modules.classcountdown

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import org.json.JSONObject

/**
 * Shows today's class countdown as an ongoing notification and keeps it current on its own.
 *
 * The app hands over the whole day once (segments with start and end times). From then on this class
 * picks the current class, posts the notification with a count-down chronometer, and sets an alarm
 * for the next bell (or a few minutes ahead, to move the progress bar). No network, no JS.
 *
 * Android 16+ (API 36): Notification.ProgressStyle with one segment per class, requested as a
 * promoted ongoing notification, so it shows as a Live Update (status bar chip + top of the shade).
 * Older versions: a plain ongoing notification with a chronometer and a progress bar.
 */
internal object CountdownNotifier {
  private const val PREFS = "open_grades_class_countdown"
  private const val KEY_DAY = "day"
  const val CHANNEL_ID = "class_countdown"
  private const val NOTIFICATION_ID = 41817
  const val ACTION_TICK = "expo.modules.classcountdown.TICK"
  const val ACTION_STOP = "expo.modules.classcountdown.STOP"
  private const val TICK_MS = 5 * 60 * 1000L
  private const val EXTRA_REQUEST_PROMOTED_ONGOING = "android.requestPromotedOngoing"

  data class Segment(val title: String, val room: String, val period: String, val start: Long, val end: Long, val color: Int)
  data class Day(val accent: Int, val segments: List<Segment>)

  fun save(context: Context, json: String) {
    parse(json) // throws on bad input, before anything is stored
    prefs(context).edit().putString(KEY_DAY, json).apply()
  }

  fun isRunning(context: Context): Boolean = prefs(context).getString(KEY_DAY, null) != null

  fun stop(context: Context) {
    prefs(context).edit().remove(KEY_DAY).apply()
    context.getSystemService(NotificationManager::class.java)?.cancel(NOTIFICATION_ID)
    alarmManager(context)?.cancel(tickIntent(context))
  }

  /** Posts or updates the notification for the current moment and schedules the next update. */
  fun render(context: Context) {
    val json = prefs(context).getString(KEY_DAY, null) ?: return
    val day = try { parse(json) } catch (e: Exception) { stop(context); return }
    val now = System.currentTimeMillis()
    val segments = day.segments.sortedBy { it.start }
    val current = segments.firstOrNull { it.start <= now && now < it.end }
    val next = segments.firstOrNull { it.start > now }
    if (current == null && next == null) {
      stop(context) // day is over
      return
    }

    ensureChannel(context)
    val notification = build(context, day.accent, segments, current, next, now)
    try {
      context.getSystemService(NotificationManager::class.java)?.notify(NOTIFICATION_ID, notification)
    } catch (e: SecurityException) {
      // Notification permission was revoked: nothing to show, stop scheduling.
      stop(context)
      return
    }

    val nextBell = segments.flatMap { listOf(it.start, it.end) }.filter { it > now }.minOrNull() ?: return
    schedule(context, minOf(nextBell, now + TICK_MS))
  }

  private fun build(
    context: Context,
    accent: Int,
    segments: List<Segment>,
    current: Segment?,
    next: Segment?,
    now: Long,
  ): Notification {
    val inClass = current != null
    val focus = current ?: next!!
    val after = segments.firstOrNull { it.start > focus.start }
    val target = if (inClass) focus.end else focus.start
    val title = if (inClass) focus.title else "Next: ${focus.title}"
    val detail = buildString {
      if (focus.room.isNotEmpty()) append("Room ${focus.room} · ")
      append(if (inClass) "ends ${clock(context, focus.end)}" else "starts ${clock(context, focus.start)}")
      if (inClass && after != null) append(" · then ${after.title}")
    }

    val builder = Notification.Builder(context, CHANNEL_ID)
      .setSmallIcon(R.drawable.class_countdown_icon)
      .setContentTitle(title)
      .setContentText(detail)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setShowWhen(true)
      .setWhen(target)
      .setUsesChronometer(true)
      .setChronometerCountDown(true)
      .setCategory(Notification.CATEGORY_PROGRESS)
      .setVisibility(Notification.VISIBILITY_PUBLIC)
      .setContentIntent(openApp(context))
      .addAction(
        Notification.Action.Builder(null, "Stop", stopIntent(context)).build()
      )

    val first = segments.first().start
    val last = segments.last().end
    val elapsedMin = ((now - first).coerceIn(0, last - first) / 60000L).toInt()

    if (Build.VERSION.SDK_INT >= 36) {
      val style = Notification.ProgressStyle().setStyledByProgress(true)
      val parts = mutableListOf<Notification.ProgressStyle.Segment>()
      val points = mutableListOf<Notification.ProgressStyle.Point>()
      var cursor = first
      for (s in segments) {
        if (s.start > cursor) {
          parts += Notification.ProgressStyle.Segment(minutes(s.start - cursor)).setColor(Color.LTGRAY)
        }
        parts += Notification.ProgressStyle.Segment(minutes(s.end - s.start)).setColor(s.color)
        if (s.start > first) points += Notification.ProgressStyle.Point(minutes(s.start - first)).setColor(accent)
        cursor = maxOf(cursor, s.end)
      }
      style.setProgressSegments(parts)
      style.setProgressPoints(points)
      style.setProgress(elapsedMin)
      builder.setStyle(style)
      builder.extras.putBoolean(EXTRA_REQUEST_PROMOTED_ONGOING, true)
    } else {
      val total = minutes(last - first)
      builder.setProgress(total, elapsedMin.coerceAtMost(total), false)
      builder.setColor(accent)
    }
    return builder.build()
  }

  private fun minutes(ms: Long): Int = maxOf(1, (ms / 60000L).toInt())

  private fun clock(context: Context, ms: Long): String =
    android.text.format.DateFormat.getTimeFormat(context).format(java.util.Date(ms))

  private fun parse(json: String): Day {
    val root = JSONObject(json)
    val accent = parseColor(root.optString("accent"), Color.parseColor("#0F766E"))
    val arr = root.getJSONArray("segments")
    val list = ArrayList<Segment>(arr.length())
    for (i in 0 until arr.length()) {
      val o = arr.getJSONObject(i)
      val start = o.getLong("start")
      val end = o.getLong("end")
      require(end > start) { "segment $i ends before it starts" }
      list += Segment(
        title = o.optString("title").take(80),
        room = o.optString("room").take(20),
        period = o.optString("period").take(10),
        start = start,
        end = end,
        color = parseColor(o.optString("color"), accent),
      )
    }
    require(list.isNotEmpty()) { "no segments" }
    require(list.size <= 24) { "too many segments" }
    return Day(accent, list)
  }

  private fun parseColor(value: String?, fallback: Int): Int =
    try { if (value.isNullOrEmpty()) fallback else Color.parseColor(value) } catch (e: IllegalArgumentException) { fallback }

  private fun ensureChannel(context: Context) {
    val nm = context.getSystemService(NotificationManager::class.java) ?: return
    if (nm.getNotificationChannel(CHANNEL_ID) != null) return
    val channel = NotificationChannel(CHANNEL_ID, "Class countdown", NotificationManager.IMPORTANCE_DEFAULT).apply {
      description = "Time left in the current class"
      setSound(null, null)
      enableVibration(false)
      setShowBadge(false)
    }
    nm.createNotificationChannel(channel)
  }

  private fun schedule(context: Context, at: Long) {
    val am = alarmManager(context) ?: return
    val pi = tickIntent(context)
    // Exact when allowed (bells should flip on time); otherwise inexact, which Android may delay a little.
    val exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()
    if (exact) {
      am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
    } else {
      am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
    }
  }

  private fun alarmManager(context: Context) = context.getSystemService(AlarmManager::class.java)

  private fun tickIntent(context: Context): PendingIntent =
    PendingIntent.getBroadcast(
      context,
      1,
      Intent(context, CountdownReceiver::class.java).setAction(ACTION_TICK),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

  private fun stopIntent(context: Context): PendingIntent =
    PendingIntent.getBroadcast(
      context,
      2,
      Intent(context, CountdownReceiver::class.java).setAction(ACTION_STOP),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

  private fun openApp(context: Context): PendingIntent {
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("opengrades://planner"))
      .setPackage(context.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    return PendingIntent.getActivity(context, 3, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
}
