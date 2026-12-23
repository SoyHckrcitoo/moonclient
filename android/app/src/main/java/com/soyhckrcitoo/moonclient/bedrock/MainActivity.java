package com.soyhckrcitoo.moonclient.bedrock;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * MoonClient Bedrock v0.4: módulos integrados como en Java, por las vías
 * oficiales del juego (behavior pack con Script API + resource pack con
 * JSON UI). Sin ventana externa y sin inyección. Exige el Minecraft
 * Bedrock oficial de Google Play; no lo incluye ni lo modifica. Gratis.
 */
public class MainActivity extends Activity {
    private Prefs prefs;
    private LinearLayout content;
    private LinearLayout nav;
    private LinearLayout actionBar;
    private ScrollView scroll;
    private String section = "inicio";
    private Updater.Update pendingUpdate;
    private boolean updateDismissed;
    private static boolean updateCheckedThisProcess;
    private static final int REQ_IMPORT = 41;

    private static final String[][] NAV = {
        {"inicio", "Inicio"}, {"modulos", "Módulos"}, {"packs", "Packs"},
        {"cosmeticos", "Cosméticos"}, {"ajustes", "Ajustes"}
    };
    private static final int[] NAV_ICONS = {
        R.drawable.ic_nav_inicio, R.drawable.ic_nav_modulos,
        R.drawable.ic_nav_packs, R.drawable.ic_nav_cosmeticos,
        R.drawable.ic_nav_ajustes
    };

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        prefs = new Prefs(this);

        LinearLayout root = Ui.column(this);
        root.setBackgroundColor(Ui.BG);

