// app/src/main/java/com/armeasure/data/MeasurementDatabase.kt
package com.armeasure.data

import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.RoomDatabase
import kotlinx.coroutines.flow.Flow

@Entity(tableName = "saved_measurements")
data class MeasurementEntity(
    @PrimaryKey val id: String,
    val name: String,
    val tag: String,
    val mode: String,
    val valueMeters: Double,
    val areaSqMeters: Double?,
    val errorMeters: Double,
    val calibrationFactor: Double,
    val pointsJson: String,
    val screenshotPath: String?,
    val createdAtEpochMs: Long,
    val syncedToCloud: Boolean = false,
)

@Dao
interface MeasurementDao {
    @Query("SELECT * FROM saved_measurements ORDER BY createdAtEpochMs DESC")
    fun observeAll(): Flow<List<MeasurementEntity>>

    @Query("SELECT * FROM saved_measurements WHERE name LIKE '%' || :query || '%' OR tag LIKE '%' || :query || '%' ORDER BY createdAtEpochMs DESC")
    fun search(query: String): Flow<List<MeasurementEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(entity: MeasurementEntity)

    @Query("DELETE FROM saved_measurements WHERE id = :id")
    suspend fun deleteById(id: String)
}

@Database(entities = [MeasurementEntity::class], version = 1, exportSchema = true)
abstract class MeasurementDatabase : RoomDatabase() {
    abstract fun measurementDao(): MeasurementDao
}
