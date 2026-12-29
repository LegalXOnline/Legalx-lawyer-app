package com.legalx.securescreen

import android.view.WindowManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Keeps the current screen out of screenshots, screen recordings and the
 * picture Android saves for the recent-apps list. Used where bank and tax
 * numbers are shown.
 */
class SecureScreenModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SecureScreen")

    Function("setSecure") { secure: Boolean ->
      val activity = appContext.currentActivity ?: return@Function false
      activity.runOnUiThread {
        if (secure) activity.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        else activity.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
      }
      true
    }
  }
}
