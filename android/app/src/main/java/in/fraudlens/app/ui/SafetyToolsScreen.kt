package `in`.fraudlens.app.ui

import android.content.Intent
import android.net.Uri
import android.speech.tts.TextToSpeech
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import `in`.fraudlens.app.data.ApiClientFactory
import `in`.fraudlens.app.data.AssistantAskDto
import `in`.fraudlens.app.data.AssistantAskRequest
import `in`.fraudlens.app.data.AuthHelper
import `in`.fraudlens.app.data.BreachCheckDto
import `in`.fraudlens.app.data.BreachCheckRequest
import `in`.fraudlens.app.data.FamilyAcceptRequest
import `in`.fraudlens.app.data.FamilyAlertDto
import `in`.fraudlens.app.data.FamilyConsentRequest
import `in`.fraudlens.app.data.FamilyInviteRequest
import `in`.fraudlens.app.data.FamilyLinkDto
import `in`.fraudlens.app.data.IpCheckDto
import `in`.fraudlens.app.data.NewsItemDto
import `in`.fraudlens.app.data.ScanMessageRequest
import `in`.fraudlens.app.data.ScanResultDto
import `in`.fraudlens.app.data.VoiceMessageDto
import `in`.fraudlens.app.ui.theme.HighRiskRed
import `in`.fraudlens.app.ui.theme.LowRiskGreen
import `in`.fraudlens.app.ui.theme.MediumRiskAmber
import kotlinx.coroutines.launch
import retrofit2.HttpException
import java.util.Locale

