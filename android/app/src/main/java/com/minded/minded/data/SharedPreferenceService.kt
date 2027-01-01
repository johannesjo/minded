package com.minded.minded.data

import android.content.Context
import android.content.SharedPreferences
import android.util.Log
import com.minded.minded.BuildConfig
import com.minded.minded.data.defaultSyncData
import com.minded.minded.util.MindfulnessBellSchedule
import com.minded.minded.util.SyncData
import com.minded.minded.util.UserCfg
import com.minded.minded.util.applySyncDataUpdate
import com.minded.minded.util.getIsoDate
import com.minded.minded.util.parseSyncData
import com.minded.minded.sleepwinddown.SleepWindDownWindow
import com.minded.minded.util.skipStreakAfterSkip
import com.minded.minded.util.syncDataToJson

class SharedPreferenceService(context: Context) {
    private val logTag = "SharedPreferenceService"
    private val DB_KEY = "mindedAll"
    private val DB_NAME = "mindedData"
    private val SKY_CACHE_KEY = "skyCache"
    private val LITTLE_SUN_POS_X_KEY = "littleSunPosX"
    private val LITTLE_SUN_POS_Y_KEY = "littleSunPosY"
    private val LITTLE_SUN_MINI_KEY = "littleSunMini"
    private val BELL_SALT_KEY = "mindfulnessBellSalt"
    private val BELL_DAY_KEY = "mindfulnessBellDay"
    private val BELL_RUNG_MASK_KEY = "mindfulnessBellRungMask"
    private val BELL_LAST_RUNG_MINUTE_KEY = "mindfulnessBellLastRungMinute"
    private val BELL_FIRST_RING_KEY = "mindfulnessBellFirstRing"
    private val sharedPreferences: SharedPreferences =
        context.getSharedPreferences(DB_NAME, Context.MODE_PRIVATE)

    fun writeDefaultDataIfNecessary() {
        val hasNoData = hasNoData();
        Log.v(logTag, "writeDefaultDataIfNecessary() $hasNoData")
        if (hasNoData) {
            Log.v(logTag, "writeDefaultDataIfNecessary(): No data found, saving default data")
            saveSyncData(defaultSyncData)
        }
    }

    @Synchronized
    fun saveDataString(value: String) {
        with(sharedPreferences.edit()) {
            putString(DB_KEY, value)
            apply()
        }
    }

    fun retrieveDataString(): String? {
        return sharedPreferences.getString(DB_KEY, null)
    }

    /**
     * The sun's hours, as the web app last worked them out - what the native
     * loading sky is timed by (see loadingSkyBlendNow). Derived, so it stays
     * out of the JSON sync blob.
     */
    fun saveSkyCache(cacheJson: String) {
        sharedPreferences.edit().putString(SKY_CACHE_KEY, cacheJson).apply()
    }

    fun getSkyCache(): String? = sharedPreferences.getString(SKY_CACHE_KEY, null)

    fun hasNoData(): Boolean {
        val res = retrieveDataString();
        if (BuildConfig.DEBUG) Log.v(logTag, "hasNoData() $res")
        return res == null || res == "{}"
    }

    @Synchronized
    fun getSyncData(): SyncData {
        return try {
            val allStr = retrieveDataString()
            if (BuildConfig.DEBUG) Log.v(logTag, "getSyncData() allStr $allStr ")
            parseSyncData(allStr!!)
        } catch (e: Exception) {
            // Log the exception if necessary
            Log.e(logTag, "Error getting sync data", e)
            defaultSyncData
        }
    }

    fun saveSyncData(syncData: SyncData) {
        saveDataString(syncDataToJson(syncData))
    }

    /**
     * Patches the stored blob in place: only keys the update changed are
     * written, so fields the WebView owns but Kotlin doesn't model survive.
     */
    @Synchronized
    fun updateSyncData(update: SyncData.() -> SyncData) {
        saveDataString(applySyncDataUpdate(readableDataString(), update))
    }

    // shortcut: a missing or model-unreadable blob is patched from defaults,
    // i.e. replaced, exactly as getSyncData() + save did before - a repair path
    // that keeps the raw keys would need its own design.
    private fun readableDataString(): String {
        val raw = retrieveDataString()
        return try {
            parseSyncData(raw!!)
            raw
        } catch (e: Exception) {
            Log.e(logTag, "Stored sync data unreadable, patching defaults", e)
            syncDataToJson(defaultSyncData)
        }
    }

    @Synchronized
    fun updateSyncDataCfg(update: UserCfg.() -> UserCfg) {
        updateSyncData { copy(cfg = cfg.update()) }
    }

    /**
     * Where the user parked the draggable little-sun bubble, so it reappears in
     * the same spot. Stored outside the JSON sync blob - it is a purely local,
     * per-device UI preference with no place in synced data.
     */
    fun saveLittleSunPosition(x: Int, y: Int) {
        with(sharedPreferences.edit()) {
            putInt(LITTLE_SUN_POS_X_KEY, x)
            putInt(LITTLE_SUN_POS_Y_KEY, y)
            apply()
        }
    }

