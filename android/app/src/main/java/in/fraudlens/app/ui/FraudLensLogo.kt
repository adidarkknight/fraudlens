package `in`.fraudlens.app.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/**
 * Option 6 "Scan and detect" vector mark matching web/public/brand/icon-dark.svg.
 */
@Composable
fun FraudLensLogo(size: Dp = 32.dp) {
    val prismColor = MaterialTheme.colorScheme.onBackground
    val accent = Color(0xFFE02CC0)

    Canvas(modifier = Modifier.size(size)) {
        val scale = this.size.minDimension / 64f
        val bracketStroke = Stroke(width = 4.8f * scale, cap = StrokeCap.Round, join = StrokeJoin.Round)
        val prismStroke = Stroke(width = 5f * scale, cap = StrokeCap.Round, join = StrokeJoin.Round)

        fun p(x: Float, y: Float) = Offset(x * scale, y * scale)

        // Four corner scan brackets
        val corners = Path().apply {
            moveTo(9f * scale, 22f * scale)
            lineTo(9f * scale, 13f * scale)
            quadraticTo(9f * scale, 9f * scale, 13f * scale, 9f * scale)
            lineTo(22f * scale, 9f * scale)

            moveTo(42f * scale, 9f * scale)
            lineTo(51f * scale, 9f * scale)
            quadraticTo(55f * scale, 9f * scale, 55f * scale, 13f * scale)
            lineTo(55f * scale, 22f * scale)

            moveTo(55f * scale, 42f * scale)
            lineTo(55f * scale, 51f * scale)
            quadraticTo(55f * scale, 55f * scale, 51f * scale, 55f * scale)
            lineTo(42f * scale, 55f * scale)

            moveTo(22f * scale, 55f * scale)
            lineTo(13f * scale, 55f * scale)
            quadraticTo(9f * scale, 55f * scale, 9f * scale, 51f * scale)
            lineTo(9f * scale, 42f * scale)
        }
        drawPath(path = corners, color = accent, style = bracketStroke)

        // Central triangle prism
        val prism = Path().apply {
            moveTo(32f * scale, 18f * scale)
            lineTo(46.5f * scale, 44f * scale)
            lineTo(17.5f * scale, 44f * scale)
            close()
        }
        drawPath(path = prism, color = prismColor, style = prismStroke)

        // Scan laser line
        drawLine(
            color = accent,
            start = p(12f, 33f),
            end = p(52f, 33f),
            strokeWidth = 4.2f * scale,
            cap = StrokeCap.Round,
        )
    }
}