@Composable
fun SafetyToolsScreen(apiBaseUrl: String, hi: Boolean) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var question by remember { mutableStateOf("") }
    var askBusy by remember { mutableStateOf(false) }
    var askReply by remember { mutableStateOf<AssistantAskDto?>(null) }
    var askError by remember { mutableStateOf<String?>(null) }

    var ipBusy by remember { mutableStateOf(false) }
    var ipResult by remember { mutableStateOf<IpCheckDto?>(null) }
    var ipError by remember { mutableStateOf<String?>(null) }

    var breachEmail by remember { mutableStateOf("") }
    var breachBusy by remember { mutableStateOf(false) }
    var breachResult by remember { mutableStateOf<BreachCheckDto?>(null) }
    var breachNote by remember { mutableStateOf<String?>(null) }

    var newsBusy by remember { mutableStateOf(false) }
    var newsItems by remember { mutableStateOf<List<NewsItemDto>>(emptyList()) }
    var newsError by remember { mutableStateOf<String?>(null) }

    // Payment Guard state
    var pgPayee by remember { mutableStateOf("") }
    var pgAmount by remember { mutableStateOf("") }
    var pgNote by remember { mutableStateOf("") }
    var pgBusy by remember { mutableStateOf(false) }
    var pgResult by remember { mutableStateOf<ScanResultDto?>(null) }
    var pgError by remember { mutableStateOf<String?>(null) }
    var showGuardModal by remember { mutableStateOf(false) }
    var pgDecision by remember { mutableStateOf<String?>(null) }

    // UPI Payee Check state
    var upiRaw by remember { mutableStateOf("") }
    var upiParsed by remember { mutableStateOf<Map<String, String>?>(null) }
    var upiError by remember { mutableStateOf<String?>(null) }

    var ttsReady by remember { mutableStateOf(false) }

    // Family Protect & Voice Messages state (requires Firebase sign-in)
    var familyEmail by remember { mutableStateOf("") }
    var familyCode by remember { mutableStateOf("") }
    var familyLinks by remember { mutableStateOf<List<FamilyLinkDto>>(emptyList()) }
    var familyAlerts by remember { mutableStateOf<List<FamilyAlertDto>>(emptyList()) }
    var voiceMessages by remember { mutableStateOf<List<VoiceMessageDto>>(emptyList()) }
    var accountSyncMsg by remember { mutableStateOf<String?>(null) }
    var accountSyncBusy by remember { mutableStateOf(false) }
    val tts = remember {
        var engine: TextToSpeech? = null
        engine = TextToSpeech(context) { status ->
            if (status == TextToSpeech.SUCCESS) {
                engine?.language = if (hi) Locale("hi", "IN") else Locale("en", "IN")
                ttsReady = true
            }
        }
        engine
    }
    DisposableEffect(Unit) {
        onDispose { tts.shutdown() }
    }

    fun speakOut(msg: String) {
        if (ttsReady) {
            tts.language = if (hi) Locale("hi", "IN") else Locale("en", "IN")
            tts.speak(msg, TextToSpeech.QUEUE_FLUSH, null, "fraudlens_tts")
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text(
                if (hi) "Ask FraudLens और सुरक्षा टूल्स" else "Ask FraudLens & Safety Tools",
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Bold
            )
            Text(
                if (hi) "AI सुरक्षा सलाह, IP जाँच, डेटा ब्रीच जाँच और ताज़ा साइबर फ्रॉड समाचार।"
                else "AI safety guidance, IP safety check, data breach check, and real Indian cyber-fraud news.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }

        // 1. Ask FraudLens
        item {
            Card {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(if (hi) "1. Ask FraudLens (AI सुरक्षा सहायक)" else "1. Ask FraudLens (AI Safety Assistant)", fontWeight = FontWeight.SemiBold)
                    OutlinedTextField(
                        value = question,
                        onValueChange = { question = it },
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text(if (hi) "कोई संदिग्ध स्थिति पूछें…" else "Ask about a suspicious message, call, or UPI request…") }
                    )
                    Button(
                        enabled = question.isNotBlank() && !askBusy,
                        onClick = {
                            askBusy = true
                            askError = null
                            scope.launch {
                                try {
                                    askReply = ApiClientFactory.create(apiBaseUrl).askAssistant(
                                        AssistantAskRequest(question = question.trim(), lang = if (hi) "hi" else "en")
                                    )
                                } catch (e: Exception) {
                                    askError = e.message ?: "Failed to reach assistant"
                                } finally {
                                    askBusy = false
                                }
                            }
                        },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(if (askBusy) (if (hi) "पूछ रहे हैं…" else "Asking…") else (if (hi) "FraudLens से पूछें" else "Ask FraudLens"))
                    }
                    askError?.let { Text(it, color = HighRiskRed, style = MaterialTheme.typography.bodySmall) }
                    askReply?.let { res ->
                        Text(res.reply, style = MaterialTheme.typography.bodyMedium)
                        Text(res.safety_note, style = MaterialTheme.typography.labelSmall, color = LowRiskGreen)
                    }
                }
            }
        }

        // 2. Network / IP Check
        item {
            Card {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(if (hi) "2. नेटवर्क / IP सुरक्षा जाँच" else "2. Network / IP Safety Check", fontWeight = FontWeight.SemiBold)
                    OutlinedButton(
                        enabled = !ipBusy,
                        onClick = {
                            ipBusy = true
                            ipError = null
                            scope.launch {
                                try {
                                    ipResult = ApiClientFactory.create(apiBaseUrl).checkIp()
                                } catch (e: Exception) {
                                    ipError = e.message ?: "IP check failed"
                                } finally {
                                    ipBusy = false
                                }
                            }
                        },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(if (ipBusy) (if (hi) "जाँच जारी…" else "Checking…") else (if (hi) "मेरा IP जाँचें" else "Check Current IP"))
                    }
                    ipError?.let { Text(it, color = HighRiskRed, style = MaterialTheme.typography.bodySmall) }
                    ipResult?.let { ip ->
                        Text("IP: ${ip.masked_ip} · Risk: ${ip.risk_level.uppercase()} (${ip.report_count} reports)", fontWeight = FontWeight.Medium)
                        Text(ip.note, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        }

        // 3. Data Breach Check (honest 503 if HIBP_API_KEY is not configured)
        item {
            Card {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(if (hi) "3. डेटा ब्रीच जाँच (ईमेल)" else "3. Data Breach Check (Email)", fontWeight = FontWeight.SemiBold)
                    OutlinedTextField(
                        value = breachEmail,
                        onValueChange = { breachEmail = it },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true,
                        label = { Text(if (hi) "ईमेल पता" else "Email address") }
                    )
                    OutlinedButton(
                        enabled = breachEmail.isNotBlank() && !breachBusy,
                        onClick = {
                            breachBusy = true
                            breachNote = null
                            breachResult = null
                            scope.launch {
                                try {
                                    breachResult = ApiClientFactory.create(apiBaseUrl).checkBreach(
                                        BreachCheckRequest(email = breachEmail.trim())
                                    )
                                } catch (e: HttpException) {
                                    breachNote = if (e.code() == 503) {
                                        if (hi) "डेटा ब्रीच सेवा (HIBP_API_KEY) सर्वर पर कॉन्फ़िगर नहीं है — कोई नकली परिणाम नहीं दिखाया गया।"
                                        else "Breach check service (HIBP_API_KEY) is not configured on this server (HTTP 503 — no fake data)."
                                    } else {
                                        "HTTP ${e.code()}: ${e.message()}"
                                    }
                                } catch (e: Exception) {
                                    breachNote = e.message ?: "Breach check failed"
                                } finally {
                                    breachBusy = false
                                }
                            }
                        },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(if (breachBusy) (if (hi) "जाँच जारी…" else "Checking…") else (if (hi) "ब्रीच जाँचें" else "Check Email Breach"))
                    }
                    breachNote?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                    breachResult?.let { br ->
                        Text("${br.email_masked}: ${if (br.breached) "${br.breach_count} breach(es)" else "No breaches found"}", fontWeight = FontWeight.Medium)
                        Text(br.note, style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }

        // 4. Payment Guard (pause before paying)
        item {
            Card {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(if (hi) "4. पेमेंट गार्ड (भुगतान से पहले जाँच)" else "4. Payment Guard (Pause Before Paying)", fontWeight = FontWeight.SemiBold)
                    OutlinedTextField(
                        value = pgPayee,
                        onValueChange = { pgPayee = it },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true,
                        label = { Text(if (hi) "प्राप्तकर्ता नाम या UPI ID" else "Payee name or UPI ID") }
                    )
                    OutlinedTextField(
                        value = pgAmount,
                        onValueChange = { pgAmount = it },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true,
                        label = { Text(if (hi) "राशि (₹, वैकल्पिक)" else "Amount (₹, optional)") }
                    )
                    OutlinedTextField(
                        value = pgNote,
                        onValueChange = { pgNote = it },
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text(if (hi) "संदेश / कारण (वैकल्पिक)" else "Message / reason (optional)") }
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        Button(
                            enabled = pgPayee.isNotBlank() && !pgBusy,
                            onClick = {
                                pgBusy = true
                                pgError = null
                                pgDecision = null
                                val combined = listOfNotNull(
                                    "Payment check to payee: ${pgPayee.trim()}",
                                    pgAmount.trim().takeIf { it.isNotEmpty() }?.let { "Amount: ₹$it" },
                                    pgNote.trim().takeIf { it.isNotEmpty() }?.let { "Message/note: $it" },
                                ).joinToString("\n")
                                scope.launch {
                                    try {
                                        val auth = AuthHelper.getBearerToken()
                                        val res = ApiClientFactory.create(apiBaseUrl).scanMessage(
                                            req = ScanMessageRequest(text = combined, lang = if (hi) "hi" else "en"),
                                            auth = auth,
                                        )
                                        pgResult = res
                                        if (res.total_score >= 70) showGuardModal = true
                                    } catch (e: Exception) {
                                        pgError = e.message ?: "Payment check failed"
                                    } finally {
                                        pgBusy = false
                                    }
                                }
                            },
                            modifier = Modifier.weight(1f)
                        ) {
                            Text(if (pgBusy) "…" else (if (hi) "जोखिम जाँचें" else "Check Risk"))
                        }
                        OutlinedButton(
                            enabled = pgPayee.isNotBlank(),
                            onClick = {
                                val amtPart = pgAmount.trim().takeIf { it.isNotEmpty() }?.let { ", rupees $it" } ?: ""
                                speakOut(
                                    if (hi) "आप ${pgPayee.trim()} को भुगतान करने वाले हैं। नाम और UPI ID दोबारा जाँच लें।"
                                    else "You are about to pay ${pgPayee.trim()}$amtPart. Confirm the payee name and UPI ID."
                                )
                            }
                        ) {
                            Text(if (hi) "सुनें" else "Speak")
                        }
                    }
                    pgError?.let { Text(it, color = HighRiskRed, style = MaterialTheme.typography.bodySmall) }
                    pgResult?.let { res ->
                        val color = when (res.level.lowercase()) {
                            "high" -> HighRiskRed
                            "medium" -> MediumRiskAmber
                            else -> LowRiskGreen
                        }
                        Text("${res.level.uppercase()} · ${res.total_score}/100 (${res.scam_type})", color = color, fontWeight = FontWeight.Bold)
                        Text(if (hi) res.action_hi else res.action_en, style = MaterialTheme.typography.bodySmall)
                    }
                    pgDecision?.let { Text(it, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.secondary) }
                }
            }
        }

        // 5. UPI Payee Check (QR / URI parser)
        item {
            Card {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(if (hi) "5. UPI QR / लिंक प्राप्तकर्ता जाँच" else "5. UPI Payee Check (QR / Link Parser)", fontWeight = FontWeight.SemiBold)
                    OutlinedTextField(
                        value = upiRaw,
                        onValueChange = { upiRaw = it },
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text("upi://pay?pa=...&pn=...") }
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            enabled = upiRaw.isNotBlank(),
                            onClick = {
                                upiError = null
                                upiParsed = null
                                val trimmed = upiRaw.trim()
                                if (!trimmed.lowercase().startsWith("upi://pay")) {
                                    upiError = if (hi) "मान्य upi://pay लिंक पेस्ट करें।" else "Paste a valid upi://pay link."
                                } else {
                                    val uri = Uri.parse(trimmed)
                                    val pa = uri.getQueryParameter("pa")?.trim().orEmpty()
                                    val pn = uri.getQueryParameter("pn")?.trim().orEmpty()
                                    if (pa.isEmpty() && pn.isEmpty()) {
                                        upiError = if (hi) "UPI ID या नाम नहीं मिला।" else "No payee ID or name found in URI."
                                    } else {
                                        val map = mapOf(
                                            "pa" to (pa.ifEmpty { "Not listed" }),
                                            "pn" to (pn.ifEmpty { "No payee name" }),
                                            "am" to (uri.getQueryParameter("am")?.trim() ?: "Not fixed"),
                                            "tn" to (uri.getQueryParameter("tn")?.trim() ?: "None"),
                                        )
                                        upiParsed = map
                                        speakOut(
                                            if (hi) "QR में नाम ${map["pn"]}, UPI आईडी ${map["pa"]}। PIN डालने से पहले अपने UPI ऐप में नाम मिलाएँ।"
                                            else "Payee ${map["pn"]}, UPI ID ${map["pa"]}. Match this name in your UPI app before entering your PIN."
                                        )
                                    }
                                }
                            }
                        ) {
                            Text(if (hi) "जाँचें और सुनें" else "Inspect & Speak")
                        }
                    }
                    upiError?.let { Text(it, color = HighRiskRed, style = MaterialTheme.typography.bodySmall) }
                    upiParsed?.let { info ->
                        Text("Payee: ${info["pn"]} · UPI ID: ${info["pa"]}", fontWeight = FontWeight.Medium)
                        Text("Amount: ${info["am"]} · Note: ${info["tn"]}", style = MaterialTheme.typography.bodySmall)
                        Text(
                            if (hi) "चेतावनी: QR का नाम सत्यापित नहीं होता। PIN डालने से पहले अपने UPI ऐप में नाम मिलाएँ।"
                            else "Warning: QR payee name is unverified. Always match the name shown in your UPI app before entering PIN.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MediumRiskAmber
                        )
                    }
                }
            }
        }

        // 6. Cyber-Fraud News
        item {
            Card {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(if (hi) "6. साइबर-फ्रॉड समाचार" else "6. Cyber-Fraud News", fontWeight = FontWeight.SemiBold)
                        OutlinedButton(
                            enabled = !newsBusy,
                            onClick = {
                                newsBusy = true
                                newsError = null
                                scope.launch {
                                    try {
                                        newsItems = ApiClientFactory.create(apiBaseUrl).getNews(limit = 6)
                                    } catch (e: Exception) {
                                        newsError = e.message ?: "Failed to load news"
                                    } finally {
                                        newsBusy = false
                                    }
                                }
                            }
                        ) {
                            Text(if (newsBusy) "…" else (if (hi) "लोड करें" else "Load News"))
                        }
                    }
                    newsError?.let { Text(it, color = HighRiskRed, style = MaterialTheme.typography.bodySmall) }
                }
            }
        }

        items(newsItems) { item ->
            Card {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(item.title, fontWeight = FontWeight.SemiBold)
                    Text("${item.source_name}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.secondary)
                    Text(if (hi && !item.summary_hi.isNullOrBlank()) item.summary_hi else item.summary_en, style = MaterialTheme.typography.bodySmall)
                    OutlinedButton(onClick = {
                        context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(item.source_url)))
                    }) {
                        Text(if (hi) "स्रोत खोलें" else "Open Source")
                    }
                }
            }
        }

        // 7. Family Protect & Encrypted Voice Messages
        item {
            Card {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        if (hi) "7. फ़ैमिली प्रोटेक्ट और वॉइस संदेश" else "7. Family Protect & Voice Messages",
                        fontWeight = FontWeight.SemiBold
                    )
                    val signedIn = AuthHelper.currentUser() != null
                    if (!signedIn) {
                        Text(
                            if (hi) "फ़ैमिली प्रोटेक्ट और एन्क्रिप्टेड वॉइस संदेश देखने के लिए Settings में साइन-इन करें।"
                            else "Sign in via Settings (Google or Email) to manage Family Protect links & encrypted Voice Messages.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    } else {
                        Button(
                            enabled = !accountSyncBusy,
                            onClick = {
                                accountSyncBusy = true
                                accountSyncMsg = null
                                scope.launch {
                                    try {
                                        val auth = AuthHelper.getBearerToken() ?: throw IllegalStateException("Not signed in")
                                        val api = ApiClientFactory.create(apiBaseUrl)
                                        familyLinks = api.getFamilyLinks(auth)
                                        familyAlerts = api.getFamilyAlerts(auth)
                                        voiceMessages = api.getVoiceMessages(auth)
                                        accountSyncMsg = "Loaded ${familyLinks.size} link(s), ${familyAlerts.size} alert(s), ${voiceMessages.size} voice msg(s)."
                                    } catch (e: Exception) {
                                        accountSyncMsg = e.message ?: "Failed to load account data"
                                    } finally {
                                        accountSyncBusy = false
                                    }
                                }
                            },
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(if (accountSyncBusy) "…" else (if (hi) "फ़ैमिली और वॉइस संदेश लोड करें" else "Sync Family & Voice Messages"))
                        }

                        OutlinedTextField(
                            value = familyEmail,
                            onValueChange = { familyEmail = it },
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true,
                            label = { Text(if (hi) "परिवार सदस्य का ईमेल" else "Invite family member email") }
                        )
                        OutlinedButton(
                            enabled = familyEmail.isNotBlank() && !accountSyncBusy,
                            onClick = {
                                accountSyncBusy = true
                                scope.launch {
                                    try {
                                        val auth = AuthHelper.getBearerToken() ?: throw IllegalStateException("Not signed in")
                                        val api = ApiClientFactory.create(apiBaseUrl)
                                        val created = api.inviteFamily(auth, FamilyInviteRequest(familyEmail.trim()))
                                        familyEmail = ""
                                        familyLinks = api.getFamilyLinks(auth)
                                        accountSyncMsg = "Invite created: code ${created.invite_code}"
                                    } catch (e: Exception) {
                                        accountSyncMsg = e.message ?: "Invite failed"
                                    } finally {
                                        accountSyncBusy = false
                                    }
                                }
                            },
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(if (hi) "निमंत्रण भेजें" else "Send Family Invite")
                        }

                        OutlinedTextField(
                            value = familyCode,
                            onValueChange = { familyCode = it },
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true,
                            label = { Text(if (hi) "निमंत्रण कोड स्वीकार करें (FL-...)" else "Accept invite code (FL-...)") }
                        )
                        OutlinedButton(
                            enabled = familyCode.isNotBlank() && !accountSyncBusy,
                            onClick = {
                                accountSyncBusy = true
                                scope.launch {
                                    try {
                                        val auth = AuthHelper.getBearerToken() ?: throw IllegalStateException("Not signed in")
                                        val api = ApiClientFactory.create(apiBaseUrl)
                                        api.acceptFamily(auth, FamilyAcceptRequest(familyCode.trim(), consent_share_high_risk = true))
                                        familyCode = ""
                                        familyLinks = api.getFamilyLinks(auth)
                                        accountSyncMsg = "Invite accepted."
                                    } catch (e: Exception) {
                                        accountSyncMsg = e.message ?: "Accept failed"
                                    } finally {
                                        accountSyncBusy = false
                                    }
                                }
                            },
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(if (hi) "कोड स्वीकार करें" else "Accept Family Code")
                        }

                        accountSyncMsg?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.secondary) }

                        familyLinks.forEach { link ->
                            Text("• ${link.other_party_label} (${link.status}) · Code: ${link.invite_code}", style = MaterialTheme.typography.bodySmall)
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedButton(onClick = {
                                    scope.launch {
                                        try {
                                            val auth = AuthHelper.getBearerToken() ?: return@launch
                                            val api = ApiClientFactory.create(apiBaseUrl)
                                            api.toggleFamilyConsent(auth, link.id, FamilyConsentRequest(!link.consent_share_high_risk))
                                            familyLinks = api.getFamilyLinks(auth)
                                        } catch (e: Exception) {
                                            accountSyncMsg = e.message
                                        }
                                    }
                                }) {
                                    Text(if (link.consent_share_high_risk) "Sharing ON" else "Sharing OFF")
                                }
                                OutlinedButton(onClick = {
                                    scope.launch {
                                        try {
                                            val auth = AuthHelper.getBearerToken() ?: return@launch
                                            val api = ApiClientFactory.create(apiBaseUrl)
                                            api.deleteFamilyLink(auth, link.id)
                                            familyLinks = api.getFamilyLinks(auth)
                                        } catch (e: Exception) {
                                            accountSyncMsg = e.message
                                        }
                                    }
                                }) {
                                    Text(if (hi) "हटाएँ" else "Remove")
                                }
                            }
                        }

                        familyAlerts.forEach { al ->
                            Text("⚠ ${al.member_label}: ${al.scam_type} (${al.risk_score}/100) — ${al.masked_summary}", color = HighRiskRed, style = MaterialTheme.typography.bodySmall)
                        }

                        voiceMessages.forEach { vm ->
                            Text("🎙 [${vm.lang}] ${vm.transcript_masked} → ${vm.reply_text}", style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            }
        }
    }

    if (showGuardModal) {
        AlertDialog(
            onDismissRequest = { showGuardModal = false },
            title = { Text(if (hi) "उच्च जोखिम भुगतान चेतावनी" else "High-Risk Payment Pause") },
            text = {
                Text(
                    if (hi)
                        "1. क्या आप इस प्राप्तकर्ता को व्यक्तिगत रूप से जानते हैं?\n2. क्या कोई रिफंड/कैशबैक के लिए भुगतान करने को कह रहा है?\n3. क्या कोई कॉल पर जल्दी करने का दबाव डाल रहा है?"
                    else
                        "Pause before entering your PIN:\n1. Do you personally know this payee?\n2. Is someone promising a refund/cashback if you pay?\n3. Is someone rushing you on a call?"
                )
            },
            confirmButton = {
                Button(
                    colors = ButtonDefaults.buttonColors(containerColor = HighRiskRed),
                    onClick = {
                        showGuardModal = false
                        pgDecision = if (hi) "भुगतान रोका गया (सुरक्षित निर्णय)।" else "Payment cancelled (safe choice)."
                    }
                ) {
                    Text(if (hi) "भुगतान रोकें" else "Cancel Payment")
                }
            },
            dismissButton = {
                TextButton(onClick = {
                    showGuardModal = false
                    pgDecision = if (hi) "चेतावनी के साथ आगे बढ़े।" else "Proceeded despite high-risk warning."
                }) {
                    Text(if (hi) "फिर भी आगे बढ़ें" else "Proceed anyway")
                }
            }
        )
    }
}