    fun getLittleSunPosition(): Pair<Int, Int>? {
        if (!sharedPreferences.contains(LITTLE_SUN_POS_X_KEY)) return null
        return sharedPreferences.getInt(LITTLE_SUN_POS_X_KEY, 0) to
            sharedPreferences.getInt(LITTLE_SUN_POS_Y_KEY, 0)
    }

    /** Whether the Little Sun was double-tapped down to its mini size. */
    fun isLittleSunMini(): Boolean = sharedPreferences.getBoolean(LITTLE_SUN_MINI_KEY, false)

    fun setLittleSunMini(mini: Boolean) {
        sharedPreferences.edit().putBoolean(LITTLE_SUN_MINI_KEY, mini).apply()
    }

    /**
     * Per-install salt for the mindfulness bell's daily slot draw
     * (MindfulnessBellSchedule.slotsFor), created once. Local only, like the
     * bubble position: it is scheduling bookkeeping, not user data.
     */
    @Synchronized
    fun getMindfulnessBellSalt(): Long {
        if (sharedPreferences.contains(BELL_SALT_KEY)) {
            return sharedPreferences.getLong(BELL_SALT_KEY, 0L)
        }
        val salt = kotlin.random.Random.nextLong()
        sharedPreferences.edit().putLong(BELL_SALT_KEY, salt).apply()
        return salt
    }

    /**
     * Which of today's bell slots have rung (bit mask) and the minute of the
     * last ring - only so a slot never rings twice, nor two rings close
     * together. The last ring is in minutes of [epochDay]: negative when it
     * was yesterday, so the ring gap holds across midnight. Older bookkeeping
     * is simply forgotten, never tallied.
     */
    @Synchronized
    fun getMindfulnessBellDay(epochDay: Long): Pair<Int, Int?> {
        val day = sharedPreferences.getLong(BELL_DAY_KEY, -1L)
        val last = sharedPreferences.getInt(BELL_LAST_RUNG_MINUTE_KEY, -1)
            .takeIf { it >= 0 && day >= 0 }
            ?.let { (day - epochDay).toInt() * MindfulnessBellSchedule.DAY_MINUTES + it }
        return when (day) {
            epochDay -> sharedPreferences.getInt(BELL_RUNG_MASK_KEY, 0) to last
            epochDay - 1 -> 0 to last
            else -> 0 to null
        }
    }

    @Synchronized
    fun markMindfulnessBellRung(epochDay: Long, slot: Int?, minuteOfDay: Int) {
        // A ring for no slot (the first ring) still counts toward the ring gap.
        val (mask, _) = getMindfulnessBellDay(epochDay)
        with(sharedPreferences.edit()) {
            putLong(BELL_DAY_KEY, epochDay)
            putInt(BELL_RUNG_MASK_KEY, if (slot != null) mask or (1 shl slot) else mask)
            putInt(BELL_LAST_RUNG_MINUTE_KEY, minuteOfDay)
            apply()
        }
    }

    /**
     * The first bell after the bell is switched on: it rings at the next good
     * unlock regardless of the schedule (the moment checks still apply).
     * Cleared once that bell rings.
     */
    fun setMindfulnessBellFirstRingArmed(armed: Boolean) {
        sharedPreferences.edit().putBoolean(BELL_FIRST_RING_KEY, armed).apply()
    }

    fun isMindfulnessBellFirstRingArmed(): Boolean =
        sharedPreferences.getBoolean(BELL_FIRST_RING_KEY, false)

    fun getBlockedApps(): List<String> {
        val syncData = getSyncData()
        if (BuildConfig.DEBUG) Log.v(logTag, "getBlockedApps() syncData.cfg.blockedApps: ${syncData.cfg.blockedApps}")
        return syncData.cfg.blockedApps
    }

    fun countUserDrivenClose() {
        val isoDateToday = getIsoDate()
        updateSyncData {
            val updatedSunTaps = sunTaps.toMutableMap().apply {
                this[isoDateToday] = this.getOrDefault(isoDateToday, 0) + 1
            }
            if (BuildConfig.DEBUG) {
                Log.v(logTag, "countUserDrivenClose() updatedSunTaps: $updatedSunTaps")
            }
            copy(sunTaps = updatedSunTaps)
        }
    }

    /**
     * The user went straight past an intervention natively (the tap on the
     * loading sun), so the WebView never saw it. Counts toward the skip
     * check-in exactly like the web-side countInterventionSkip.
     */
    fun countInterventionSkip() {
        val now = System.currentTimeMillis()
        val syncData = getSyncData()
        val next = skipStreakAfterSkip(
            syncData.skipStreak,
            syncData.lastSkipTS,
            syncData.interventionPause,
            now,
            isBedtime = SleepWindDownWindow.resolveNightId(syncData.cfg, now) != null,
        ) ?: return
        updateSyncData { copy(skipStreak = next, lastSkipTS = now) }
    }

    fun countAppUsageAttempt() {
        val isoDateToday = getIsoDate()
        updateSyncData {
            val updatedAttempts = attempts.toMutableMap().apply {
                this[isoDateToday] = this.getOrDefault(isoDateToday, 0) + 1
            }
            if (BuildConfig.DEBUG) {
                Log.v(logTag, "countAppUsageAttempt() updatedAttempts: $updatedAttempts")
            }
            copy(attempts = updatedAttempts)
        }
    }
}
