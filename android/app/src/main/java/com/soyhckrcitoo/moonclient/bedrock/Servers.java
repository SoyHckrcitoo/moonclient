package com.soyhckrcitoo.moonclient.bedrock;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** Servidores guardados en el teléfono (JSON en SharedPreferences). */
final class Servers {
    static final class Server {
        String name, host;
        int port;
        Server(String n, String h, int p) { name = n; host = h; port = p; }
        String address() { return host + ":" + port; }
    }

    private final Prefs prefs;

    Servers(Context c) { prefs = new Prefs(c); }

    List<Server> list() {
        List<Server> out = new ArrayList<>();
        String raw = prefs.getString("servers", null);
        if (raw == null) {
            out.add(new Server("MoontopiaSMP", "MoontopiaSMP.aternos.me", 19132));
            save(out);
            return out;
        }
        try {
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.getJSONObject(i);
                out.add(new Server(o.optString("name"), o.optString("host"),
                        o.optInt("port", 19132)));
            }
        } catch (Exception ignored) { }
        return out;
    }

    void save(List<Server> servers) {
        try {
            JSONArray arr = new JSONArray();
            for (Server s : servers) {
                JSONObject o = new JSONObject();
                o.put("name", s.name); o.put("host", s.host); o.put("port", s.port);
                arr.put(o);
            }
            prefs.setString("servers", arr.toString());
        } catch (Exception ignored) { }
    }

    /** Validación pura, testeable. Devuelve error o null si está bien. */
    static String validate(String name, String host, String portText) {
        if (name == null || name.trim().isEmpty()) return "Pon un nombre al servidor.";
        if (host == null || host.trim().isEmpty()) return "Pon la dirección del servidor.";
        if (host.contains(" ") || host.contains("/") || host.contains("|"))
            return "La dirección no puede llevar espacios ni símbolos raros.";
        try {
            int p = Integer.parseInt(portText.trim());
            if (p < 1 || p > 65535) return "El puerto debe estar entre 1 y 65535.";
        } catch (Exception e) {
            return "El puerto debe ser un número (Bedrock usa 19132).";
        }
        return null;
    }
}
