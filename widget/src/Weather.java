package io.github.abduljabbarmahar.mausam;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.text.format.DateFormat;
import android.widget.RemoteViews;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Date;
import java.util.Scanner;
import org.json.JSONObject;

/** The home screen widget. Android keeps the clock itself; the weather is fetched every half hour. */
public class Weather extends AppWidgetProvider {
    static final String SITE = "https://abduljabbarmahar.github.io/mausam/";

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        PendingResult done = goAsync();
        new Thread(() -> {
            try { refresh(context); } finally { done.finish(); }
        }).start();
    }

    static SharedPreferences saved(Context context) {
        return context.getSharedPreferences("place", Context.MODE_PRIVATE);
    }

    /** Shows what is saved at once, then fetches. If the fetch fails the old reading stays, with its old time. */
    static void refresh(Context context) {
        draw(context);
        SharedPreferences p = saved(context);
        if (!p.contains("lat")) return;
        boolean fahrenheit = p.getBoolean("fahrenheit", false);
        try {
            JSONObject all = new JSONObject(get("https://api.open-meteo.com/v1/forecast?latitude=" + p.getString("lat", "")
                    + "&longitude=" + p.getString("lon", "") + "&current=temperature_2m,weather_code,is_day"
                    + "&daily=temperature_2m_max,temperature_2m_min&forecast_days=1&timezone=auto"
                    + (fahrenheit ? "&temperature_unit=fahrenheit" : "")));
            JSONObject current = all.getJSONObject("current"), daily = all.getJSONObject("daily");
            String[] sky = describe(current.getInt("weather_code"), current.getInt("is_day") == 1);
            p.edit()
                    .putString("now", sky[0] + "  " + Math.round(current.getDouble("temperature_2m")) + "°  " + sky[1])
                    .putString("detail", "High " + Math.round(daily.getJSONArray("temperature_2m_max").getDouble(0))
                            + "°  Low " + Math.round(daily.getJSONArray("temperature_2m_min").getDouble(0))
                            + "°  ·  " + DateFormat.getTimeFormat(context).format(new Date()))
                    .apply();
            draw(context);
        } catch (Exception e) {
            android.util.Log.w("Mausam", "weather not updated", e);
        }
    }

    static void draw(Context context) {
        SharedPreferences p = saved(context);
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget);
        boolean chosen = p.contains("lat");
        views.setTextViewText(R.id.now, chosen ? p.getString("now", "Getting weather…") : "Tap here to choose your place");
        views.setTextViewText(R.id.detail, chosen ? p.getString("name", "") + "  ·  " + p.getString("detail", "") : "");

        Intent calendar = Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_CALENDAR);
        Intent more = chosen ? new Intent(Intent.ACTION_VIEW, Uri.parse(SITE)) : new Intent(context, MainActivity.class);
        views.setOnClickPendingIntent(R.id.when, open(context, 1, calendar));
        views.setOnClickPendingIntent(R.id.weather, open(context, 2, more));
        AppWidgetManager.getInstance(context).updateAppWidget(new ComponentName(context, Weather.class), views);
    }

    private static PendingIntent open(Context context, int code, Intent intent) {
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(context, code, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static String get(String address) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(address).openConnection();
        c.setConnectTimeout(6000);
        c.setReadTimeout(6000);
        try (InputStream in = c.getInputStream(); Scanner text = new Scanner(in, "UTF-8").useDelimiter("\\A")) {
            return text.hasNext() ? text.next() : "";
        } finally {
            c.disconnect();
        }
    }

    /** Picture and words for a WMO weather code. */
    static String[] describe(int code, boolean day) {
        if (code >= 95) return new String[] {"⛈️", "Thunderstorm"};
        if (code >= 85) return new String[] {"❄️", "Snow"};
        if (code >= 80) return new String[] {"🌧️", "Showers"};
        if (code >= 71) return new String[] {"❄️", "Snow"};
        if (code >= 51) return new String[] {"🌧️", "Rain"};
        if (code >= 45) return new String[] {"🌫️", "Fog"};
        if (code == 3) return new String[] {"☁️", "Cloudy"};
        if (code >= 1) return new String[] {day ? "⛅" : "☁️", "Partly cloudy"};
        return new String[] {day ? "☀️" : "🌙", "Clear"};
    }
}
