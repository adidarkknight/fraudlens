package `in`.fraudlens.app.util

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import `in`.fraudlens.app.MainActivity
import `in`.fraudlens.app.R
import `in`.fraudlens.app.calls.CallActionReceiver
import `in`.fraudlens.app.sms.SmsConsentActionReceiver

object NotificationHelper {
    const val CHANNEL_SMS = "fraudlens_sms_alerts"
    const val CHANNEL_CALLS = "fraudlens_call_alerts"

    fun createChannels(context: Context) {
        val mgr = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val smsChannel = NotificationChannel(
            CHANNEL_SMS,
            context.getString(R.string.channel_sms_name),
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = context.getString(R.string.channel_sms_desc)
        }
        val callChannel = NotificationChannel(
            CHANNEL_CALLS,
            context.getString(R.string.channel_calls_name),
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = context.getString(R.string.channel_calls_desc)
        }
        mgr.createNotificationChannel(smsChannel)
        mgr.createNotificationChannel(callChannel)
    }

    private fun canPost(context: Context): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
    }

    fun showUnknownSmsConsentPrompt(context: Context, sender: String, body: String, notifId: Int) {
        if (!canPost(context)) return

        fun actionIntent(action: String, reqCode: Int): PendingIntent {
            val intent = Intent(context, SmsConsentActionReceiver::class.java).apply {
                this.action = action
                putExtra(SmsConsentActionReceiver.EXTRA_SENDER, sender)
                putExtra(SmsConsentActionReceiver.EXTRA_BODY, body)
                putExtra(SmsConsentActionReceiver.EXTRA_NOTIF_ID, notifId)
            }
            return PendingIntent.getBroadcast(
                context,
                reqCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }

        val notif = NotificationCompat.Builder(context, CHANNEL_SMS)
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle(context.getString(R.string.unknown_sms_title))
            .setContentText("From $sender — message stays on your phone unless you approve.")
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .addAction(0, context.getString(R.string.action_check_once), actionIntent(SmsConsentActionReceiver.ACTION_CHECK_ONCE, notifId + 1))
            .addAction(0, context.getString(R.string.action_always_check), actionIntent(SmsConsentActionReceiver.ACTION_ALWAYS_CHECK, notifId + 2))
            .addAction(0, context.getString(R.string.action_no), actionIntent(SmsConsentActionReceiver.ACTION_NO, notifId + 3))
            .build()

        NotificationManagerCompat.from(context).notify(notifId, notif)
    }

    fun showSmsRiskVerdict(context: Context, sender: String, level: String, score: Int, reason: String, notifId: Int) {
        if (!canPost(context)) return
        val label = when (level.lowercase()) {
            "high" -> "HIGH RISK"
            "medium" -> "MEDIUM RISK"
            else -> "LOW RISK"
        }
        val openIntent = PendingIntent.getActivity(
            context,
            notifId,
            Intent(context, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val notif = NotificationCompat.Builder(context, CHANNEL_SMS)
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle("$label ($score/100) · $sender")
            .setContentText(reason)
            .setStyle(NotificationCompat.BigTextStyle().bigText(reason))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setContentIntent(openIntent)
            .setAutoCancel(true)
            .build()

        NotificationManagerCompat.from(context).notify(notifId, notif)
    }

    fun showCallRiskWarning(
        context: Context,
        e164: String,
        level: String,
        summary: String,
        isDemo: Boolean,
        notifId: Int
    ) {
        if (!canPost(context)) return
        val demoTag = if (isDemo) " [DEMO]" else ""
        val title = when (level.lowercase()) {
            "high" -> "HIGH RISK CALL$demoTag · $e164"
            "medium" -> "MEDIUM RISK CALL$demoTag · $e164"
            else -> "Unknown caller$demoTag · $e164"
        }

        val detailsPi = PendingIntent.getActivity(
            context,
            notifId + 1,
            Intent(context, MainActivity::class.java).apply { putExtra("route", "calls") },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        fun actionPi(action: String, code: Int): PendingIntent {
            val intent = Intent(context, CallActionReceiver::class.java).apply {
                this.action = action
                putExtra(CallActionReceiver.EXTRA_NUMBER, e164)
                putExtra(CallActionReceiver.EXTRA_NOTIF_ID, notifId)
            }
            return PendingIntent.getBroadcast(
                context,
                code,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }

        val notif = NotificationCompat.Builder(context, CHANNEL_CALLS)
            .setSmallIcon(android.R.drawable.ic_menu_call)
            .setContentTitle(title)
            .setContentText(summary)
            .setStyle(NotificationCompat.BigTextStyle().bigText(summary))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .addAction(0, context.getString(R.string.action_check_details), detailsPi)
            .addAction(0, context.getString(R.string.action_block_next), actionPi(CallActionReceiver.ACTION_BLOCK_NEXT, notifId + 2))
            .addAction(0, context.getString(R.string.action_report), actionPi(CallActionReceiver.ACTION_REPORT, notifId + 3))
            .build()

        NotificationManagerCompat.from(context).notify(notifId, notif)
    }
}
