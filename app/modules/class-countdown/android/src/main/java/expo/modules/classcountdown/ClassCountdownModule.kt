package expo.modules.classcountdown

import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class ClassCountdownModule : Module() {
  private val context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("ClassCountdown")

    /** Starts (or replaces) today's countdown. `dayJson` = { accent, segments: [{ title, room, period, start, end, color }] }. */
    Function("start") { dayJson: String ->
      try {
        CountdownNotifier.save(context, dayJson)
      } catch (e: Exception) {
        throw CodedException("ERR_BAD_DAY", "Class countdown data is invalid: ${e.message}", e)
      }
      CountdownNotifier.render(context)
      CountdownNotifier.isRunning(context)
    }

    Function("stop") {
      CountdownNotifier.stop(context)
    }

    Function("isRunning") {
      CountdownNotifier.isRunning(context)
    }
  }
}
