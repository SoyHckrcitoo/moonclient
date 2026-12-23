package com.soyhckrcitoo.moonclient.bedrock;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.List;

/**
 * MoonClient Bedrock móvil v0.1: app compañera legal del Minecraft Bedrock
 * oficial. Exige el juego instalado desde Google Play; no lo incluye, no lo
 * modifica y no inyecta nada. Todo gratis.
 */
public class MainActivity extends Activity {
    private Prefs prefs;
    private Servers servers;
    private LinearLayout content;
    private LinearLayout nav;
    private String section = "inicio";
    private Bitmap currentSkin;
    private String currentSkinPrompt = "";
    private static final int REQ_IMPORT = 41;
    private static final int REQ_OVERLAY = 42;

    private static final String[][] NAV = {
        {"inicio", "Inicio"}, {"servidores", "Servidores"}, {"modulos", "Módulos"},
        {"packs", "Packs"}, {"cosmeticos", "Cosméticos"}, {"ajustes", "Ajustes"}
    };

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        prefs = new Prefs(this);
        servers = new Servers(this);

        LinearLayout root = Ui.column(this);
        root.setBackgroundColor(Ui.BG);

        LinearLayout header = Ui.column(this);
        int hp = Ui.dp(this, 20);
        header.setPadding(hp, Ui.dp(this, 18), hp, Ui.dp(this, 10));
        header.addView(Ui.text(this, "🌙 MoonClient", 26, Ui.TEXT, true));
        header.addView(Ui.text(this, "Bedrock móvil · Your Minecraft. Your Universe.",
                13, Ui.MUTED, false));
        root.addView(header);

        ScrollView scroll = new ScrollView(this);
        content = Ui.column(this);
        content.setPadding(hp, Ui.dp(this, 6), hp, Ui.dp(this, 20));
        scroll.addView(content);
        root.addView(scroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        nav = Ui.row(this);
        nav.setBackgroundColor(0xFF0A0E18);
        nav.setPadding(Ui.dp(this, 6), Ui.dp(this, 8), Ui.dp(this, 6), Ui.dp(this, 10));
        root.addView(nav);
        buildNav();
        setContentView(root);
        show("inicio");
    }

    @Override
    protected void onResume() {
        super.onResume();
        show(section);
    }

