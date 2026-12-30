package `in`.fraudlens.app

import android.app.Application
import `in`.fraudlens.app.util.NotificationHelper

class FraudLensApp : Application() {
    override fun onCreate() {
        super.onCreate()
        NotificationHelper.createChannels(this)
    }
}
