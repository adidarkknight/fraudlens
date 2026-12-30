package `in`.fraudlens.app.sms

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import `in`.fraudlens.app.data.ApiClientFactory
import `in`.fraudlens.app.data.AppPreferences
import `in`.fraudlens.app.data.ScanMessageRequest
import `in`.fraudlens.app.util.NotificationHelper
import `in`.fraudlens.app.util.PhoneUtils
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

class UnknownSmsReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent)
        if (messages.isEmpty()) return

        val sender = messages.first().originatingAddress.orEmpty()
        val body = messages.joinToString("") { it.messageBody.orEmpty() }
        if (sender.isBlank() || body.isBlank()) return

        // HARD PRIVACY RULE: Never upload or analyze SMS from saved contacts.
        if (PhoneUtils.isSavedContact(context, sender)) {
            return
        }

        val pendingResult = goAsync()
        val appCtx = context.applicationContext
        val notifId = (System.currentTimeMillis() and 0xFFFF).toInt()

        CoroutineScope(Dispatchers.IO).launch {
            try {
                val prefs = AppPreferences(appCtx)
                when (prefs.getSmsConsentNow()) {
                    "denied", "revoked" -> {
                        // Respect revoked/denied consent completely.
                    }
                    "always" -> {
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
                        NotificationHelper.showSmsRiskVerdict(appCtx, sender, res.level, res.total_score, reason, notifId)
                    }
                    else -> {
                        // Default "ask": DO NOT upload without user tapping Check once / Always check unknown.
                        NotificationHelper.showUnknownSmsConsentPrompt(appCtx, sender, body, notifId)
                    }
                }
            } catch (_: Exception) {
                // Keep quiet on network failure without silently leaking message content.
            } finally {
                pendingResult.finish()
            }
        }
    }
}
