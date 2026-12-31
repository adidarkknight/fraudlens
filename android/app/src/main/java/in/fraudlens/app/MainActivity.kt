package `in`.fraudlens.app

import android.Manifest
import android.app.role.RoleManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import `in`.fraudlens.app.data.ApiClientFactory
import `in`.fraudlens.app.data.AppPreferences
import `in`.fraudlens.app.data.AuthHelper
import `in`.fraudlens.app.data.CallAlertEntity
import `in`.fraudlens.app.data.CallLookupDto
import `in`.fraudlens.app.data.FlaggedNumberEntity
import `in`.fraudlens.app.data.FraudLensDatabase
import `in`.fraudlens.app.data.ScanMessageRequest
import `in`.fraudlens.app.data.ScanResultDto
import `in`.fraudlens.app.ui.FraudLensLogo
import `in`.fraudlens.app.ui.SafetyToolsScreen
import `in`.fraudlens.app.ui.theme.FraudLensTheme
import `in`.fraudlens.app.ui.theme.HighRiskRed
import `in`.fraudlens.app.ui.theme.LowRiskGreen
import `in`.fraudlens.app.ui.theme.MediumRiskAmber
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val startTab = if (intent?.getStringExtra("route") == "calls") 1 else 0
        setContent {
            val prefs = remember { AppPreferences(applicationContext) }
            val themeMode by prefs.themeMode.collectAsState(initial = "dark")
            FraudLensTheme(themeMode = themeMode) {
                Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
                    FraudLensRoot(prefs = prefs, initialTab = startTab)
                }
            }
        }
    }
}

@Composable
private fun FraudLensRoot(prefs: AppPreferences, initialTab: Int) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val lang by prefs.lang.collectAsState(initial = "en")
    val themeMode by prefs.themeMode.collectAsState(initial = "dark")
    val apiBaseUrl by prefs.apiBaseUrl.collectAsState(initial = BuildConfig.API_BASE_URL)
    val hi = lang == "hi"

    var tab by remember { mutableIntStateOf(initialTab) }
    var showSosDialog by remember { mutableStateOf(false) }

    Scaffold(
        bottomBar = {
            NavigationBar {
                NavigationBarItem(
                    selected = tab == 0,
                    onClick = { tab = 0 },
                    icon = { Icon(Icons.Default.Search, contentDescription = null) },
                    label = { Text(if (hi) "स्कैन" else "Scan") }
                )
                NavigationBarItem(
                    selected = tab == 1,
                    onClick = { tab = 1 },
                    icon = { Icon(Icons.Default.Call, contentDescription = null) },
                    label = { Text(if (hi) "कॉल" else "Calls") }
                )
                NavigationBarItem(
                    selected = tab == 2,
                    onClick = { tab = 2 },
                    icon = { Icon(Icons.Default.Security, contentDescription = null) },
                    label = { Text(if (hi) "सुरक्षा" else "Safety") }
                )
                NavigationBarItem(
                    selected = tab == 3,
                    onClick = { tab = 3 },
                    icon = { Icon(Icons.Default.Settings, contentDescription = null) },
                    label = { Text(if (hi) "सेटिंग्स" else "Settings") }
                )
            }
        },
        floatingActionButton = {
            HoldSosFab(
                label = if (hi) "SOS दबाएं" else "Hold SOS",
                onTriggered = { showSosDialog = true }
            )
        }
    ) { padding ->
        Box(modifier = Modifier.padding(padding).fillMaxSize()) {
            when (tab) {
                0 -> ScanScreen(apiBaseUrl = apiBaseUrl, hi = hi)
                1 -> CallFlagsScreen(apiBaseUrl = apiBaseUrl, hi = hi)
                2 -> SafetyToolsScreen(apiBaseUrl = apiBaseUrl, hi = hi)
                else -> SettingsConsentScreen(
                    prefs = prefs,
                    themeMode = themeMode,
                    lang = lang,
                    apiBaseUrl = apiBaseUrl,
                    hi = hi,
                    onChangeLang = { scope.launch { prefs.setLang(it) } },
                    onChangeTheme = { scope.launch { prefs.setThemeMode(it) } }
                )
            }
        }
    }

    if (showSosDialog) {
        AlertDialog(
            onDismissRequest = { showSosDialog = false },
            title = { Text(if (hi) "आपातकालीन सहायता (1930)" else "Emergency Fraud Help (1930)") },
            text = {
                Text(
                    if (hi)
                        "डायलर खोलने पर 1930 पहले से भरा होगा। कॉल अपने-आप नहीं लगेगी।"
                    else
                        "Opening the dialer pre-fills India's National Cybercrime Helpline (1930). No call is placed automatically."
                )
            },
            confirmButton = {
                Button(
                    colors = ButtonDefaults.buttonColors(containerColor = HighRiskRed),
                    onClick = {
                        showSosDialog = false
                        val dialIntent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:1930"))
                        context.startActivity(dialIntent)
                    }
                ) {
                    Text(if (hi) "1930 डायलर खोलें" else "Open dialer (1930)")
                }
            },
            dismissButton = {
                TextButton(onClick = { showSosDialog = false }) {
                    Text(if (hi) "बंद करें" else "Close")
                }
            }
        )
    }
}