        // Cabecera fija con el icono de la app.
        LinearLayout header = Ui.row(this);
        int hp = Ui.dp(this, 20);
        header.setPadding(hp, Ui.dp(this, 16), hp, Ui.dp(this, 12));
        ImageView icon = new ImageView(this);
        icon.setImageResource(R.mipmap.ic_launcher);
        int iconSize = Ui.dp(this, 52);
        LinearLayout.LayoutParams ilp = new LinearLayout.LayoutParams(iconSize, iconSize);
        ilp.rightMargin = Ui.dp(this, 14);
        icon.setLayoutParams(ilp);
        header.addView(icon);
        LinearLayout titles = Ui.column(this);
        titles.addView(Ui.text(this, "MoonClient", 25, Ui.TEXT, true));
        titles.addView(Ui.text(this, "Bedrock · Your Minecraft. Your Universe.",
                13, Ui.MUTED, false));
        header.addView(titles, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        header.addView(Ui.chip(this, "v0.4", Ui.ACCENT));
        root.addView(header);

        scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        content = Ui.column(this);
        content.setPadding(hp, Ui.dp(this, 8), hp, Ui.dp(this, 24));
        scroll.addView(content);
        root.addView(scroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        // Botón principal siempre visible sobre la navegación.
        actionBar = Ui.column(this);
        actionBar.setBackgroundColor(Ui.BG_SOFT);
        actionBar.setPadding(hp, Ui.dp(this, 4), hp, Ui.dp(this, 12));
        root.addView(actionBar);

        nav = Ui.row(this);
        nav.setBackgroundColor(0xFF070B16);
        nav.setPadding(Ui.dp(this, 8), Ui.dp(this, 8), Ui.dp(this, 8), Ui.dp(this, 12));
        root.addView(nav);

        setContentView(root);
        show("inicio");
        checkForUpdates(false);
    }

    @Override
    protected void onResume() {
        super.onResume();
        show(section);
    }

    private void buildNav() {
        nav.removeAllViews();
        for (int i = 0; i < NAV.length; i++) {
            final String id = NAV[i][0];
            boolean active = id.equals(section);
            LinearLayout item = Ui.column(this);
            item.setGravity(Gravity.CENTER);
            item.setPadding(0, Ui.dp(this, 7), 0, Ui.dp(this, 7));
            if (active) {
                GradientDrawable g = new GradientDrawable();
                g.setColor(0xFF16263F);
                g.setCornerRadius(Ui.dp(this, 16));
                item.setBackground(g);
            }
            ImageView icon = new ImageView(this);
            icon.setImageResource(NAV_ICONS[i]);
            icon.setColorFilter(active ? Ui.ACCENT : Ui.FAINT);
            int s = Ui.dp(this, 23);
            LinearLayout.LayoutParams ilp = new LinearLayout.LayoutParams(s, s);
            ilp.gravity = Gravity.CENTER_HORIZONTAL;
            icon.setLayoutParams(ilp);
            item.addView(icon);
            TextView label = Ui.text(this, NAV[i][1], 11,
                    active ? Ui.TEXT : Ui.FAINT, active);
            label.setGravity(Gravity.CENTER);
            item.addView(label);
            item.setOnClickListener(v -> show(id));
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                    0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
            lp.leftMargin = Ui.dp(this, 2);
            lp.rightMargin = Ui.dp(this, 2);
            nav.addView(item, lp);
        }
    }

    private void show(String s) {
        section = s;
        buildNav();
        content.removeAllViews();
        actionBar.removeAllViews();
        switch (s) {
            case "modulos": showModules(); break;
            case "packs": showPacks(); break;
            case "cosmeticos": showCosmetics(); break;
            case "ajustes": showSettings(); break;
            default: showHome();
        }
        for (int i = 0; i < content.getChildCount(); i++) {
            Ui.animateIn(content.getChildAt(i), i);
        }
        scroll.scrollTo(0, 0);
    }

    private void toast(String msg) {
        Toast.makeText(this, msg, Toast.LENGTH_LONG).show();
    }

    /** Botón principal fijo inferior, según sección. */
    private void setPrimaryAction(String label, View.OnClickListener listener) {
        Button b = Ui.button(this, label, true);
        b.setTextSize(17);
        b.setPadding(Ui.dp(this, 18), Ui.dp(this, 15), Ui.dp(this, 18), Ui.dp(this, 15));
        b.setOnClickListener(listener);
        actionBar.addView(b);
    }

    // ---------- Inicio ----------
    private void showHome() {
        if (pendingUpdate != null && !updateDismissed) {
            LinearLayout upd = Ui.card(this);
            upd.addView(Ui.chip(this, "Actualización disponible", Ui.GOOD));
            upd.addView(Ui.text(this, "MoonClient Bedrock "
                    + pendingUpdate.version, 18, Ui.TEXT, true));
            upd.addView(Ui.text(this,
                    "Se instala encima de esta versión, sin desinstalar "
                    + "ni perder tus datos.", 14, Ui.MUTED, false));
            Button now = Ui.button(this, "Actualizar ahora", true);
            now.setOnClickListener(v -> downloadAndInstall(pendingUpdate));
            upd.addView(now);
            Button later = Ui.button(this, "Más tarde", false);
            later.setOnClickListener(v -> {
                updateDismissed = true;
                show(section);
            });
            upd.addView(later);
            content.addView(upd);
        }
        MinecraftCheck.Status st = MinecraftCheck.status(this);
        content.addView(Ui.title(this, "Tu cliente,\ndentro del juego."));
        content.addView(Ui.spacer(this, 6));
        content.addView(Ui.text(this,
                "Los módulos de MoonClient van integrados en Minecraft como en "
                + "Java: HUD con coordenadas, armadura, efectos, waypoints y más, "
                + "con un pack oficial del propio juego. Sin ventanas externas.",
                15, Ui.MUTED, false));
        content.addView(Ui.spacer(this, 16));

        LinearLayout card = Ui.card(this);
        card.addView(Ui.text(this, "Minecraft Bedrock oficial", 18, Ui.TEXT, true));
        if (st.installed) {
            card.addView(Ui.chip(this, "Instalado · versión " + st.versionName, Ui.GOOD));
            card.addView(Ui.spacer(this, 6));
            card.addView(Ui.text(this,
                    "Todo listo. Genera tu pack de módulos, impórtalo y actívalo "
                    + "en tu mundo: el HUD aparece dentro del juego.",
                    14, Ui.MUTED, false));
        } else {
            card.addView(Ui.chip(this, "No instalado", Ui.WARN));
            card.addView(Ui.spacer(this, 6));
            card.addView(Ui.text(this,
                    "MoonClient requiere Minecraft Bedrock oficial instalado desde "
                    + "Google Play. No incluye el juego ni lo sustituye.",
                    14, Ui.MUTED, false));
        }
        content.addView(card);

        LinearLayout how = Ui.card(this);
        how.addView(Ui.text(this, "Cómo se activa", 18, Ui.TEXT, true));
        how.addView(step("1", "Elige tus módulos en la pestaña Módulos."));
        how.addView(step("2", "Pulsa «Generar e instalar pack»: MoonClient crea tu "
                + ".mcaddon y se lo pasa a Minecraft."));
        how.addView(step("3", "En Minecraft: crea o edita un mundo → packs de "
                + "comportamiento y de recursos → activa MoonClient. Entra y el "
                + "HUD ya está dentro. En el chat, !moon muestra los comandos."));
        how.addView(Ui.spacer(this, 4));
        how.addView(Ui.text(this,
                "En servidores solo funciona si el servidor instala el pack: "
                + "ningún cliente legal puede meter módulos en servidores ajenos.",
                13, Ui.FAINT, false));
        content.addView(how);

        content.addView(Ui.text(this,
                "Gratis siempre: sin pagos, sin suscripciones, sin monedas. "
                + "No afiliado a Mojang ni Microsoft.", 12, Ui.FAINT, false));

        if (st.installed) {
            setPrimaryAction("▶  JUGAR", v -> {
                if (!MinecraftCheck.launch(this))
                    toast("No se pudo abrir Minecraft. Ábrelo desde su icono.");
            });
        } else {
            setPrimaryAction("Ir a Google Play", v -> MinecraftCheck.openPlayStore(this));
        }
    }

    private LinearLayout step(String number, String text) {
        LinearLayout row = Ui.row(this);
        row.setGravity(Gravity.TOP);
        TextView n = Ui.chip(this, number, Ui.ACCENT);
        row.addView(n);
        TextView t = Ui.text(this, text, 14, Ui.MUTED, false);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        lp.topMargin = Ui.dp(this, 6);
        lp.leftMargin = Ui.dp(this, 8);
        t.setLayoutParams(lp);
        row.addView(t);
        return row;
    }

    // ---------- Módulos ----------
    private void showModules() {
        content.addView(Ui.title(this, "Módulos"));
        content.addView(Ui.spacer(this, 6));
        content.addView(Ui.text(this,
                "Integrados en el juego con la Script API y JSON UI oficiales. "
                + "Activa los que quieras, genera el pack y actívalo en tu mundo. "
                + "Dentro del juego también puedes cambiarlos con !moon toggle.",
                15, Ui.MUTED, false));

        LinearLayout hudCard = Ui.card(this);
        hudCard.addView(Ui.text(this, "Etiqueta en el HUD", 17, Ui.TEXT, true));
        hudCard.addView(Ui.text(this,
                "Texto fijo en la esquina del HUD del juego.", 14, Ui.MUTED, false));
        EditText hud = Ui.field(this, "Texto HUD",
                prefs.getString("hud_text", "MoonClient"));
        hudCard.addView(hud);
        Button save = Ui.button(this, "Guardar texto", false);
        save.setOnClickListener(v -> {
            prefs.setString("hud_text", hud.getText().toString());
            toast("Texto guardado. Genera el pack para aplicarlo.");
        });
        hudCard.addView(save);
        content.addView(Ui.spacer(this, 14));
        content.addView(hudCard);

        String lastCat = "";
        for (Modules.Module m : Modules.ALL) {
            if (!m.category.equals(lastCat)) {
                lastCat = m.category;
                content.addView(Ui.sectionLabel(this, lastCat));
            }
            LinearLayout card = Ui.card(this);
            LinearLayout row = Ui.row(this);
            LinearLayout texts = Ui.column(this);
            texts.addView(Ui.text(this, m.name, 16, Ui.TEXT, true));
            texts.addView(Ui.text(this, m.note, 13, Ui.MUTED, false));
            int chipColor = m.state.equals("Integrado") ? Ui.GOOD : Ui.BAD;
            texts.addView(Ui.chip(this, m.state, chipColor));
            row.addView(texts, new LinearLayout.LayoutParams(
                    0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            if (m.toggleable) {
                Switch sw = Ui.toggle(this, prefs.module(m.id));
                sw.setOnCheckedChangeListener((btn, checked) -> {
                    prefs.setModule(m.id, checked);
                    toast(m.name + (checked ? " activado" : " desactivado")
                            + ". Genera el pack para aplicarlo.");
                });
                row.addView(sw);
            }
            card.addView(row);
            content.addView(card);
        }
        setPrimaryAction("Generar e instalar pack", v -> installAddon());
    }

    // ---------- Packs ----------
    private void showPacks() {
        content.addView(Ui.title(this, "Packs"));
        content.addView(Ui.spacer(this, 6));
        content.addView(Ui.text(this,
                "Tu pack de módulos se genera al momento con tus ajustes y se "
                + "importa en Minecraft. También puedes importar packs tuyos.",
                15, Ui.MUTED, false));
        content.addView(Ui.spacer(this, 14));

        LinearLayout own = Ui.card(this);
        own.addView(Ui.text(this, "Pack de módulos MoonClient", 18, Ui.TEXT, true));
        own.addView(Ui.text(this,
                ".mcaddon con resource pack (etiqueta HUD y crosshair) y behavior "
                + "pack (HUD integrado, waypoints, contadores, fullbright). "
                + "Actívalo en los ajustes de tu mundo, en packs de "
                + "comportamiento y de recursos.", 14, Ui.MUTED, false));
        Button install = Ui.button(this, "Generar e instalar en Minecraft", true);
        install.setOnClickListener(v -> installAddon());
        own.addView(install);
        content.addView(own);

        LinearLayout imp = Ui.card(this);
        imp.addView(Ui.text(this, "Importar pack tuyo", 18, Ui.TEXT, true));
        imp.addView(Ui.text(this,
                "Elige un .mcpack, .mcaddon o .mcworld y MoonClient se lo pasa "
                + "a Minecraft para importarlo. Respeta las licencias de sus autores.",
                14, Ui.MUTED, false));
        Button pick = Ui.button(this, "Elegir archivo", false);
        pick.setOnClickListener(v -> {
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            i.setType("*/*");
            i.addCategory(Intent.CATEGORY_OPENABLE);
            startActivityForResult(i, REQ_IMPORT);
        });
        imp.addView(pick);
        content.addView(imp);
        setPrimaryAction("Generar e instalar pack", v -> installAddon());
    }

    private void installAddon() {
        if (!MinecraftCheck.status(this).installed) {
            toast("Instala primero Minecraft Bedrock oficial desde Google Play.");
            MinecraftCheck.openPlayStore(this);
            return;
        }
        try {
            File addon = AddonGenerator.generate(this, prefs);
            shareToMinecraft(addon);
            toast("Pack generado. En Minecraft, actívalo en tu mundo "
                    + "(packs de comportamiento y de recursos).");
        } catch (Exception e) {
            toast("No se pudo generar el pack: " + e.getMessage());
        }
    }

    @Override
    protected void onActivityResult(int req, int result, Intent data) {
        super.onActivityResult(req, result, data);
        if (req == REQ_IMPORT && result == RESULT_OK && data != null
                && data.getData() != null) {
            importPack(data.getData());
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
                    if (total > 512L * 1024 * 1024)
                        throw new Exception("archivo demasiado grande");
                    os.write(buf, 0, n);
                }
            }
            shareToMinecraft(out);
        } catch (Exception e) {
            toast("No se pudo importar: " + e.getMessage());
        }
    }

    private void shareToMinecraft(File file) {
        if (!MinecraftCheck.status(this).installed) {
            toast("Instala primero Minecraft Bedrock oficial desde Google Play.");
            return;
        }
        Uri uri = ShareProvider.uriFor(file.getName());
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(uri, "application/octet-stream");
        i.setPackage(MinecraftCheck.PACKAGE);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try {
            startActivity(i);
        } catch (Exception e) {
            Intent share = new Intent(Intent.ACTION_SEND);
            share.setType("application/octet-stream");
            share.putExtra(Intent.EXTRA_STREAM, uri);
            share.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(Intent.createChooser(share, "Abrir con Minecraft"));
        }
    }

    // ---------- Cosméticos + buscador de skins NameMC ----------
    private int cosType = 0;
    private String cosQuery = "";
    private int cosShown = 30;
    private final java.util.concurrent.ExecutorService net =
            java.util.concurrent.Executors.newSingleThreadExecutor();

    private void showCosmetics() {
        content.addView(Ui.title(this, "Cosméticos"));
        content.addView(Ui.spacer(this, 6));
        content.addView(Ui.text(this,
                "35.000 cosméticos gratis: 2.500 de cada tipo, con memes y "
                + "animaciones de muerte y de kill. Toca un cosmético para "
                + "ver su vista previa animada, equipa uno por tipo y "
                + "genera el pack: se ven dentro del juego en mundos con el "
                + "pack activado.", 15, Ui.MUTED, false));
        content.addView(Ui.spacer(this, 14));
        showSkinSearch();
        showCatalog();
        setPrimaryAction("Generar e instalar pack", v -> installAddon());
    }


    private void showSkinSearch() {
        LinearLayout card = Ui.card(this);
        card.addView(Ui.text(this, "Buscador de skins", 18, Ui.TEXT, true));
        card.addView(Ui.text(this,
                "Busca por nombre de usuario y ponte la skin directo. "
                + "MoonClient la trae por la vía oficial de Mojang y se la "
                + "pasa a Minecraft para equiparla como skin clásica en el "
                + "vestidor (Bedrock no deja equiparla sin pasar por el "
                + "juego). NameMC bloquea la búsqueda directa (403), así "
                + "que queda como enlace para mirarlas allí.",
                14, Ui.MUTED, false));
        EditText query = Ui.field(this, "Usuario, ej. SoyHckrcitoo",
                prefs.getString("skin_query", ""));
        card.addView(query);
        LinearLayout results = Ui.column(this);
        Button search = Ui.button(this, "Buscar skin", true);
        search.setOnClickListener(v -> {
            String q = query.getText().toString().trim();
            prefs.setString("skin_query", q);
            results.removeAllViews();
            results.addView(Ui.text(this, "Buscando vía oficial de Mojang…",
                    14, Ui.MUTED, false));
            net.execute(() -> {
                Skins.SearchOutcome outcome = Skins.search(q);
                runOnUiThread(() -> renderSkinResults(results, outcome, q));
            });
        });
        card.addView(search);
        Button popular = Ui.button(this, "Ver skins populares", false);
        popular.setOnClickListener(v -> {
            results.removeAllViews();
            results.addView(Ui.text(this, "Cargando populares…",
                    14, Ui.MUTED, false));
            net.execute(() -> {
                Skins.SearchOutcome outcome = Skins.search("");
                runOnUiThread(() -> renderSkinResults(results, outcome, ""));
            });
        });
        card.addView(popular);
        card.addView(results);
        content.addView(card);
    }

    private void renderSkinResults(LinearLayout results,
                                   Skins.SearchOutcome outcome, String q) {
        results.removeAllViews();
        if (outcome.note != null) {
            results.addView(Ui.text(this, outcome.note, 13, Ui.FAINT, false));
        }
        if (outcome.results.isEmpty()) {
            results.addView(Ui.text(this,
                    outcome.error == null ? "Sin resultados." : outcome.error,
                    14, Ui.WARN, false));
        }
        for (Skins.SkinResult r : outcome.results) {
            LinearLayout rowCard = Ui.card(this);
            LinearLayout row = Ui.row(this);
            ImageView preview = new ImageView(this);
            LinearLayout.LayoutParams plp = new LinearLayout.LayoutParams(
                    Ui.dp(this, 64), Ui.dp(this, 128));
            plp.rightMargin = Ui.dp(this, 12);
            preview.setLayoutParams(plp);
            preview.setScaleType(ImageView.ScaleType.FIT_CENTER);
            row.addView(preview);
            net.execute(() -> {
                Bitmap bmp = Skins.preview(this, r);
                if (bmp != null) runOnUiThread(() -> preview.setImageBitmap(bmp));
            });
            LinearLayout texts = Ui.column(this);
            texts.addView(Ui.text(this, r.username, 16, Ui.TEXT, true));
            texts.addView(Ui.chip(this, r.source, Ui.ACCENT));
            row.addView(texts, new LinearLayout.LayoutParams(
                    0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            rowCard.addView(row);
            Button put = Ui.button(this, "Ponérmela directo", true);
            put.setOnClickListener(v -> putSkinOn(r));
            rowCard.addView(put);
            Button inNameMc = Ui.button(this, "Ver en NameMC", false);
            inNameMc.setOnClickListener(v -> {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(
                            "https://namemc.com/search?q="
                            + java.net.URLEncoder.encode(r.username, "UTF-8"))));
                } catch (Exception e) {
                    toast("No se pudo abrir el navegador.");
                }
            });
            rowCard.addView(inNameMc);
            results.addView(rowCard);
        }
    }

