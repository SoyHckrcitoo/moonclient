package com.soyhckrcitoo.moonclient.bedrock;

import android.content.Context;
import android.content.SharedPreferences;

/** Ajustes locales. Nada sale del teléfono. */
final class Prefs {
    private final SharedPreferences sp;

    Prefs(Context c) {
        sp = c.getSharedPreferences("moonclient", Context.MODE_PRIVATE);
    }

    boolean getBool(String k, boolean def) { return sp.getBoolean(k, def); }
    void setBool(String k, boolean v) { sp.edit().putBoolean(k, v).apply(); }
    String getString(String k, String def) { return sp.getString(k, def); }
    void setString(String k, String v) { sp.edit().putString(k, v).apply(); }
    int getInt(String k, int def) { return sp.getInt(k, def); }
    void setInt(String k, int v) { sp.edit().putInt(k, v).apply(); }

    boolean module(String id) { return getBool("mod2_" + id, true); }
    void setModule(String id, boolean on) { setBool("mod2_" + id, on); }
}
