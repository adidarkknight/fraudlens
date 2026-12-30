package `in`.fraudlens.app.calls

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationManagerCompat
import `in`.fraudlens.app.data.ApiClientFactory
import `in`.fraudlens.app.data.AppPreferences
import `in`.fraudlens.app.data.BlockedNumberEntity
import `in`.fraudlens.app.data.CallReportRequest
import `in`.fraudlens.app.data.FraudLensDatabase
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

class CallActionReceiver : BroadcastReceiver() {
    companion object {
        const val ACTION_BLOCK_NEXT = "in.fraudlens.app.CALL_BLOCK_NEXT"
        const val ACTION_REPORT = "in.fraudlens.app.CALL_REPORT"
        const val EXTRA_NUMBER = "number"
        const val EXTRA_NOTIF_ID = "notif_id"
    }

    override fun onReceive(context: Context, intent: Intent) {
        val number = intent.getStringExtra(EXTRA_NUMBER).orEmpty()
        val notifId = intent.getIntExtra(EXTRA_NOTIF_ID, 0)
        val appCtx = context.applicationContext
        NotificationManagerCompat.from(appCtx).cancel(notifId)
        if (number.isBlank()) return

        val pendingResult = goAsync()
        CoroutineScope(Dispatchers.IO).launch {
            try {
                when (intent.action) {
                    ACTION_BLOCK_NEXT -> {
                        FraudLensDatabase.get(appCtx).dao().blockNumber(BlockedNumberEntity(numberE164 = number))
                    }
                    ACTION_REPORT -> {
                        val prefs = AppPreferences(appCtx)
                        val api = ApiClientFactory.create(prefs.getApiBaseUrlNow())
                        api.reportScamNumber(CallReportRequest(number = number, category = "scam_call"))
                    }
                }
            } catch (_: Exception) {
                // Report retry can be triggered manually from Call Flags screen
            } finally {
                pendingResult.finish()
            }
        }
    }
}
