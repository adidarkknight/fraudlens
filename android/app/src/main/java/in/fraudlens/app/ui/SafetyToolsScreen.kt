package `in`.fraudlens.app.ui

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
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
import `in`.fraudlens.app.data.BreachCheckDto
import `in`.fraudlens.app.data.BreachCheckRequest
import `in`.fraudlens.app.data.IpCheckDto
import `in`.fraudlens.app.data.NewsItemDto
import `in`.fraudlens.app.ui.theme.HighRiskRed
import `in`.fraudlens.app.ui.theme.LowRiskGreen
import kotlinx.coroutines.launch
import retrofit2.HttpException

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

        // 4. Cyber-Fraud News
        item {
            Card {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(if (hi) "4. साइबर-फ्रॉड समाचार" else "4. Cyber-Fraud News", fontWeight = FontWeight.SemiBold)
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
    }
}
