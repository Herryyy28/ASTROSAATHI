package com.astrosaathi.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import es.antonborri.home_widget.HomeWidgetPlugin

class AstroSaathiWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        val prefs = HomeWidgetPlugin.getData(context)
        for (widgetId in appWidgetIds) {
            val views = RemoteViews(context.packageName, R.layout.astrosaathi_widget)

            val title = prefs.getString("widget_title", "AstroSaathi Today")
            val choghadiya = prefs.getString("widget_choghadiya", "Tap to sync live Choghadiya")
            val choghadiyaTime = prefs.getString("widget_choghadiya_time", "")
            val tithi = prefs.getString("widget_tithi", "Open app for Tithi")
            val nakshatra = prefs.getString("widget_nakshatra", "—")
            val rahu = prefs.getString("widget_rahu", "—")

            views.setTextViewText(R.id.tv_widget_title, title)
            views.setTextViewText(R.id.tv_widget_choghadiya, choghadiya)
            views.setTextViewText(R.id.tv_widget_choghadiya_time, choghadiyaTime)
            views.setTextViewText(R.id.tv_widget_tithi, "Tithi: $tithi")
            views.setTextViewText(R.id.tv_widget_nakshatra, "Nakshatra: $nakshatra")
            views.setTextViewText(R.id.tv_widget_rahu, "Rahu Kaal: $rahu")

            val launchIntent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val pendingIntent = PendingIntent.getActivity(
                context,
                0,
                launchIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.widget_root, pendingIntent)

            appWidgetManager.updateAppWidget(widgetId, views)
        }
    }
}