@Composable
private fun HoldSosFab(label: String, onTriggered: () -> Unit) {
    val scope = rememberCoroutineScope()
    var holding by remember { mutableStateOf(false) }
    var progress by remember { mutableFloatStateOf(0f) }

    Column(horizontalAlignment = Alignment.End) {
        Box(
            modifier = Modifier
                .background(HighRiskRed, RoundedCornerShape(999.dp))
                .pointerInput(Unit) {
                    detectTapGestures(
                        onPress = {
                            holding = true
                            val job = scope.launch {
                                val steps = 24
                                for (i in 1..steps) {
                                    delay(50L)
                                    progress = i.toFloat() / steps
                                }
                                holding = false
                                progress = 0f
                                onTriggered()
                            }
                            tryAwaitRelease()
                            job.cancel()
                            holding = false
                            progress = 0f
                        }
                    )
                }
                .padding(horizontal = 20.dp, vertical = 14.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Default.Warning, contentDescription = null, tint = Color.White)
                Spacer(Modifier.width(8.dp))
                Text(label, color = Color.White, fontWeight = FontWeight.Bold)
            }
        }
        if (holding) {
            LinearProgressIndicator(
                progress = { progress },
                modifier = Modifier.width(120.dp).padding(top = 4.dp),
                color = HighRiskRed
            )
        }
    }
}

@Composable
private fun SeverityChip(level: String, hi: Boolean) {
    val (bg, text) = when (level.lowercase()) {
        "high" -> HighRiskRed to (if (hi) "उच्च जोखिम" else "HIGH RISK")
        "medium" -> MediumRiskAmber to (if (hi) "मध्यम जोखिम" else "MEDIUM RISK")
        else -> LowRiskGreen to (if (hi) "कम जोखिम" else "LOW RISK")
    }
    Box(
        modifier = Modifier
            .background(bg.copy(alpha = 0.18f), RoundedCornerShape(999.dp))
            .border(1.dp, bg, RoundedCornerShape(999.dp))
            .padding(horizontal = 12.dp, vertical = 4.dp)
    ) {
        Text(text, color = bg, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold)
    }
}

