package `in`.fraudlens.app.data

import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.Header
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.Path
import retrofit2.http.Query
import java.util.concurrent.TimeUnit

data class ScanMessageRequest(
    val text: String,
    val lang: String = "en",
    val source: String = "manual_text",
    val allow_network_link_check: Boolean = true,
)

data class ScanResultDto(
    val scan_id: String?,
    val persisted: Boolean,
    val masked_text: String,
    val total_score: Int,
    val level: String,
    val scam_type: String,
    val reasons_en: List<String>,
    val reasons_hi: List<String>,
    val action_en: String,
    val action_hi: String,
    val ai_used: Boolean,
    val ai_fallback_reason: String?,
)

data class CallLookupDto(
    val number_e164: String,
    val risk_level: String,
    val risk_score: Int,
    val matched_prefix: String?,
    val region_reported: String?,
    val region_disclaimer: String,
    val report_count: Int,
    val tags: List<String>,
    val reasons_en: List<String>,
    val reasons_hi: List<String>,
    val is_demo: Boolean,
)

data class OfflineNumberDto(
    val number_e164: String,
    val risk_level: String,
    val region_reported: String?,
    val report_count: Int,
    val tags: List<String>,
    val is_demo: Boolean,
)

data class OfflineCacheDto(
    val flagged_prefixes: List<String>,
    val numbers: List<OfflineNumberDto>,
    val demo_note: String,
)

data class CallReportRequest(
    val number: String,
    val category: String = "scam_call",
    val description: String? = null,
)

data class AssistantAskRequest(
    val question: String,
    val lang: String = "en",
    val context_summary: String? = null,
)

data class AssistantAskDto(
    val reply: String,
    val lang: String,
    val ai_used: Boolean,
    val ai_fallback_reason: String?,
    val safety_note: String,
)

data class NewsItemDto(
    val id: String,
    val title: String,
    val source_name: String,
    val source_url: String,
    val published_at: String,
    val summary_en: String,
    val summary_hi: String?,
)

data class IpCheckDto(
    val masked_ip: String,
    val ip_hash_short: String,
    val is_private_or_local: Boolean,
    val flagged: Boolean,
    val report_count: Int,
    val risk_level: String,
    val linked_numbers: List<String>,
    val note: String,
    val checked_at: String,
)

data class BreachCheckRequest(
    val email: String,
)

data class BreachItemDto(
    val name: String,
    val breach_date: String?,
    val data_classes: List<String>,
    val description: String,
)

data class BreachCheckDto(
    val email_masked: String,
    val source: String,
    val is_demo: Boolean,
    val breached: Boolean,
    val breach_count: Int,
    val breaches: List<BreachItemDto>,
    val note: String,
)

data class FamilyInviteRequest(
    val invitee_email: String,
)

data class FamilyAcceptRequest(
    val invite_code: String,
    val consent_share_high_risk: Boolean = true,
)

data class FamilyConsentRequest(
    val consent_share_high_risk: Boolean,
)

data class FamilyLinkDto(
    val id: String,
    val direction: String,
    val other_party_label: String,
    val invitee_email_masked: String,
    val invite_code: String,
    val status: String,
    val consent_share_high_risk: Boolean,
    val created_at: String,
    val accepted_at: String?,
)

data class FamilyAlertDto(
    val id: String,
    val family_link_id: String,
    val member_label: String,
    val scam_type: String,
    val risk_score: Int,
    val masked_summary: String,
    val created_at: String,
)

data class VoiceMessageDto(
    val id: String,
    val lang: String,
    val transcript_masked: String,
    val reply_text: String,
    val has_user_audio: Boolean,
    val has_reply_audio: Boolean,
    val audio_reply_error: String?,
    val ai_used: Boolean,
    val created_at: String,
)

interface FraudLensApi {
    @POST("scans/message")
    suspend fun scanMessage(
        @Body req: ScanMessageRequest,
        @Header("Authorization") auth: String? = null,
    ): ScanResultDto

    @GET("calls/lookup")
    suspend fun lookupCall(@Query("number") number: String): CallLookupDto

    @GET("calls/cache")
    suspend fun getOfflineCallCache(): OfflineCacheDto

    @POST("calls/report")
    suspend fun reportScamNumber(@Body req: CallReportRequest): CallLookupDto

    @POST("assistant/ask")
    suspend fun askAssistant(@Body req: AssistantAskRequest): AssistantAskDto

    @GET("news")
    suspend fun getNews(@Query("limit") limit: Int = 8): List<NewsItemDto>

    @GET("network/ip-check")
    suspend fun checkIp(): IpCheckDto

    @POST("breach/check")
    suspend fun checkBreach(@Body req: BreachCheckRequest): BreachCheckDto

    @GET("family/links")
    suspend fun getFamilyLinks(@Header("Authorization") auth: String): List<FamilyLinkDto>

    @POST("family/invite")
    suspend fun inviteFamily(
        @Header("Authorization") auth: String,
        @Body req: FamilyInviteRequest,
    ): FamilyLinkDto

    @POST("family/accept")
    suspend fun acceptFamily(
        @Header("Authorization") auth: String,
        @Body req: FamilyAcceptRequest,
    ): FamilyLinkDto

    @PATCH("family/links/{linkId}/consent")
    suspend fun toggleFamilyConsent(
        @Header("Authorization") auth: String,
        @Path("linkId") linkId: String,
        @Body req: FamilyConsentRequest,
    ): FamilyLinkDto

    @DELETE("family/links/{linkId}")
    suspend fun deleteFamilyLink(
        @Header("Authorization") auth: String,
        @Path("linkId") linkId: String,
    )

    @GET("family/alerts")
    suspend fun getFamilyAlerts(@Header("Authorization") auth: String): List<FamilyAlertDto>

    @GET("assistant/voice-messages")
    suspend fun getVoiceMessages(@Header("Authorization") auth: String): List<VoiceMessageDto>

    @DELETE("assistant/voice-messages/{msgId}")
    suspend fun deleteVoiceMessage(
        @Header("Authorization") auth: String,
        @Path("msgId") msgId: String,
    )
}

object ApiClientFactory {
    fun create(baseUrl: String): FraudLensApi {
        val logging = HttpLoggingInterceptor().apply {
            level = HttpLoggingInterceptor.Level.BASIC
        }
        val okHttp = OkHttpClient.Builder()
            .connectTimeout(6, TimeUnit.SECONDS)
            .readTimeout(25, TimeUnit.SECONDS)
            .addInterceptor(logging)
            .build()

        val normalized = if (baseUrl.endsWith("/")) baseUrl else "$baseUrl/"
        return Retrofit.Builder()
            .baseUrl(normalized)
            .client(okHttp)
            .addConverterFactory(GsonConverterFactory.create())
            .build()
            .create(FraudLensApi::class.java)
    }
}
