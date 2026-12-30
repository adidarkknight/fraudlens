package `in`.fraudlens.app.util

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.ContactsContract
import androidx.core.content.ContextCompat

object PhoneUtils {
    private val FLAGGED_PREFIXES = listOf("+91140", "+91160", "+918000", "+92", "+855", "+44", "+1800")

    fun normalizeE164(raw: String): String {
        val cleaned = raw.trim().replace(Regex("[^\\d+]"), "")
        if (cleaned.isEmpty()) return ""
        if (cleaned.startsWith("+")) return cleaned
        val digits = cleaned.replace(Regex("\\D"), "")
        return when {
            digits.length == 10 && digits[0] in "6789" -> "+91$digits"
            digits.length == 11 && digits.startsWith("0") && digits[1] in "6789" -> "+91${digits.substring(1)}"
            digits.length == 12 && digits.startsWith("91") -> "+$digits"
            else -> "+$digits"
        }
    }

    fun matchFlaggedPrefix(e164: String): String? = FLAGGED_PREFIXES.firstOrNull { e164.startsWith(it) }

    /**
     * Checks local ContactsContract. Returns true if the sender is saved in the user's contacts.
     * Saved contacts are NEVER uploaded or analyzed by FraudLens.
     */
    fun isSavedContact(context: Context, rawNumber: String): Boolean {
        val hasPerm = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.READ_CONTACTS
        ) == PackageManager.PERMISSION_GRANTED
        if (!hasPerm || rawNumber.isBlank()) return false

        return try {
            val lookupUri = Uri.withAppendedPath(
                ContactsContract.PhoneLookup.CONTENT_FILTER_URI,
                Uri.encode(rawNumber)
            )
            context.contentResolver.query(
                lookupUri,
                arrayOf(ContactsContract.PhoneLookup._ID),
                null,
                null,
                null
            )?.use { cursor ->
                cursor.moveToFirst()
            } ?: false
        } catch (_: Exception) {
            false
        }
    }
}