@Composable
private fun ScanScreen(apiBaseUrl: String, hi: Boolean) {
    val scope = rememberCoroutineScope()
    var input by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var result by remember { mutableStateOf<ScanResultDto?>(null) }

    Column(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            FraudLensLogo(size = 32.dp)
            Text(
                text = if (hi) "FraudLens · संदेश/लिंक जाँच" else "FraudLens · Scam Check",
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Bold
            )
        }
        Text(
            text = if (hi) "OTP/कार्ड/आधार/PAN AI को भेजने से पहले मास्क किए जाते हैं।" else "OTPs, cards, Aadhaar & PAN are masked before AI checks.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        OutlinedTextField(
            value = input,
            onValueChange = { input = it },
            modifier = Modifier.fillMaxWidth(),
            minLines = 3,
            label = { Text(if (hi) "संदिग्ध संदेश या लिंक पेस्ट करें" else "Paste suspicious SMS or link") }
        )
        Button(
            enabled = input.isNotBlank() && !busy,
            onClick = {
                busy = true
                error = null
                result = null
                scope.launch {
                    try {
                        val api = ApiClientFactory.create(apiBaseUrl)
                        val auth = AuthHelper.getBearerToken()
                        result = api.scanMessage(
                            req = ScanMessageRequest(text = input.trim(), lang = if (hi) "hi" else "en"),
                            auth = auth,
                        )
                    } catch (e: Exception) {
                        error = e.message ?: "Unable to connect to backend ($apiBaseUrl)"
                    } finally {
                        busy = false
                    }
                }
            },
            modifier = Modifier.fillMaxWidth().height(52.dp)
        ) {
            Text(if (busy) (if (hi) "जाँच जारी…" else "Checking…") else (if (hi) "अभी जाँचें" else "Check now"))
        }

        error?.let {
            Text(it, color = HighRiskRed, style = MaterialTheme.typography.bodySmall)
        }

        result?.let { r ->
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        SeverityChip(r.level, hi)
                        Text("${r.total_score}/100", fontWeight = FontWeight.Bold)
                    }
                    Text(
                        if (r.ai_used) (if (hi) "नियम + Gemini AI" else "Rules + Gemini AI")
                        else (if (hi) "केवल नियम (AI अनुपलब्ध)" else "Rules-only (${r.ai_fallback_reason ?: "AI unavailable"})"),
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Text(if (hi) r.action_hi else r.action_en, style = MaterialTheme.typography.bodyMedium)
                    (if (hi) r.reasons_hi else r.reasons_en).forEach { reason ->
                        Text("• $reason", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        }
    }
}

@Composable
private fun CallFlagsScreen(apiBaseUrl: String, hi: Boolean) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val dao = remember { FraudLensDatabase.get(context).dao() }
    val cached by dao.observeFlagged().collectAsState(initial = emptyList())
    val recentAlerts by dao.observeCallAlerts().collectAsState(initial = emptyList())

    var syncMsg by remember { mutableStateOf<String?>(null) }
    var lookupInput by remember { mutableStateOf("+919999900001") }
    var lookupResult by remember { mutableStateOf<CallLookupDto?>(null) }

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text(
                if (hi) "स्कैम कॉल फ़्लैग और ऑफ़लाइन कैश" else "Scam Call Flags & Offline Cache",
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Bold
            )
            Text(
                if (hi) "CallScreeningService 5 सेकंड के अंदर केवल ऑफ़लाइन कैश देखता है। कोई ऑडियो रिकॉर्डिंग नहीं।"
                else "CallScreeningService checks only the offline cache (<5s). No call audio recorded. Reported regions only — never live location.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
        item {
            Button(
                onClick = {
                    scope.launch {
                        try {
                            val api = ApiClientFactory.create(apiBaseUrl)
                            val snap = api.getOfflineCallCache()
                            dao.upsertAllFlagged(
                                snap.numbers.map {
                                    FlaggedNumberEntity(
                                        numberE164 = it.number_e164,
                                        riskLevel = it.risk_level,
                                        regionReported = it.region_reported,
                                        reportCount = it.report_count,
                                        tagsCsv = it.tags.joinToString(","),
                                        isDemo = it.is_demo,
                                    )
                                }
                            )
                            syncMsg = if (hi) "${snap.numbers.size} नंबर ऑफ़लाइन कैश में सहेजे गए" else "Synced ${snap.numbers.size} flagged number(s) to offline cache"
                        } catch (e: Exception) {
                            syncMsg = "Sync failed: ${e.message}"
                        }
                    }
                },
                modifier = Modifier.fillMaxWidth().height(48.dp)
            ) {
                Text(if (hi) "ऑफ़लाइन कैश सिंक करें" else "Sync Offline Risk Cache")
            }
            syncMsg?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.secondary) }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(
                    value = lookupInput,
                    onValueChange = { lookupInput = it },
                    label = { Text(if (hi) "टेस्ट नंबर जांचें" else "Test number lookup") },
                    modifier = Modifier.weight(1f)
                )
                OutlinedButton(
                    onClick = {
                        scope.launch {
                            try {
                                lookupResult = ApiClientFactory.create(apiBaseUrl).lookupCall(lookupInput)
                            } catch (e: Exception) {
                                syncMsg = "Lookup failed: ${e.message}"
                            }
                        }
                    }
                ) {
                    Text(if (hi) "जांचें" else "Check")
                }
            }
            lookupResult?.let { lr ->
                Spacer(Modifier.height(8.dp))
                Card {
                    Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            SeverityChip(lr.risk_level, hi)
                            if (lr.is_demo) Text("DEMO", fontWeight = FontWeight.Bold, color = MediumRiskAmber)
                        }
                        Text("${lr.number_e164} · ${lr.risk_score}/100", fontWeight = FontWeight.SemiBold)
                        lr.region_reported?.let { Text(it, style = MaterialTheme.typography.bodySmall) }
                    }
                }
            }
        }
        if (cached.isNotEmpty()) {
            item {
                Text(
                    if (hi) "कैश किए गए उच्च-जोखिम नंबर (${cached.size})" else "Cached Flagged Numbers (${cached.size})",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.SemiBold
                )
            }
            items(cached) { item ->
                Card {
                    Column(Modifier.padding(12.dp).fillMaxWidth()) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            SeverityChip(item.riskLevel, hi)
                            if (item.isDemo) Text("DEMO", color = MediumRiskAmber, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold)
                        }
                        Text(item.numberE164, fontWeight = FontWeight.SemiBold)
                        item.regionReported?.let {
                            Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
            }
        }
        if (recentAlerts.isNotEmpty()) {
            item {
                Text(
                    if (hi) "हालिया कॉल चेतावनियाँ" else "Recent Call Warnings",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.SemiBold
                )
            }
            items(recentAlerts) { a: CallAlertEntity ->
                Card {
                    Column(Modifier.padding(12.dp).fillMaxWidth()) {
                        SeverityChip(a.riskLevel, hi)
                        Text(a.numberE164, fontWeight = FontWeight.SemiBold)
                        Text(a.reason, style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }
    }
}

@Composable
private fun SettingsConsentScreen(
    prefs: AppPreferences,
    themeMode: String,
    lang: String,
    apiBaseUrl: String,
    hi: Boolean,
    onChangeLang: (String) -> Unit,
    onChangeTheme: (String) -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val smsConsent by prefs.smsConsent.collectAsState(initial = "ask")
    val callEnabled by prefs.callScreenEnabled.collectAsState(initial = false)
    var urlDraft by remember(apiBaseUrl) { mutableStateOf(apiBaseUrl) }
    var statusMsg by remember { mutableStateOf<String?>(null) }
    var signedInEmail by remember { mutableStateOf(AuthHelper.currentUser()?.email) }
    var emailInput by remember { mutableStateOf("") }
    var passwordInput by remember { mutableStateOf("") }

    val googleLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { res ->
        scope.launch {
            try {
                val user = AuthHelper.signInWithGoogleIntent(res.data)
                signedInEmail = user.email ?: user.displayName ?: "Signed in"
                statusMsg = "Signed in as $signedInEmail"
            } catch (e: Exception) {
                statusMsg = e.message ?: "Google Sign-In failed"
            }
        }
    }

    val permLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        val denied = grants.filterValues { !it }.keys
        statusMsg = if (denied.isEmpty()) {
            if (hi) "आवश्यक अनुमतियाँ प्रदान की गईं।" else "Required permissions granted."
        } else {
            "Denied: ${denied.joinToString()}"
        }
    }

    val roleLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) {
        val rm = context.getSystemService(Context.ROLE_SERVICE) as RoleManager
        val held = rm.isRoleHeld(RoleManager.ROLE_CALL_SCREENING)
        scope.launch { prefs.setCallScreenEnabled(held) }
        statusMsg = if (held) {
            if (hi) "कॉल स्क्रीनिंग भूमिका सक्रिय है।" else "Call screening role enabled."
        } else {
            if (hi) "कॉल स्क्रीनिंग भूमिका नहीं दी गई।" else "Call screening role not granted."
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text(
                if (hi) "सेटिंग्स और सहमति" else "Settings & Permissions",
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Bold
            )
            Text(
                if (hi) "हम सिस्टम प्रॉम्प्ट से पहले हर अनुमति सरल भाषा में समझाते हैं। सेव कॉन्टैक्ट के SMS कभी अपलोड नहीं होते।"
                else "Every permission is explained in plain language before any system prompt. Saved contacts are never uploaded.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
        item {
            Card {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(if (hi) "खाता (Firebase साइन-इन)" else "Account (Firebase Sign-In)", fontWeight = FontWeight.SemiBold)
                    if (signedInEmail != null) {
                        Text(
                            if (hi) "साइन-इन: $signedInEmail" else "Signed in as: $signedInEmail",
                            style = MaterialTheme.typography.bodySmall,
                            color = LowRiskGreen
                        )
                        OutlinedButton(onClick = {
                            AuthHelper.signOut(context)
                            signedInEmail = null
                            statusMsg = if (hi) "साइन-आउट किया गया।" else "Signed out."
                        }) {
                            Text(if (hi) "साइन-आउट" else "Sign Out")
                        }
                    } else {
                        Button(
                            onClick = {
                                val intent = AuthHelper.googleSignInClient(context).signInIntent
                                googleLauncher.launch(intent)
                            },
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(if (hi) "Google से साइन-इन करें" else "Sign in with Google")
                        }
                        OutlinedTextField(
                            value = emailInput,
                            onValueChange = { emailInput = it },
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true,
                            label = { Text(if (hi) "ईमेल" else "Email") }
                        )
                        OutlinedTextField(
                            value = passwordInput,
                            onValueChange = { passwordInput = it },
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true,
                            label = { Text(if (hi) "पासवर्ड" else "Password") }
                        )
                        OutlinedButton(
                            enabled = emailInput.isNotBlank() && passwordInput.isNotBlank(),
                            onClick = {
                                scope.launch {
                                    try {
                                        val user = AuthHelper.signInWithEmail(emailInput, passwordInput)
                                        signedInEmail = user.email ?: "Signed in"
                                        passwordInput = ""
                                        statusMsg = "Signed in as $signedInEmail"
                                    } catch (e: Exception) {
                                        statusMsg = e.message ?: "Sign-in failed"
                                    }
                                }
                            },
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(if (hi) "ईमेल से साइन-इन करें" else "Sign in with Email")
                        }
                    }
                }
            }
        }
        item {
            Card {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(if (hi) "थीम और भाषा" else "Theme & Language", fontWeight = FontWeight.SemiBold)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("dark", "light").forEach { mode ->
                            OutlinedButton(onClick = { onChangeTheme(mode) }) {
                                Text(if (themeMode == mode) "✓ $mode" else mode)
                            }
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = { onChangeLang("en") }) {
                            Text(if (lang == "en") "✓ English" else "English")
                        }
                        OutlinedButton(onClick = { onChangeLang("hi") }) {
                            Text(if (lang == "hi") "✓ हिन्दी" else "हिन्दी")
                        }
                    }
                }
            }
        }
        item {
            Card {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(if (hi) "1. अनजान SMS सहमति (RECEIVE_SMS + READ_CONTACTS)" else "1. Unknown SMS Checks (RECEIVE_SMS + READ_CONTACTS)", fontWeight = FontWeight.SemiBold)
                    Text(
                        if (hi) "केवल असहेजे गए नंबरों के लिए पूछता है। वर्तमान स्थिति: $smsConsent"
                        else "Asks only for senders NOT in contacts. Current state: $smsConsent",
                        style = MaterialTheme.typography.bodySmall
                    )
                    Button(
                        onClick = {
                            val perms = mutableListOf(
                                Manifest.permission.RECEIVE_SMS,
                                Manifest.permission.READ_CONTACTS,
                            )
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                                perms.add(Manifest.permission.POST_NOTIFICATIONS)
                            }
                            permLauncher.launch(perms.toTypedArray())
                        },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(if (hi) "SMS और कॉन्टैक्ट अनुमति दें" else "Grant SMS, Contacts & Notification permissions")
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("ask", "always", "revoked").forEach { st ->
                            OutlinedButton(onClick = { scope.launch { prefs.setSmsConsent(st) } }) {
                                Text(if (smsConsent == st) "✓ $st" else st)
                            }
                        }
                    }
                }
            }
        }
        item {
            Card {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(if (hi) "2. कॉल स्क्रीनिंग भूमिका" else "2. Call Screening Role", fontWeight = FontWeight.SemiBold)
                        Switch(checked = callEnabled, onCheckedChange = { scope.launch { prefs.setCallScreenEnabled(it) } })
                    }
                    Text(
                        if (hi) "कॉल रिंग होने से पहले ऑफ़लाइन कैश से जाँच (5 सेकंड से कम)। कोई ऑडियो रिकॉर्ड नहीं होता।"
                        else "Checks incoming unknown calls offline (<5s). Never records audio.",
                        style = MaterialTheme.typography.bodySmall
                    )
                    Button(
                        onClick = {
                            val rm = context.getSystemService(Context.ROLE_SERVICE) as RoleManager
                            if (rm.isRoleAvailable(RoleManager.ROLE_CALL_SCREENING)) {
                                roleLauncher.launch(rm.createRequestRoleIntent(RoleManager.ROLE_CALL_SCREENING))
                            } else {
                                statusMsg = "Call screening role not available on this device."
                            }
                        },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(if (hi) "कॉल स्क्रीनिंग चालू करें" else "Request Call Screening Role")
                    }
                }
            }
        }
        item {
            Card {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(if (hi) "बैकएंड API URL (USB डेमो के लिए LAN IP)" else "Backend API URL (LAN IP for USB phone)", fontWeight = FontWeight.SemiBold)
                    OutlinedTextField(
                        value = urlDraft,
                        onValueChange = { urlDraft = it },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true
                    )
                    OutlinedButton(onClick = { scope.launch { prefs.setApiBaseUrl(urlDraft.trim()); statusMsg = "Saved API URL" } }) {
                        Text(if (hi) "सहेजें" else "Save URL")
                    }
                }
            }
        }
        item {
            Button(
                colors = ButtonDefaults.buttonColors(containerColor = HighRiskRed),
                onClick = {
                    scope.launch {
                        val dao = FraudLensDatabase.get(context).dao()
                        dao.clearCallAlerts()
                        dao.clearBlocked()
                        dao.clearFlagged()
                        prefs.clearAll()
                        statusMsg = if (hi) "सारा स्थानीय डेटा हटाया गया।" else "All local preferences, blocklist, and cached alerts deleted."
                    }
                },
                modifier = Modifier.fillMaxWidth().height(48.dp)
            ) {
                Text(if (hi) "सारा स्थानीय डेटा हटाएँ" else "Delete All Local Data")
            }
        }
        statusMsg?.let { item { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.secondary) } }
    }
}
