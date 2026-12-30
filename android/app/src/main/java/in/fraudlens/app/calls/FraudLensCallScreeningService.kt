package `in`.fraudlens.app.calls

import android.telecom.Call
import android.telecom.CallScreeningService
import `in`.fraudlens.app.data.AppPreferences
import `in`.fraudlens.app.data.CallAlertEntity
import `in`.fraudlens.app.data.FraudLensDatabase
import `in`.fraudlens.app.util.NotificationHelper
import `in`.fraudlens.app.util.PhoneUtils
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeoutOrNull

/**
 * Android CallScreeningService (API 29+).
 *
 * CRITICAL ANDROID CONTRACT:
 * Telecom waits at most 5 seconds for respondToCall() before letting the call ring.
 * Therefore we query ONLY the local Room offline cache here (max 1500ms guard) —
 * NO network calls inside onScreenCall() and ZERO call audio recording.
 */
class FraudLensCallScreeningService : CallScreeningService() {

    override fun onScreenCall(callDetails: Call.Details) {
        if (callDetails.callDirection != Call.Details.DIRECTION_INCOMING) {
            respondToCall(callDetails, CallResponse.Builder().build())
            return
        }

        val rawNumber = callDetails.handle?.schemeSpecificPart.orEmpty()
        val e164 = PhoneUtils.normalizeE164(rawNumber)
        if (e164.isBlank()) {
            respondToCall(callDetails, CallResponse.Builder().build())
            return
        }

        // Skip saved contacts completely.
        if (PhoneUtils.isSavedContact(this, rawNumber)) {
            respondToCall(callDetails, CallResponse.Builder().build())
            return
        }

        // Fast local-only Room DB check (hard timeout well below Android's 5s limit)
        val localResult = runBlocking(Dispatchers.IO) {
            withTimeoutOrNull(1500L) {
                val prefs = AppPreferences(applicationContext)
                if (!prefs.getCallScreenEnabledNow()) return@withTimeoutOrNull null
                val dao = FraudLensDatabase.get(applicationContext).dao()
                val blocked = dao.isBlocked(e164)
                val flagged = dao.findFlagged(e164)
                Pair(blocked, flagged)
            }
        }

        if (localResult == null) {
            respondToCall(callDetails, CallResponse.Builder().build())
            return
        }

        val (isBlockedByUser, flagged) = localResult
        val prefixMatch = PhoneUtils.matchFlaggedPrefix(e164)

        val responseBuilder = CallResponse.Builder()
        if (isBlockedByUser) {
            responseBuilder
                .setDisallowCall(true)
                .setRejectCall(true)
                .setSkipCallLog(false)
                .setSkipNotification(false)
        }
        // ALWAYS call respondToCall immediately within 5 seconds
        respondToCall(callDetails, responseBuilder.build())

        // Fire async notification + local log outside the Telecom blocking window
        if (flagged != null || prefixMatch != null || isBlockedByUser) {
            val level = when {
                isBlockedByUser -> "high"
                flagged != null -> flagged.riskLevel
                else -> "medium"
            }
            val isDemo = flagged?.isDemo == true
            val region = flagged?.regionReported?.let { " Reported region: $it (not live location)." } ?: ""
            val summary = when {
                isBlockedByUser -> "Blocked from your personal FraudLens blocklist."
                flagged != null -> "Matches offline flagged scam database (${flagged.reportCount} reports).$region"
                else -> "Prefix $prefixMatch is commonly linked with unsolicited or spoofing calls."
            }
            val notifId = (System.currentTimeMillis() and 0xFFFF).toInt()
            NotificationHelper.showCallRiskWarning(applicationContext, e164, level, summary, isDemo, notifId)

            CoroutineScope(Dispatchers.IO).launch {
                FraudLensDatabase.get(applicationContext).dao().insertCallAlert(
                    CallAlertEntity(
                        numberE164 = e164,
                        riskLevel = level,
                        reason = summary,
                        regionReported = flagged?.regionReported,
                        isDemo = isDemo,
                    )
                )
            }
        }
    }
}
