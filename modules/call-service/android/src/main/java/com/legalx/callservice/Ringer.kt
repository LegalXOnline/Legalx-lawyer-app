package com.legalx.callservice

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.Ringtone
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator

/**
 * Rings for an incoming call while the app is open.
 *
 * Uses the phone's ringtone volume and its silent and vibrate modes: a lawyer
 * who silenced the phone in court must not be rung out loud, nor buzzed.
 *
 * Every step runs on the main thread, so start and stop cannot cross.
 */
object Ringer {
  private val main = Handler(Looper.getMainLooper())
  private var ringtone: Ringtone? = null
  private var vibrator: Vibrator? = null
  private val timeUp = Runnable { silence() }

  /** JavaScript timers stop in the background, so the longest ring is held to here. */
  fun start(context: Context, longestSeconds: Int) {
    val app = context.applicationContext
    main.post {
      silence()
      val audio = app.getSystemService(Context.AUDIO_SERVICE) as AudioManager
      if (audio.ringerMode == AudioManager.RINGER_MODE_SILENT) return@post
      if (audio.ringerMode == AudioManager.RINGER_MODE_NORMAL) sound(app)
      vibrate(app)
      main.postDelayed(timeUp, longestSeconds * 1000L)
    }
  }

  fun stop() {
    main.post { silence() }
  }

  private fun sound(context: Context) {
    val uri = Uri.parse("android.resource://${context.packageName}/${R.raw.incoming_call}")
    ringtone = RingtoneManager.getRingtone(context, uri)?.apply {
      audioAttributes = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build()
      // Older phones play it once. It lasts 18 seconds.
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) isLooping = true
      play()
    }
  }

  private fun vibrate(context: Context) {
    val device = context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator ?: return
    if (!device.hasVibrator()) return
    val pattern = longArrayOf(0, 800, 1200)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      device.vibrate(VibrationEffect.createWaveform(pattern, 0))
    } else {
      @Suppress("DEPRECATION")
      device.vibrate(pattern, 0)
    }
    vibrator = device
  }

  private fun silence() {
    main.removeCallbacks(timeUp)
    ringtone?.stop()
    ringtone = null
    vibrator?.cancel()
    vibrator = null
  }
}
