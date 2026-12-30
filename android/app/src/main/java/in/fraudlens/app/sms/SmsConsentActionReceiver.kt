package `in`.fraudlens.app.sms

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationManagerCompat
import `in`.fraudlens.app.data.ApiClientFactory
import `in`.fraudlens.app.data.AppPreferences
import `in`.fraudlens.app.data.ScanMessageRequest
import `in`.fraudlens.app.util.NotificationHelper
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

class SmsConsentActionReceiver : BroadcastReceiver() {
    companion object {
        const val ACTION_CHECK_ONCE = "in.fraudlens.app.SMS_CHECK_ONCE"
        const val ACTION_ALWAYS_CHECK = "in.fraudlens.app.SMS_ALWAYS_CHECK"
        const val ACTION_NO = "in.fraudlens.app.SMS_NO"
        const val EXTRA_SENDER = "sender"
        const val EXTRA_BODY = "body"
        const val EXTRA_NOTIF_ID = "notif_id"
    }

    override fun onReceive(context: Context, intent: Intent) {
        val notifId = intent.getIntExtra(EXTRA_NOTIF_ID, 0)
        val sender = intent.getStringExtra(EXTRA_SENDER).orEmpty()
        val body = intent.getStringExtra(EXTRA_BODY).orEmpty()
        val appCtx = context.applicationContext

        NotificationManagerCompat.from(appCtx).cancel(notifId)

        if (intent.action == ACTION_NO || body.isBlank()) {
            return
        }

        val pendingResult = goAsync()
        CoroutineScope(Dispatchers.IO).launch {
            try {
                val prefs = AppPreferences(appCtx)
                if (intent.action == ACTION_ALWAYS_CHECK) {
                    prefs.setSmsConsent("always")
                }
                val lang = prefs.getLangNow()
                val api = ApiClientFactory.create(prefs.getApiBaseUrlNow())
                val res = api.scanMessage(
                    ScanMessageRequest(
                        text = body,
                        lang = lang,
                        source = "android_sms",
                    )
                )
                val reason = if (lang == "hi") {
                    res.reasons_hi.firstOrNull() ?: res.action_hi
                } else {
                    res.reasons_en.firstOrNull() ?: res.action_en
                }
                NotificationHelper.showSmsRiskVerdict(
                    appCtx,
                    sender,
                    res.level,
                    res.total_score,
                    reason,
                    notifId + 100
                )
            } catch (_: Exception) {
                NotificationHelper.showSmsRiskVerdict(
                    appCtx,
                    sender,
                    "medium",
                    0,
                    "Could not reach FraudLens backend to inspect this message. Avoid clicking links or sharing OTPs.",
                    notifId + 100
                )
            } finally {
                pendingResult.finish()
            }
        }
    }
}
