package com.soyhckrcitoo.moonclient.bedrock;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.Switch;
import android.widget.TextView;

/**
 * Identidad MoonClient premium: fondo casi negro azulado, tarjetas glass
 * sobrias, acento azul lunar y violeta con moderación. Sin degradados
 * chillones ni aspecto de plantilla.
 */
final class Ui {
    static final int BG = 0xFF05070D;
    static final int BG_SOFT = 0xFF0A0F1C;
    static final int CARD = 0xE60D1424;
    static final int CARD_EDGE = 0xFF22345C;
    static final int TEXT = 0xFFF2F6FF;
    static final int MUTED = 0xFFA9BCD9;
    static final int FAINT = 0xFF7186A8;
    static final int ACCENT = 0xFF7CC4FF;
    static final int VIOLET = 0xFF9D7BFF;
    static final int GOOD = 0xFF5EEAD4;
    static final int WARN = 0xFFFFD24D;
    static final int BAD = 0xFFFF8A8A;

    private Ui() {}

    static int dp(Context c, int v) {
        return Math.round(v * c.getResources().getDisplayMetrics().density);
    }

    static LinearLayout column(Context c) {
        LinearLayout l = new LinearLayout(c);
        l.setOrientation(LinearLayout.VERTICAL);
        return l;
    }

    static LinearLayout row(Context c) {
        LinearLayout l = new LinearLayout(c);
        l.setOrientation(LinearLayout.HORIZONTAL);
        l.setGravity(Gravity.CENTER_VERTICAL);
        return l;
    }

    static TextView text(Context c, String s, float size, int color, boolean bold) {
        TextView t = new TextView(c);
        t.setText(s);
        t.setTextSize(size);
        t.setTextColor(color);
        t.setLineSpacing(0, 1.18f);
        if (bold) t.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
        return t;
    }

    static TextView title(Context c, String s) {
        TextView t = text(c, s, 27, TEXT, true);
        t.setLetterSpacing(-0.01f);
        return t;
    }

    static TextView sectionLabel(Context c, String s) {
        TextView t = text(c, s.toUpperCase(), 12, ACCENT, true);
        t.setLetterSpacing(0.14f);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(c, 18);
        lp.bottomMargin = dp(c, 10);
        t.setLayoutParams(lp);
        return t;
    }

    static GradientDrawable glass(Context c, int fill, int radius) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(fill);
        g.setCornerRadius(dp(c, radius));
        g.setStroke(Math.max(1, dp(c, 1)), CARD_EDGE);
        return g;
    }

    static LinearLayout card(Context c) {
        LinearLayout l = column(c);
        l.setBackground(glass(c, CARD, 22));
        int p = dp(c, 18);
        l.setPadding(p, p, p, p);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.bottomMargin = dp(c, 12);
        l.setLayoutParams(lp);
        l.setElevation(dp(c, 2));
        return l;
    }

    static Button button(Context c, String label, boolean primary) {
        Button b = new Button(c);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(16);
        b.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
        b.setTextColor(primary ? 0xFF04101F : TEXT);
        GradientDrawable g = new GradientDrawable();
        g.setColor(primary ? ACCENT : 0xFF141E36);
        g.setCornerRadius(dp(c, 16));
        if (!primary) g.setStroke(Math.max(1, dp(c, 1)), CARD_EDGE);
        b.setBackground(new RippleDrawable(
                ColorStateList.valueOf(primary ? 0x3304101F : 0x337CC4FF), g, null));
        b.setPadding(dp(c, 18), dp(c, 13), dp(c, 18), dp(c, 13));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(c, 10);
        b.setLayoutParams(lp);
        return b;
    }

    static EditText field(Context c, String hint, String value) {
        EditText e = new EditText(c);
        e.setHint(hint);
        e.setText(value);
        e.setTextSize(15);
        e.setTextColor(TEXT);
        e.setHintTextColor(FAINT);
        e.setBackground(glass(c, 0xFF0A1120, 14));
        int p = dp(c, 14);
        e.setPadding(p, dp(c, 12), p, dp(c, 12));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(c, 10);
        e.setLayoutParams(lp);
        return e;
    }

    static Switch toggle(Context c, boolean checked) {
        Switch sw = new Switch(c);
        sw.setChecked(checked);
        sw.setShowText(false);
        ColorStateList thumb = new ColorStateList(
                new int[][]{{android.R.attr.state_checked}, {}},
                new int[]{0xFF04101F, 0xFFB9CBE8});
        ColorStateList track = new ColorStateList(
                new int[][]{{android.R.attr.state_checked}, {}},
                new int[]{ACCENT, 0xFF26365C});
        sw.setThumbTintList(thumb);
        sw.setTrackTintList(track);
        return sw;
    }

    static View spacer(Context c, int h) {
        View v = new View(c);
        v.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(c, h)));
        return v;
    }

    static TextView chip(Context c, String label, int color) {
        TextView t = text(c, label, 11, color, true);
        t.setLetterSpacing(0.04f);
        GradientDrawable g = new GradientDrawable();
        g.setColor(Color.argb(34, Color.red(color), Color.green(color), Color.blue(color)));
        g.setCornerRadius(dp(c, 20));
        g.setStroke(Math.max(1, dp(c, 1)),
                Color.argb(90, Color.red(color), Color.green(color), Color.blue(color)));
        t.setBackground(g);
        t.setPadding(dp(c, 10), dp(c, 4), dp(c, 10), dp(c, 4));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(c, 8);
        lp.rightMargin = dp(c, 6);
        t.setLayoutParams(lp);
        return t;
    }

    /** Entrada suave: fade + subida corta, escalonada por índice. */
    static void animateIn(View v, int index) {
        v.setAlpha(0f);
        v.setTranslationY(dp(v.getContext(), 14));
        v.animate().alpha(1f).translationY(0f)
                .setStartDelay(Math.min(index, 8) * 45L)
                .setDuration(380)
                .setInterpolator(new android.view.animation.DecelerateInterpolator())
                .start();
    }
}
