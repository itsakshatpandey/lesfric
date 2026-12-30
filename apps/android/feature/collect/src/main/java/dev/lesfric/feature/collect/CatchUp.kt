package dev.lesfric.feature.collect

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.util.Log
import kotlin.concurrent.thread

/** Every 15 minutes or so: reads what was missed and revives the tracker if it was killed. */
class CatchUpJob : JobService() {
    override fun onStartJob(params: JobParameters): Boolean {
        thread {
            try {
                UsageReader.sync(this)
                Collect.upload(this)
            } catch (e: Exception) {
                Log.e("Collect", "Catching up failed", e)
            }
            TrackerService.start(this)
            jobFinished(params, false)
        }
        return true
    }

    override fun onStopJob(params: JobParameters) = true

    companion object {
        fun schedule(context: Context) {
            val jobs = context.getSystemService(JobScheduler::class.java)
            if (jobs.getPendingJob(1) != null) return
            jobs.schedule(
                JobInfo.Builder(1, ComponentName(context, CatchUpJob::class.java))
                    .setPeriodic(15 * 60_000L)
                    .setPersisted(true)
                    .build(),
            )
        }
    }
}

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        CatchUpJob.schedule(context)
        // In case the phone restarted in the middle of a payment.
        Pay.resume(context)
        TrackerService.start(context)
    }
}
