package `in`.fraudlens.app.data

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import `in`.fraudlens.app.BuildConfig
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map

private val Context.dataStore by preferencesDataStore(name = "fraudlens_prefs")

class AppPreferences(private val context: Context) {

    companion object {
        val KEY_THEME = stringPreferencesKey("theme_mode") // light | dark
        val KEY_LANG = stringPreferencesKey("lang") // en | hi
        val KEY_SMS_CONSENT = stringPreferencesKey("sms_consent") // ask | always | denied | revoked
        val KEY_CALL_SCREEN_ENABLED = booleanPreferencesKey("call_screen_enabled")
        val KEY_ONBOARDED = booleanPreferencesKey("onboarded")
        val KEY_API_BASE_URL = stringPreferencesKey("api_base_url")
    }

    val themeMode: Flow<String> = context.dataStore.data.map { it[KEY_THEME] ?: "dark" }
    val lang: Flow<String> = context.dataStore.data.map { it[KEY_LANG] ?: "en" }
    val smsConsent: Flow<String> = context.dataStore.data.map { it[KEY_SMS_CONSENT] ?: "ask" }
    val callScreenEnabled: Flow<Boolean> = context.dataStore.data.map { it[KEY_CALL_SCREEN_ENABLED] ?: false }
    val onboarded: Flow<Boolean> = context.dataStore.data.map { it[KEY_ONBOARDED] ?: false }
    val apiBaseUrl: Flow<String> = context.dataStore.data.map { it[KEY_API_BASE_URL] ?: BuildConfig.API_BASE_URL }

    suspend fun getSmsConsentNow(): String = smsConsent.first()
    suspend fun getCallScreenEnabledNow(): Boolean = callScreenEnabled.first()
    suspend fun getLangNow(): String = lang.first()
    suspend fun getApiBaseUrlNow(): String = apiBaseUrl.first()

    suspend fun setThemeMode(mode: String) {
        context.dataStore.edit { it[KEY_THEME] = if (mode == "light") "light" else "dark" }
    }

    suspend fun setLang(value: String) {
        context.dataStore.edit { it[KEY_LANG] = if (value == "hi") "hi" else "en" }
    }

    suspend fun setSmsConsent(state: String) {
        context.dataStore.edit { it[KEY_SMS_CONSENT] = state }
    }

    suspend fun setCallScreenEnabled(enabled: Boolean) {
        context.dataStore.edit { it[KEY_CALL_SCREEN_ENABLED] = enabled }
    }

    suspend fun setOnboarded(value: Boolean) {
        context.dataStore.edit { it[KEY_ONBOARDED] = value }
    }

    suspend fun setApiBaseUrl(url: String) {
        val cleaned = if (url.endsWith("/")) url else "$url/"
        context.dataStore.edit { it[KEY_API_BASE_URL] = cleaned }
    }

    suspend fun clearAll() {
        context.dataStore.edit { it.clear() }
    }
}
