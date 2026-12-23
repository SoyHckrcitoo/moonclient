package com.soyhckrcitoo.moonclient.bedrock;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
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

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * MoonClient Bedrock v0.2: módulos integrados como en Java, por las vías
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
    private Bitmap currentSkin;
    private String currentSkinPrompt = "";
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
        header.addView(Ui.chip(this, "v0.2", Ui.ACCENT));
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

    // ---------- Cosméticos ----------
    private void showCosmetics() {
        content.addView(Ui.title(this, "Cosméticos"));
        content.addView(Ui.spacer(this, 6));
        content.addView(Ui.text(this,
                "Todo gratis. Genera tu skin aquí y equípala en el vestidor del "
                + "juego (Perfil → Editar personaje → skins clásicas → importar).",
                15, Ui.MUTED, false));
        content.addView(Ui.spacer(this, 14));

        LinearLayout gen = Ui.card(this);
        gen.addView(Ui.text(this, "Generador de skins", 18, Ui.TEXT, true));
        gen.addView(Ui.text(this,
                "Describe tu skin y se genera en tu teléfono, sin nube. "
                + "Ej.: «galaxia morada con cuernos», «dragón rojo», «cyberpunk neón».",
                14, Ui.MUTED, false));
        EditText prompt = Ui.field(this, "Describe tu skin…", currentSkinPrompt);
        gen.addView(prompt);
        final ImageView preview = new ImageView(this);
        preview.setAdjustViewBounds(true);
        LinearLayout.LayoutParams plp = new LinearLayout.LayoutParams(
                Ui.dp(this, 150), Ui.dp(this, 300));
        plp.gravity = Gravity.CENTER_HORIZONTAL;
        plp.topMargin = Ui.dp(this, 14);
        preview.setLayoutParams(plp);
        if (currentSkin != null) preview.setImageBitmap(SkinGenerator.preview(currentSkin));
        gen.addView(preview);
        Button make = Ui.button(this, "Generar skin", true);
        make.setOnClickListener(v -> {
            String p = prompt.getText().toString();
            String blocked = Moderation.check(p);
            if (blocked != null) { toast(blocked); return; }
            currentSkinPrompt = p;
            currentSkin = SkinGenerator.generate(p);
            preview.setImageBitmap(SkinGenerator.preview(currentSkin));
        });
        gen.addView(make);
        Button share = Ui.button(this, "Guardar y compartir skin PNG", false);
        share.setOnClickListener(v -> shareSkin());
        gen.addView(share);
        content.addView(gen);

        content.addView(Ui.sectionLabel(this, "Catálogo Moon Cosmetics"));
        content.addView(Ui.text(this,
                "Mismos nombres y rarezas que en MoonClient Java. En Bedrock se "
                + "materializan como skins y packs.", 13, Ui.MUTED, false));
        content.addView(Ui.spacer(this, 10));
        try {
            JSONArray items = new JSONObject(readAsset("cosmetics.json"))
                    .getJSONArray("items");
            for (int i = 0; i < items.length(); i++) {
                JSONObject o = items.getJSONObject(i);
                LinearLayout card = Ui.card(this);
                card.addView(Ui.text(this, o.optString("name"), 16, Ui.TEXT, true));
                card.addView(Ui.text(this, o.optString("description"),
                        13, Ui.MUTED, false));
                LinearLayout row = Ui.row(this);
                row.addView(Ui.chip(this, o.optString("rarity"),
                        parseColor(o.optString("rarityColor", "#7cc4ff"))));
                row.addView(Ui.chip(this, o.optString("category"), Ui.MUTED));
                row.addView(Ui.chip(this, "Gratis", Ui.GOOD));
                card.addView(row);
                final String name = o.optString("name");
                Button skinBtn = Ui.button(this, "Crear skin inspirada en esto", false);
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
            content.addView(Ui.text(this, "No se pudo leer el catálogo: "
                    + e.getMessage(), 14, Ui.WARN, false));
        }
        setPrimaryAction("Generar skin", v -> {
            String p = prompt.getText().toString();
            String blocked = Moderation.check(p);
            if (blocked != null) { toast(blocked); return; }
            currentSkinPrompt = p;
            currentSkin = SkinGenerator.generate(p);
            preview.setImageBitmap(SkinGenerator.preview(currentSkin));
            scroll.scrollTo(0, 0);
        });
    }

    private void shareSkin() {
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
        texts.addView(Ui.text(this, "MoonClient Bedrock 0.2.0", 18, Ui.TEXT, true));
        texts.addView(Ui.text(this, "Your Minecraft. Your Universe.",
                13, Ui.MUTED, false));
        row.addView(texts);
        about.addView(row);
        about.addView(Ui.spacer(this, 10));
        about.addView(Ui.text(this,
                "Módulos integrados en el juego por las vías oficiales de Bedrock "
                + "(packs y Script API). Requiere Minecraft Bedrock oficial de "
                + "Google Play: no incluye el juego, no lo modifica y no inyecta "
                + "código. Sin cuentas, sin anuncios, sin pagos y sin recopilar "
                + "datos: todo queda en tu teléfono.", 14, Ui.MUTED, false));
        content.addView(about);
        setPrimaryAction("Generar e instalar pack", v -> installAddon());
    }
}
