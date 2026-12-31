package `in`.fraudlens.app.data

import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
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

interface FraudLensApi {
    @POST("scans/message")
    suspend fun scanMessage(@Body req: ScanMessageRequest): ScanResultDto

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
