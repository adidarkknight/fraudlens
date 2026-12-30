package `in`.fraudlens.app.data

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import kotlinx.coroutines.flow.Flow

@Entity(tableName = "flagged_numbers")
data class FlaggedNumberEntity(
    @PrimaryKey val numberE164: String,
    val riskLevel: String, // high | medium | low
    val regionReported: String?,
    val reportCount: Int,
    val tagsCsv: String,
    val isDemo: Boolean,
)

@Entity(tableName = "blocked_numbers")
data class BlockedNumberEntity(
    @PrimaryKey val numberE164: String,
    val blockedAtMs: Long = System.currentTimeMillis(),
)

@Entity(tableName = "call_alerts")
data class CallAlertEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val numberE164: String,
    val riskLevel: String,
    val reason: String,
    val regionReported: String?,
    val isDemo: Boolean,
    val createdAtMs: Long = System.currentTimeMillis(),
)

@Dao
interface FraudLensDao {
    @Query("SELECT * FROM flagged_numbers WHERE numberE164 = :e164 LIMIT 1")
    suspend fun findFlagged(e164: String): FlaggedNumberEntity?

    @Query("SELECT * FROM flagged_numbers ORDER BY reportCount DESC LIMIT 100")
    fun observeFlagged(): Flow<List<FlaggedNumberEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAllFlagged(items: List<FlaggedNumberEntity>)

    @Query("DELETE FROM flagged_numbers")
    suspend fun clearFlagged()

    @Query("SELECT EXISTS(SELECT 1 FROM blocked_numbers WHERE numberE164 = :e164)")
    suspend fun isBlocked(e164: String): Boolean

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun blockNumber(entity: BlockedNumberEntity)

    @Query("DELETE FROM blocked_numbers WHERE numberE164 = :e164")
    suspend fun unblockNumber(e164: String)

    @Insert
    suspend fun insertCallAlert(alert: CallAlertEntity)

    @Query("SELECT * FROM call_alerts ORDER BY createdAtMs DESC LIMIT 50")
    fun observeCallAlerts(): Flow<List<CallAlertEntity>>

    @Query("DELETE FROM call_alerts")
    suspend fun clearCallAlerts()

    @Query("DELETE FROM blocked_numbers")
    suspend fun clearBlocked()
}

@Database(
    entities = [FlaggedNumberEntity::class, BlockedNumberEntity::class, CallAlertEntity::class],
    version = 1,
    exportSchema = false
)
abstract class FraudLensDatabase : RoomDatabase() {
    abstract fun dao(): FraudLensDao

    companion object {
        @Volatile
        private var INSTANCE: FraudLensDatabase? = null

        fun get(context: Context): FraudLensDatabase {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    FraudLensDatabase::class.java,
                    "fraudlens_local.db"
                ).build().also { INSTANCE = it }
            }
        }
    }
}
