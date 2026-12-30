package `in`.fraudlens.app.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

// Dark theme tokens
val DarkBg = Color(0xFF0A0A0A)
val DarkCard = Color(0xFF1B0D19)
val DarkCardElevated = Color(0xFF261224)
val DarkPrimary = Color(0xFFB0259A)
val DarkGlowPink = Color(0xFFFF4DD2)
val DarkText = Color(0xFFF9F5F9)
val DarkTextMuted = Color(0xFFCAB3C8)

// Light theme tokens
val LightBg = Color(0xFFFAF7FB)
val LightCard = Color(0xFFFFFFFF)
val LightTint = Color(0xFFF6DDF1)
val LightPrimary = Color(0xFF9C1F89)
val LightText = Color(0xFF1C1020)
val LightTextMuted = Color(0xFF5B4561)

// Severity tokens (always paired with icon + text label)
val HighRiskRed = Color(0xFFDC2626)
val MediumRiskAmber = Color(0xFFD97706)
val LowRiskGreen = Color(0xFF16A34A)

private val FraudLensDarkScheme = darkColorScheme(
    primary = DarkPrimary,
    onPrimary = Color.White,
    secondary = DarkGlowPink,
    onSecondary = Color.Black,
    background = DarkBg,
    onBackground = DarkText,
    surface = DarkCard,
    onSurface = DarkText,
    surfaceVariant = DarkCardElevated,
    onSurfaceVariant = DarkTextMuted,
    outline = Color(0x55FF4DD2),
)

private val FraudLensLightScheme = lightColorScheme(
    primary = LightPrimary,
    onPrimary = Color.White,
    secondary = LightTint,
    onSecondary = LightText,
    background = LightBg,
    onBackground = LightText,
    surface = LightCard,
    onSurface = LightText,
    surfaceVariant = LightTint,
    onSurfaceVariant = LightTextMuted,
    outline = Color(0xFFE5D2E3),
)

@Composable
fun FraudLensTheme(
    themeMode: String = "system",
    content: @Composable () -> Unit
) {
    val useDark = when (themeMode) {
        "dark" -> true
        "light" -> false
        else -> isSystemInDarkTheme()
    }
    MaterialTheme(
        colorScheme = if (useDark) FraudLensDarkScheme else FraudLensLightScheme,
        content = content
    )
}
