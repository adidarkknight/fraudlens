package `in`.fraudlens.app.data

import android.content.Context
import android.content.Intent
import com.google.android.gms.auth.api.signin.GoogleSignIn
import com.google.android.gms.auth.api.signin.GoogleSignInClient
import com.google.android.gms.auth.api.signin.GoogleSignInOptions
import com.google.android.gms.common.api.ApiException
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.GoogleAuthProvider
import `in`.fraudlens.app.R
import kotlinx.coroutines.tasks.await

object AuthHelper {
    private val auth: FirebaseAuth by lazy { FirebaseAuth.getInstance() }

    fun currentUser(): FirebaseUser? = auth.currentUser

    suspend fun getBearerToken(): String? {
        val user = auth.currentUser ?: return null
        return try {
            val token = user.getIdToken(false).await().token
            token?.let { "Bearer $it" }
        } catch (_: Exception) {
            null
        }
    }

    fun googleSignInClient(context: Context): GoogleSignInClient {
        val webClientId = context.getString(R.string.default_web_client_id)
        val gso = GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
            .requestIdToken(webClientId)
            .requestEmail()
            .build()
        return GoogleSignIn.getClient(context, gso)
    }

    suspend fun signInWithGoogleIntent(data: Intent?): FirebaseUser {
        val task = GoogleSignIn.getSignedInAccountFromIntent(data)
        val account = task.getResult(ApiException::class.java)
        val idToken = account.idToken ?: throw IllegalStateException("Missing Google ID token")
        val cred = GoogleAuthProvider.getCredential(idToken, null)
        return auth.signInWithCredential(cred).await().user
            ?: throw IllegalStateException("Firebase sign-in returned null user")
    }

    suspend fun signInWithEmail(email: String, password: String): FirebaseUser {
        return auth.signInWithEmailAndPassword(email.trim(), password).await().user
            ?: throw IllegalStateException("Firebase sign-in returned null user")
    }

    fun signOut(context: Context) {
        auth.signOut()
        try {
            googleSignInClient(context).signOut()
        } catch (_: Exception) {
        }
    }
}
