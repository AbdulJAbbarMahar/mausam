package io.github.abduljabbarmahar.mausam;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.view.inputmethod.EditorInfo;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.net.URLEncoder;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/** One screen: choose the place, °C or °F, and put the widget on the home screen. */
public class MainActivity extends Activity {
    private LinearLayout found;
    private TextView current;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        SharedPreferences p = Weather.saved(this);
        if (!p.contains("fahrenheit")) p.edit().putBoolean("fahrenheit", "US".equals(Locale.getDefault().getCountry())).apply();

        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        int gap = Math.round(20 * getResources().getDisplayMetrics().density);
        page.setPadding(gap, gap, gap, gap);

        current = new TextView(this);
        current.setTextSize(20);
        page.addView(current);

        EditText box = new EditText(this);
        box.setHint("City or town");
        box.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_WORDS);
        box.setImeOptions(EditorInfo.IME_ACTION_SEARCH);
        box.setOnEditorActionListener((v, action, event) -> { search(box.getText().toString()); return true; });
        page.addView(box);
        page.addView(button("Find", () -> search(box.getText().toString())));

        found = new LinearLayout(this);
        found.setOrientation(LinearLayout.VERTICAL);
        page.addView(found);

        CheckBox units = new CheckBox(this);
        units.setText("Show °F instead of °C");
        units.setChecked(p.getBoolean("fahrenheit", false));
        units.setOnCheckedChangeListener((v, on) -> {
            p.edit().putBoolean("fahrenheit", on).remove("now").remove("detail").apply();
            refresh();
        });
        page.addView(units);

        AppWidgetManager widgets = getSystemService(AppWidgetManager.class);
        page.addView(button("Add widget to home screen", () -> {
            if (widgets.isRequestPinAppWidgetSupported()) widgets.requestPinAppWidget(new ComponentName(this, Weather.class), null, null);
            else current.setText("Long-press an empty spot on your home screen, choose Widgets, then Mausam.");
        }));
        page.addView(button("Open Mausam", () -> startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(Weather.SITE)))));

        ScrollView scroll = new ScrollView(this);
        scroll.setFitsSystemWindows(true);
        scroll.addView(page);
        setContentView(scroll);
        showPlace();
        refresh();
    }

    private Button button(String text, Runnable action) {
        Button b = new Button(this);
        b.setText(text);
        b.setAllCaps(false);
        b.setOnClickListener(v -> action.run());
        return b;
    }

    private void showPlace() {
        String name = Weather.saved(this).getString("name", null);
        current.setText(name == null ? "Which place should the widget show?" : "Widget shows: " + name);
    }

    private void refresh() {
        new Thread(() -> Weather.refresh(getApplicationContext())).start();
    }

    private void search(String words) {
        if (words.trim().isEmpty()) return;
        found.removeAllViews();
        new Thread(() -> {
            try {
                JSONArray list = new JSONObject(Weather.get("https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&name="
                        + URLEncoder.encode(words.trim(), "UTF-8"))).optJSONArray("results");
                runOnUiThread(() -> show(list));
            } catch (Exception e) {
                runOnUiThread(() -> current.setText("Could not search. Check your internet and try again."));
            }
        }).start();
    }

    private void show(JSONArray list) {
        found.removeAllViews();
        if (list == null) { current.setText("No place found with that name."); return; }
        for (int i = 0; i < list.length(); i++) {
            JSONObject place = list.optJSONObject(i);
            String name = place.optString("name");
            String label = name + ", " + place.optString("admin1") + ", " + place.optString("country");
            found.addView(button(label, () -> {
                Weather.saved(this).edit().putString("name", name)
                        .putString("lat", String.valueOf(place.optDouble("latitude")))
                        .putString("lon", String.valueOf(place.optDouble("longitude")))
                        .remove("now").remove("detail").apply();
                found.removeAllViews();
                showPlace();
                refresh();
            }));
        }
    }
}
