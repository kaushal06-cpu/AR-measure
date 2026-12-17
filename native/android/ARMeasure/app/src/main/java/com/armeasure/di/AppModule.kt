// app/src/main/java/com/armeasure/di/AppModule.kt
package com.armeasure.di

import android.content.Context
import androidx.room.Room
import com.armeasure.data.MeasurementDao
import com.armeasure.data.MeasurementDatabase
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
object AppModule {
    @Provides
    @Singleton
    fun provideMeasurementDatabase(@ApplicationContext context: Context): MeasurementDatabase =
        Room.databaseBuilder(context, MeasurementDatabase::class.java, "ar_measure.db")
            .fallbackToDestructiveMigration()
            .build()

    @Provides
    fun provideMeasurementDao(db: MeasurementDatabase): MeasurementDao = db.measurementDao()
}