    private void buildNav() {
        nav.removeAllViews();
        for (String[] item : NAV) {
            TextView t = Ui.text(this, item[1], 12,
                    item[0].equals(section) ? Ui.ACCENT : Ui.MUTED,
                    item[0].equals(section));
            t.setGravity(Gravity.CENTER);
            t.setPadding(0, Ui.dp(this, 8), 0, Ui.dp(this, 8));
            t.setOnClickListener(v -> show(item[0]));
            nav.addView(t, new LinearLayout.LayoutParams(0,
                    ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        }
    }

    private void show(String s) {
        section = s;
        buildNav();
        content.removeAllViews();
        switch (s) {
            case "servidores": showServers(); break;
            case "modulos": showModules(); break;
            case "packs": showPacks(); break;
            case "cosmeticos": showCosmetics(); break;
            case "ajustes": showSettings(); break;
            default: showHome();
        }
    }

    private void toast(String msg) {
        Toast.makeText(this, msg, Toast.LENGTH_LONG).show();
    }

    // ---------- Inicio ----------
    private void showHome() {
        MinecraftCheck.Status st = MinecraftCheck.status(this);
        LinearLayout card = Ui.card(this);
        card.addView(Ui.text(this, "Minecraft Bedrock oficial", 18, Ui.TEXT, true));
        if (st.installed) {
            card.addView(Ui.chip(this, "Instalado · versión " + st.versionName, Ui.GOOD));
            card.addView(Ui.spacer(this, 8));
            card.addView(Ui.text(this,
                    "MoonClient abre tu juego oficial tal cual. Los módulos van en el "
                    + "overlay externo y en packs, sin tocar el juego.", 14, Ui.MUTED, false));
            android.widget.Button play = Ui.button(this, "JUGAR", true);
            play.setTextSize(20);
            play.setOnClickListener(v -> {
                if (prefs.getBool("overlay_on", false)) startOverlay();
                if (!MinecraftCheck.launch(this))
                    toast("No se pudo abrir Minecraft. Ábrelo desde su icono.");
            });
            card.addView(play);
        } else {
            card.addView(Ui.chip(this, "No instalado", Ui.WARN));
            card.addView(Ui.spacer(this, 8));
            card.addView(Ui.text(this,
                    "MoonClient Bedrock requiere Minecraft Bedrock oficial instalado "
                    + "desde Google Play. No incluye el juego ni lo sustituye: "
                    + "sin el juego oficial no se puede jugar desde aquí.",
                    14, Ui.MUTED, false));
            android.widget.Button store = Ui.button(this, "Ir a Google Play", true);
            store.setOnClickListener(v -> MinecraftCheck.openPlayStore(this));
            card.addView(store);
        }
        content.addView(card);

        LinearLayout overlay = Ui.card(this);
        overlay.addView(Ui.text(this, "Overlay MoonClient", 17, Ui.TEXT, true));
        overlay.addView(Ui.text(this,
                "Reloj, cronómetro, CPS táctil, texto, batería, Hz de pantalla y "
                + "crosshair flotando encima del juego. Permiso de Android, sin inyección.",
                14, Ui.MUTED, false));
        boolean on = prefs.getBool("overlay_on", false);
        android.widget.Button toggle = Ui.button(this,
                on ? "Apagar overlay" : "Encender overlay", false);
        toggle.setOnClickListener(v -> {
            if (prefs.getBool("overlay_on", false)) {
                prefs.setBool("overlay_on", false);
                stopService(new Intent(this, OverlayService.class));
                show("inicio");
            } else {
                enableOverlay();
            }
        });
        overlay.addView(toggle);
        content.addView(overlay);

        LinearLayout quick = Ui.card(this);
        quick.addView(Ui.text(this, "MoontopiaSMP Bedrock", 17, Ui.TEXT, true));
        quick.addView(Ui.text(this, "MoontopiaSMP.aternos.me:19132", 14, Ui.MUTED, false));
        android.widget.Button add = Ui.button(this, "Añadir servidor a Minecraft", false);
        add.setOnClickListener(v -> addServerToGame("MoontopiaSMP",
                "MoontopiaSMP.aternos.me", 19132));
        quick.addView(add);
        content.addView(quick);

        content.addView(Ui.text(this,
                "MoonClient es gratis siempre: sin pagos, sin suscripciones, sin monedas. "
                + "No afiliado a Mojang ni Microsoft.", 12, Ui.MUTED, false));
    }

    private void addServerToGame(String name, String host, int port) {
        if (!MinecraftCheck.status(this).installed) {
            toast("Instala primero Minecraft Bedrock oficial desde Google Play.");
            return;
        }
        if (!MinecraftCheck.openAddServer(this, name, host, port)) {
            copy(host + ":" + port);
            toast("Tu Minecraft no aceptó el enlace. Dirección copiada: añádela en "
                    + "Jugar → Servidores → Añadir servidor.");
        }
    }

    private void copy(String text) {
        ClipboardManager cm = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
        cm.setPrimaryClip(ClipData.newPlainText("moonclient", text));
    }

    // ---------- Overlay ----------
    private void enableOverlay() {
        if (Build.VERSION.SDK_INT >= 23 && !Settings.canDrawOverlays(this)) {
            toast("Android pide tu permiso para mostrar el overlay encima de otras apps.");
            Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:" + getPackageName()));
            startActivityForResult(i, REQ_OVERLAY);
            return;
        }
        if (Build.VERSION.SDK_INT >= 33) {
            requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 43);
        }
        prefs.setBool("overlay_on", true);
        startOverlay();
        show(section);
    }

    private void startOverlay() {
        Intent i = new Intent(this, OverlayService.class);
        if (Build.VERSION.SDK_INT >= 26) startForegroundService(i);
        else startService(i);
    }

    @Override
    protected void onActivityResult(int req, int result, Intent data) {
        super.onActivityResult(req, result, data);
        if (req == REQ_OVERLAY) {
            if (Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(this)) {
                prefs.setBool("overlay_on", true);
                startOverlay();
                toast("Overlay activado. Arrástralo para moverlo; tócalo para el cronómetro.");
            } else {
                toast("Sin ese permiso el overlay no puede salir. Puedes activarlo cuando quieras.");
            }
            show(section);
        } else if (req == REQ_IMPORT && result == RESULT_OK && data != null
                && data.getData() != null) {
            importPack(data.getData());
        }
    }

    // ---------- Servidores ----------
    private void showServers() {
        content.addView(Ui.text(this, "Servidores Bedrock", 20, Ui.TEXT, true));
        content.addView(Ui.text(this,
                "«Añadir a Minecraft» usa el enlace oficial del juego. Si tu versión "
                + "no lo acepta, copia la dirección y añádela a mano en el juego.",
                13, Ui.MUTED, false));
        content.addView(Ui.spacer(this, 12));
        List<Servers.Server> list = servers.list();
        for (int idx = 0; idx < list.size(); idx++) {
            Servers.Server s = list.get(idx);
            final int i = idx;
            LinearLayout card = Ui.card(this);
            card.addView(Ui.text(this, s.name, 17, Ui.TEXT, true));
            card.addView(Ui.text(this, s.address(), 14, Ui.MUTED, false));
            LinearLayout row = Ui.row(this);
            android.widget.Button add = Ui.smallButton(this, "Añadir a Minecraft");
            add.setOnClickListener(v -> addServerToGame(s.name, s.host, s.port));
            row.addView(add);
            android.widget.Button cp = Ui.smallButton(this, "Copiar");
            cp.setOnClickListener(v -> { copy(s.address()); toast("Copiado: " + s.address()); });
            row.addView(cp);
            android.widget.Button edit = Ui.smallButton(this, "Editar");
            edit.setOnClickListener(v -> serverDialog(list, i));
            row.addView(edit);
            android.widget.Button del = Ui.smallButton(this, "Borrar");
            del.setOnClickListener(v -> {
                list.remove(i);
                servers.save(list);
                show("servidores");
            });
            row.addView(del);
            card.addView(row);
            content.addView(card);
        }
        android.widget.Button addNew = Ui.button(this, "Añadir servidor propio", true);
        addNew.setOnClickListener(v -> serverDialog(servers.list(), -1));
        content.addView(addNew);
    }

    private void serverDialog(List<Servers.Server> list, int index) {
        LinearLayout form = Ui.column(this);
        int p = Ui.dp(this, 20);
        form.setPadding(p, p, p, 0);
        EditText name = field("Nombre", index >= 0 ? list.get(index).name : "");
        EditText host = field("Dirección (ej. servidor.com)",
                index >= 0 ? list.get(index).host : "");
        EditText port = field("Puerto (Bedrock: 19132)",
                index >= 0 ? String.valueOf(list.get(index).port) : "19132");
        port.setInputType(android.text.InputType.TYPE_CLASS_NUMBER);
        form.addView(name); form.addView(host); form.addView(port);
        new AlertDialog.Builder(this)
                .setTitle(index >= 0 ? "Editar servidor" : "Servidor nuevo")
                .setView(form)
                .setPositiveButton("Guardar", (d, w) -> {
                    String err = Servers.validate(name.getText().toString(),
                            host.getText().toString(), port.getText().toString());
                    if (err != null) { toast(err); return; }
                    Servers.Server s = new Servers.Server(
                            name.getText().toString().trim(),
                            host.getText().toString().trim(),
                            Integer.parseInt(port.getText().toString().trim()));
                    if (index >= 0) list.set(index, s); else list.add(s);
                    servers.save(list);
                    show("servidores");
                })
                .setNegativeButton("Cancelar", null)
                .show();
    }

    private EditText field(String hint, String value) {
        EditText e = new EditText(this);
        e.setHint(hint);
        e.setText(value);
        e.setTextColor(Ui.TEXT);
        e.setHintTextColor(Ui.MUTED);
        return e;
    }

    // ---------- Módulos ----------
    private void showModules() {
        content.addView(Ui.text(this, "Módulos MoonClient", 20, Ui.TEXT, true));
        content.addView(Ui.text(this,
                "Los mismos módulos que en Java, mapeados a lo que Bedrock permite "
                + "legalmente. Lo que exige tocar el interior del juego se marca "
                + "como no posible, no se finge.", 13, Ui.MUTED, false));
        content.addView(Ui.spacer(this, 12));

        LinearLayout master = Ui.card(this);
        master.addView(Ui.text(this, "Overlay flotante", 17, Ui.TEXT, true));
        master.addView(Ui.text(this,
                "Enciende el overlay y elige qué módulos se ven. Arrastrar para mover, "
                + "toque para cronómetro/CPS, doble toque reinicia el cronómetro.",
                14, Ui.MUTED, false));
        boolean on = prefs.getBool("overlay_on", false);
        android.widget.Button toggle = Ui.button(this,
                on ? "Apagar overlay" : "Encender overlay", true);
        toggle.setOnClickListener(v -> {
            if (prefs.getBool("overlay_on", false)) {
                prefs.setBool("overlay_on", false);
                stopService(new Intent(this, OverlayService.class));
                show("modulos");
            } else enableOverlay();
        });
        master.addView(toggle);
        EditText hud = field("Texto HUD (ej. MoontopiaSMP)",
                prefs.getString("hud_text", "MoontopiaSMP"));
        master.addView(hud);
        android.widget.Button saveHud = Ui.button(this, "Guardar texto HUD", false);
        saveHud.setOnClickListener(v -> {
            prefs.setString("hud_text", hud.getText().toString());
            if (prefs.getBool("overlay_on", false)) startOverlay();
            toast("Texto HUD guardado.");
        });
        master.addView(saveHud);
        content.addView(master);

        String lastCat = "";
        for (Modules.Module m : Modules.ALL) {
            if (!m.category.equals(lastCat)) {
                lastCat = m.category;
                content.addView(Ui.spacer(this, 6));
                content.addView(Ui.text(this, lastCat, 15, Ui.ACCENT, true));
                content.addView(Ui.spacer(this, 8));
            }
            LinearLayout card = Ui.card(this);
            LinearLayout row = Ui.row(this);
            LinearLayout texts = Ui.column(this);
            texts.addView(Ui.text(this, m.name, 16, Ui.TEXT, true));
            texts.addView(Ui.text(this, m.note, 13, Ui.MUTED, false));
            int chipColor = m.state.equals("Implementado") ? Ui.GOOD
                    : m.state.equals("Pendiente") ? Ui.WARN : 0xFFFF8A8A;
            texts.addView(Ui.chip(this, m.state, chipColor));
            row.addView(texts, new LinearLayout.LayoutParams(0,
                    ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            if (m.toggleable) {
                Switch sw = new Switch(this);
                sw.setChecked(prefs.module(m.id));
                sw.setOnCheckedChangeListener((btn, checked) -> {
                    prefs.setModule(m.id, checked);
                    if (prefs.getBool("overlay_on", false)) startOverlay();
                });
                row.addView(sw);
            }
            card.addView(row);
            content.addView(card);
        }
    }

    // ---------- Packs ----------
    private void showPacks() {
        content.addView(Ui.text(this, "Packs Bedrock", 20, Ui.TEXT, true));
        content.addView(Ui.text(this,
                "Resource/behavior packs son la vía oficial de Bedrock para cambiar "
                + "texturas y sonidos. MoonClient te los pasa a Minecraft y el juego "
                + "los importa; actívalos en Ajustes → Recursos globales del juego.",
                13, Ui.MUTED, false));
        content.addView(Ui.spacer(this, 12));

        LinearLayout own = Ui.card(this);
        own.addView(Ui.text(this, "Pack MoonClient Bedrock", 17, Ui.TEXT, true));
        own.addView(Ui.text(this,
                "Pack propio gratuito: icono, textos en español y texturas mínimas "
                + "MoonClient. Versión 0.1, crecerá poco a poco.", 14, Ui.MUTED, false));
        android.widget.Button install = Ui.button(this, "Instalar en Minecraft", true);
        install.setOnClickListener(v -> installBundledPack());
        own.addView(install);
        content.addView(own);

        LinearLayout imp = Ui.card(this);
        imp.addView(Ui.text(this, "Importar pack tuyo", 17, Ui.TEXT, true));
        imp.addView(Ui.text(this,
                "Elige un .mcpack, .mcaddon o .mcworld de tu teléfono y MoonClient "
                + "se lo comparte a Minecraft para importarlo. Respeta las licencias "
                + "de sus autores.", 14, Ui.MUTED, false));
        android.widget.Button pick = Ui.button(this, "Elegir archivo", false);
        pick.setOnClickListener(v -> {
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            i.setType("*/*");
            i.addCategory(Intent.CATEGORY_OPENABLE);
            startActivityForResult(i, REQ_IMPORT);
        });
        imp.addView(pick);
        content.addView(imp);
    }

    private void installBundledPack() {
        try {
            File out = new File(ShareProvider.shareDir(this), "MoonClient-Bedrock.mcpack");
            try (InputStream in = getAssets().open("MoonClient-Bedrock.mcpack");
                 OutputStream os = new FileOutputStream(out)) {
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0) os.write(buf, 0, n);
            }
            shareToMinecraft(out, "application/octet-stream");
        } catch (Exception e) {
            toast("No se pudo preparar el pack: " + e.getMessage());
        }
    }

    private void importPack(Uri uri) {
        try {
            String name = "pack.mcpack";
            String path = uri.getLastPathSegment();
            if (path != null) {
                String base = path.substring(path.lastIndexOf('/') + 1);
                if (base.endsWith(".mcpack") || base.endsWith(".mcaddon")
                        || base.endsWith(".mcworld")) name = base;
                else {
                    toast("Ese archivo no es .mcpack, .mcaddon ni .mcworld.");
                    return;
                }
            }
            File out = new File(ShareProvider.shareDir(this), name);
            try (InputStream in = getContentResolver().openInputStream(uri);
                 OutputStream os = new FileOutputStream(out)) {
                if (in == null) throw new Exception("no se pudo leer el archivo");
                byte[] buf = new byte[8192];
                int n;
                long total = 0;
                while ((n = in.read(buf)) > 0) {
                    total += n;
                    if (total > 512L * 1024 * 1024) throw new Exception("archivo demasiado grande");
                    os.write(buf, 0, n);
                }
            }
            shareToMinecraft(out, "application/octet-stream");
        } catch (Exception e) {
            toast("No se pudo importar: " + e.getMessage());
        }
    }

    private void shareToMinecraft(File file, String mime) {
        if (!MinecraftCheck.status(this).installed) {
            toast("Instala primero Minecraft Bedrock oficial desde Google Play.");
            return;
        }
        Uri uri = ShareProvider.uriFor(file.getName());
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(uri, mime);
        i.setPackage(MinecraftCheck.PACKAGE);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try {
            startActivity(i);
        } catch (Exception e) {
            Intent share = new Intent(Intent.ACTION_SEND);
            share.setType(mime);
            share.putExtra(Intent.EXTRA_STREAM, uri);
            share.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(Intent.createChooser(share, "Abrir con Minecraft"));
        }
    }

    // ---------- Cosméticos ----------
    private void showCosmetics() {
        content.addView(Ui.text(this, "Moon Cosmetics Bedrock", 20, Ui.TEXT, true));
        content.addView(Ui.text(this,
                "Todo gratis. En Bedrock los cosméticos reales son skins y packs: "
                + "genera tu skin aquí y equípala en el vestidor del juego "
                + "(Perfil → Editar personaje → skins clásicas → importar). "
                + "Las auras/emotes de Java no existen dentro de Bedrock cerrado.",
                13, Ui.MUTED, false));
        content.addView(Ui.spacer(this, 12));

        LinearLayout gen = Ui.card(this);
        gen.addView(Ui.text(this, "Generador de skins", 17, Ui.TEXT, true));
        gen.addView(Ui.text(this,
                "Describe tu skin y se genera en tu teléfono (procedural, sin nube). "
                + "Ej.: «galaxia morada con cuernos», «dragón rojo», «cyberpunk neón».",
                14, Ui.MUTED, false));
        EditText prompt = field("Describe tu skin…", currentSkinPrompt);
        gen.addView(prompt);
        final ImageView preview = new ImageView(this);
        preview.setAdjustViewBounds(true);
        LinearLayout.LayoutParams plp = new LinearLayout.LayoutParams(
                Ui.dp(this, 140), Ui.dp(this, 280));
        plp.gravity = Gravity.CENTER_HORIZONTAL;
        plp.topMargin = Ui.dp(this, 12);
        preview.setLayoutParams(plp);
        if (currentSkin != null) preview.setImageBitmap(SkinGenerator.preview(currentSkin));
        gen.addView(preview);
        android.widget.Button make = Ui.button(this, "Generar skin", true);
        make.setOnClickListener(v -> {
            String p = prompt.getText().toString();
            String blocked = Moderation.check(p);
            if (blocked != null) { toast(blocked); return; }
            currentSkinPrompt = p;
            currentSkin = SkinGenerator.generate(p);
            preview.setImageBitmap(SkinGenerator.preview(currentSkin));
        });
        gen.addView(make);
        android.widget.Button share = Ui.button(this, "Guardar y compartir skin PNG", false);
        share.setOnClickListener(v -> {
            if (currentSkin == null) { toast("Genera primero una skin."); return; }
            try {
                File out = new File(ShareProvider.shareDir(this), "moonclient-skin.png");
                try (OutputStream os = new FileOutputStream(out)) {
                    currentSkin.compress(Bitmap.CompressFormat.PNG, 100, os);
                }
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("image/png");
                i.putExtra(Intent.EXTRA_STREAM, ShareProvider.uriFor(out.getName()));
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                startActivity(Intent.createChooser(i, "Guardar/compartir skin"));
                toast("Skin guardada. Impórtala en el vestidor de Minecraft.");
            } catch (Exception e) {
                toast("No se pudo guardar: " + e.getMessage());
            }
        });
        gen.addView(share);
        content.addView(gen);

        content.addView(Ui.text(this, "Catálogo Moon Cosmetics (Java + Bedrock)", 16, Ui.ACCENT, true));
        content.addView(Ui.text(this,
                "Mismos nombres y rarezas que en MoonClient Java. En Bedrock se "
                + "materializan como skins/packs; auras y emotes internos no son "
                + "posibles sin modificar el juego.", 13, Ui.MUTED, false));
        content.addView(Ui.spacer(this, 10));
        try {
            String json = readAsset("cosmetics.json");
            JSONArray items = new JSONObject(json).getJSONArray("items");
            for (int i = 0; i < items.length(); i++) {
                JSONObject o = items.getJSONObject(i);
                LinearLayout card = Ui.card(this);
                card.addView(Ui.text(this, o.optString("name"), 16, Ui.TEXT, true));
                card.addView(Ui.text(this, o.optString("description"), 13, Ui.MUTED, false));
                int color = parseColor(o.optString("rarityColor", "#7cc4ff"));
                LinearLayout row = Ui.row(this);
                row.addView(Ui.chip(this, o.optString("rarity"), color));
                TextView cat = Ui.chip(this, o.optString("category"), Ui.MUTED);
                row.addView(cat);
                row.addView(Ui.chip(this, "Gratis", Ui.GOOD));
                card.addView(row);
                final String name = o.optString("name");
                android.widget.Button skinBtn = Ui.button(this,
                        "Crear skin inspirada en esto", false);
                skinBtn.setOnClickListener(v -> {
                    currentSkinPrompt = name;
                    currentSkin = SkinGenerator.generate(name);
                    show("cosmeticos");
                    toast("Skin generada arriba. Guárdala y equípala en el vestidor.");
                });
                card.addView(skinBtn);
                content.addView(card);
            }
        } catch (Exception e) {
            content.addView(Ui.text(this, "No se pudo leer el catálogo: " + e.getMessage(),
                    14, Ui.WARN, false));
        }
    }

    private int parseColor(String hex) {
        try { return Color.parseColor(hex); } catch (Exception e) { return Ui.ACCENT; }
    }

    private String readAsset(String name) throws Exception {
        try (InputStream in = getAssets().open(name);
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toString("UTF-8");
        }
    }

    // ---------- Ajustes ----------
    private void showSettings() {
        content.addView(Ui.text(this, "Ajustes", 20, Ui.TEXT, true));
        content.addView(Ui.spacer(this, 12));

        LinearLayout overlay = Ui.card(this);
        overlay.addView(Ui.text(this, "Overlay", 17, Ui.TEXT, true));
        android.widget.Button reset = Ui.button(this, "Restablecer posición del overlay", false);
        reset.setOnClickListener(v -> {
            prefs.setInt("overlay_x", 24);
            prefs.setInt("overlay_y", 120);
            if (prefs.getBool("overlay_on", false)) {
                stopService(new Intent(this, OverlayService.class));
                startOverlay();
            }
            toast("Posición restablecida.");
        });
        overlay.addView(reset);
        android.widget.Button perm = Ui.button(this, "Permiso de overlay de Android", false);
        perm.setOnClickListener(v -> {
            if (Build.VERSION.SDK_INT >= 23) {
                startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:" + getPackageName())));
            }
        });
        overlay.addView(perm);
        content.addView(overlay);

        LinearLayout about = Ui.card(this);
        about.addView(Ui.text(this, "MoonClient Bedrock 0.1.0", 17, Ui.TEXT, true));
        about.addView(Ui.text(this,
                "Versión pequeña que mejorará poco a poco. App compañera legal: "
                + "requiere Minecraft Bedrock oficial de Google Play, no incluye "
                + "el juego, no lo modifica y no inyecta código. Sin cuentas, "
                + "sin anuncios, sin pagos y sin recopilar datos: todo queda en "
                + "tu teléfono.", 14, Ui.MUTED, false));
        about.addView(Ui.spacer(this, 8));
        about.addView(Ui.text(this,
                "Discord: discord.gg/N5BPNCdPkS\nYouTube: youtube.com/@soyhckrcitoo\n"
                + "Servidor: MoontopiaSMP.aternos.me:19132 (Bedrock)",
                13, Ui.MUTED, false));
        android.widget.Button yt = Ui.button(this, "Abrir YouTube de SoyHckrcitoo", false);
        yt.setOnClickListener(v -> startActivity(new Intent(Intent.ACTION_VIEW,
                Uri.parse("https://youtube.com/@soyhckrcitoo"))));
        about.addView(yt);
        content.addView(about);
    }
}