    private void putSkinOn(Skins.SkinResult r) {
        if (!MinecraftCheck.status(this).installed) {
            toast("Instala primero Minecraft Bedrock oficial desde Google Play.");
            MinecraftCheck.openPlayStore(this);
            return;
        }
        toast("Descargando skin de " + r.username + "…");
        net.execute(() -> {
            try {
                File png = Skins.downloadSkin(this, r);
                File out = new File(ShareProvider.shareDir(this),
                        "moonclient-skin.png");
                try (InputStream in = new java.io.FileInputStream(png);
                     OutputStream os = new FileOutputStream(out)) {
                    byte[] buf = new byte[8192];
                    int n;
                    while ((n = in.read(buf)) > 0) os.write(buf, 0, n);
                }
                runOnUiThread(() -> {
                    shareToMinecraft(out);
                    toast("Skin enviada a Minecraft: equípala en Perfil → "
                            + "Editar personaje → skins clásicas.");
                });
            } catch (Exception e) {
                runOnUiThread(() -> toast("No se pudo descargar la skin: "
                        + e.getMessage()));
            }
        });
    }

    private void showCatalog() {
        content.addView(Ui.sectionLabel(this, "Catálogo · 2.500 por tipo"));
        // Selector de tipo con scroll horizontal.
        android.widget.HorizontalScrollView hsv =
                new android.widget.HorizontalScrollView(this);
        hsv.setHorizontalScrollBarEnabled(false);
        LinearLayout chips = Ui.row(this);
        for (int t = 0; t < Cosmetics.TYPE_IDS.length; t++) {
            final int type = t;
            Button chip = Ui.button(this, Cosmetics.TYPE_NAMES[t], t == cosType);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.rightMargin = Ui.dp(this, 8);
            lp.topMargin = 0;
            chip.setLayoutParams(lp);
            chip.setOnClickListener(v -> {
                cosType = type;
                cosShown = 30;
                show("cosmeticos");
            });
            chips.addView(chip);
        }
        hsv.addView(chips);
        content.addView(hsv);
        content.addView(Ui.spacer(this, 10));

        int equipped = Cosmetics.equipped(prefs, cosType);
        content.addView(Ui.text(this,
                Cosmetics.TYPE_NAMES[cosType] + " · 2.500 · "
                + Cosmetics.TYPE_HOW[cosType]
                + (equipped >= 0
                        ? "\nEquipado: " + Cosmetics.name(cosType, equipped)
                        : "\nSin equipar en este tipo."),
                13, Ui.MUTED, false));
        content.addView(Ui.spacer(this, 8));

        LinearLayout searchRow = Ui.row(this);
        EditText search = Ui.field(this, "Buscar en "
                + Cosmetics.TYPE_NAMES[cosType] + "…", cosQuery);
        searchRow.addView(search, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        Button go = Ui.button(this, "Buscar", false);
        LinearLayout.LayoutParams glp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT);
        glp.leftMargin = Ui.dp(this, 8);
        go.setLayoutParams(glp);
        go.setOnClickListener(v -> {
            cosQuery = search.getText().toString().trim();
            cosShown = 30;
            show("cosmeticos");
        });
        searchRow.addView(go);
        content.addView(searchRow);
        content.addView(Ui.spacer(this, 12));

        String q = cosQuery.toLowerCase(java.util.Locale.ROOT);
        int rendered = 0;
        int total = 0;
        for (int i = 0; i < Cosmetics.PER_TYPE; i++) {
            if (!Cosmetics.matches(cosType, i, q)) continue;
            total++;
            if (rendered >= cosShown) continue;
            rendered++;
            final int index = i;
            LinearLayout card = Ui.card(this);
            LinearLayout row = Ui.row(this);
            PreviewView thumb = new PreviewView(this, cosType, i, false);
            int ds = Ui.dp(this, 64);
            LinearLayout.LayoutParams dlp = new LinearLayout.LayoutParams(ds, ds);
            dlp.rightMargin = Ui.dp(this, 12);
            thumb.setLayoutParams(dlp);
            row.addView(thumb);
            LinearLayout texts = Ui.column(this);
            texts.addView(Ui.text(this, Cosmetics.name(cosType, i),
                    15, Ui.TEXT, true));
            LinearLayout chipRow = Ui.row(this);
            chipRow.addView(Ui.chip(this, Cosmetics.rarity(i),
                    Cosmetics.rarityColor(Cosmetics.rarity(i))));
            chipRow.addView(Ui.chip(this, "#" + (i + 1), Ui.FAINT));
            chipRow.addView(Ui.chip(this, "Gratis", Ui.GOOD));
            texts.addView(chipRow);
            row.addView(texts, new LinearLayout.LayoutParams(
                    0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            card.addView(row);
            boolean isEquipped = equipped == i;
            Button equip = Ui.button(this,
                    isEquipped ? "Equipado ✓ (toca para quitar)" : "Equipar",
                    isEquipped);
            equip.setOnClickListener(v -> {
                Cosmetics.equip(prefs, cosType, isEquipped ? -1 : index);
                toast(isEquipped ? "Cosmético quitado."
                        : Cosmetics.name(cosType, index)
                        + " equipado. Genera el pack para verlo en el juego.");
                show("cosmeticos");
            });
            card.addView(equip);
            card.setOnClickListener(v -> showCosmeticPreview(cosType, index));
            content.addView(card);
        }
        content.addView(Ui.text(this,
                "Mostrando " + rendered + " de " + total
                + " en " + Cosmetics.TYPE_NAMES[cosType] + ".",
                13, Ui.FAINT, false));
        if (rendered < total) {
            Button more = Ui.button(this, "Ver más", false);
            more.setOnClickListener(v -> {
                cosShown += 30;
                show("cosmeticos");
            });
            content.addView(more);
        }
    }


    /** Vista previa animada del cosmético, con equipar desde ahí. */
    private void showCosmeticPreview(int type, int index) {
        LinearLayout box = Ui.column(this);
        int pad = Ui.dp(this, 20);
        box.setPadding(pad, pad, pad, Ui.dp(this, 8));
        box.setBackgroundColor(Ui.BG_SOFT);
        PreviewView preview = new PreviewView(this, type, index, true);
        LinearLayout.LayoutParams plp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(this, 320));
        preview.setLayoutParams(plp);
        box.addView(preview);
        box.addView(Ui.text(this, Cosmetics.name(type, index),
                20, Ui.TEXT, true));
        LinearLayout chipRow = Ui.row(this);
        chipRow.addView(Ui.chip(this, Cosmetics.TYPE_NAMES[type], Ui.ACCENT));
        chipRow.addView(Ui.chip(this, Cosmetics.rarity(index),
                Cosmetics.rarityColor(Cosmetics.rarity(index))));
        chipRow.addView(Ui.chip(this, "#" + (index + 1), Ui.FAINT));
        chipRow.addView(Ui.chip(this, "Gratis", Ui.GOOD));
        box.addView(chipRow);
        box.addView(Ui.spacer(this, 8));
        box.addView(Ui.text(this, Cosmetics.TYPE_HOW[type]
                + ". Vista previa orientativa: en el juego se ve con "
                + "partículas, sonidos y mensajes de la Script API en "
                + "mundos con el pack activado.", 14, Ui.MUTED, false));
        boolean isEquipped = Cosmetics.equipped(prefs, type) == index;
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setView(box)
                .setPositiveButton(isEquipped ? "Quitar" : "Equipar",
                        (d, w) -> {
                            Cosmetics.equip(prefs, type,
                                    isEquipped ? -1 : index);
                            toast(isEquipped ? "Cosmético quitado."
                                    : Cosmetics.name(type, index)
                                    + " equipado. Genera el pack para "
                                    + "verlo en el juego.");
                            show("cosmeticos");
                        })
                .setNegativeButton("Cerrar", null)
                .create();
        dialog.show();
    }

    // ---------- Actualizaciones dentro de la app ----------
    private void checkForUpdates(boolean manual) {
        if (!manual && updateCheckedThisProcess) return;
        updateCheckedThisProcess = true;
        if (manual) toast("Buscando actualizaciones…");
        net.execute(() -> {
            try {
                Updater.Update u = Updater.check(this);
                runOnUiThread(() -> {
                    if (u != null) {
                        pendingUpdate = u;
                        updateDismissed = false;
                        if (manual) {
                            toast("Hay una versión nueva: " + u.version);
                        }
                        show(section);
                    } else if (manual) {
                        toast("Ya tienes la última versión ("
                                + Updater.currentVersion(this) + ").");
                    }
                });
            } catch (Exception e) {
                // Al abrir, silencio si no hay red; manual avisa.
                if (manual) {
                    runOnUiThread(() -> toast(
                            "No se pudo buscar actualizaciones: "
                            + e.getMessage()));
                }
            }
        });
    }

    private void downloadAndInstall(Updater.Update u) {
        if (u == null) return;
        if (Build.VERSION.SDK_INT >= 26
                && !getPackageManager().canRequestPackageInstalls()) {
            toast("Permite instalar apps de MoonClient para actualizar "
                    + "encima sin desinstalar.");
            try {
                startActivity(new Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName())));
            } catch (Exception e) {
                toast("Abre Ajustes → Apps → MoonClient → Instalar apps "
                        + "desconocidas y actívalo.");
            }
            return;
        }
        toast("Descargando MoonClient " + u.version + "…");
        net.execute(() -> {
            try {
                File apk = Updater.download(this, u, pct -> {
                    if (pct == 50 || pct == 100) {
                        runOnUiThread(() -> toast("Descargando… " + pct + "%"));
                    }
                });
                runOnUiThread(() -> {
                    Uri uri = ShareProvider.uriFor(apk.getName());
                    Intent i = new Intent(Intent.ACTION_VIEW);
                    i.setDataAndType(uri,
                            "application/vnd.android.package-archive");
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                            | Intent.FLAG_ACTIVITY_NEW_TASK);
                    try {
                        startActivity(i);
                        toast("Instalando encima: tus datos se quedan.");
                    } catch (Exception e) {
                        toast("No se pudo abrir el instalador: "
                                + e.getMessage());
                    }
                });
            } catch (Exception e) {
                runOnUiThread(() -> toast("No se pudo descargar la "
                        + "actualización: " + e.getMessage()));
            }
        });
    }

    // ---------- Ajustes ----------
    private void showSettings() {
        content.addView(Ui.title(this, "Ajustes"));
        content.addView(Ui.spacer(this, 14));

        LinearLayout modules = Ui.card(this);
        modules.addView(Ui.text(this, "Módulos", 18, Ui.TEXT, true));
        modules.addView(Ui.text(this,
                "Restablece los módulos a los valores de serie (todos activos). "
                + "Después genera el pack otra vez para aplicarlo en el juego.",
                14, Ui.MUTED, false));
        Button reset = Ui.button(this, "Restablecer módulos", false);
        reset.setOnClickListener(v -> {
            for (Modules.Module m : Modules.ALL) {
                if (m.toggleable) prefs.setModule(m.id, true);
            }
            prefs.setString("hud_text", "MoonClient");
            toast("Módulos restablecidos. Genera el pack para aplicarlo.");
            show("ajustes");
        });
        modules.addView(reset);
        content.addView(modules);

        LinearLayout upd = Ui.card(this);
        upd.addView(Ui.text(this, "Actualizaciones", 18, Ui.TEXT, true));
        upd.addView(Ui.text(this,
                "Versión instalada: " + Updater.currentVersion(this) + ". MoonClient "
                + "comprueba la última release de GitHub al abrir y te "
                + "avisa aquí dentro. Actualizar instala encima, sin "
                + "desinstalar ni perder datos. Para eso Android pide "
                + "permiso de instalar apps de MoonClient la primera vez.",
                14, Ui.MUTED, false));
        Button checkBtn = Ui.button(this, "Buscar actualizaciones", false);
        checkBtn.setOnClickListener(v -> checkForUpdates(true));
        upd.addView(checkBtn);
        if (pendingUpdate != null) {
            Button now = Ui.button(this,
                    "Actualizar ahora a " + pendingUpdate.version, true);
            now.setOnClickListener(v -> downloadAndInstall(pendingUpdate));
            upd.addView(now);
        }
        content.addView(upd);

        LinearLayout about = Ui.card(this);
        LinearLayout row = Ui.row(this);
        ImageView icon = new ImageView(this);
        icon.setImageResource(R.mipmap.ic_launcher);
        int s = Ui.dp(this, 56);
        LinearLayout.LayoutParams ilp = new LinearLayout.LayoutParams(s, s);
        ilp.rightMargin = Ui.dp(this, 14);
        icon.setLayoutParams(ilp);
        row.addView(icon);
        LinearLayout texts = Ui.column(this);
        texts.addView(Ui.text(this, "MoonClient Bedrock " + Updater.currentVersion(this), 18, Ui.TEXT, true));
        texts.addView(Ui.text(this, "Your Minecraft. Your Universe.",
                13, Ui.MUTED, false));
        row.addView(texts);
        about.addView(row);
        about.addView(Ui.spacer(this, 10));
        about.addView(Ui.text(this,
                "Módulos integrados en el juego por las vías oficiales de Bedrock "
                + "(packs y Script API). Requiere Minecraft Bedrock oficial de "
                + "Google Play: no incluye el juego, no lo modifica y no inyecta "
                + "código. Sin cuentas, sin anuncios y sin pagos. Solo usa "
                + "internet para buscar skins y actualizaciones cuando "
                + "tú lo pides o al abrir; el resto queda en tu teléfono.",
                14, Ui.MUTED, false));
        content.addView(about);
        setPrimaryAction("Generar e instalar pack", v -> installAddon());
    }
}
