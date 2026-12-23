package com.soyhckrcitoo.moonclient.bedrock;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import android.view.Display;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.text.SimpleDateFormat;
import java.util.ArrayDeque;
import java.util.Date;
import java.util.Locale;

/**
 * Overlay externo legal: ventana flotante de Android encima de otras apps,
 * solo con permiso SYSTEM_ALERT_WINDOW concedido por el usuario. No lee ni
 * modifica el juego; muestra reloj, cronómetro, CPS táctil, texto, batería,
 * tasa de refresco de pantalla y crosshair dibujado.
 */
public class OverlayService extends Service {
    private WindowManager wm;
    private LinearLayout panel;
    private TextView label;
    private View crosshair;
    private WindowManager.LayoutParams panelParams;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private Prefs prefs;

    private long stopwatchStart = -1;
    private long stopwatchAccum = 0;
    private final ArrayDeque<Long> taps = new ArrayDeque<>();
    private long lastTap = 0;

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            updateLabel();
            handler.postDelayed(this, 200);
        }
    };

    @Override public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        prefs = new Prefs(this);
        startForeground(7, notification());
        if (panel == null) showPanel();
        if (prefs.module("crosshair") && crosshair == null) showCrosshair();
        if (!prefs.module("crosshair") && crosshair != null) {
            wm.removeView(crosshair);
            crosshair = null;
        }
        handler.removeCallbacks(tick);
        handler.post(tick);
        return START_STICKY;
    }

    private Notification notification() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(new NotificationChannel(
                    "overlay", "Overlay MoonClient", NotificationManager.IMPORTANCE_LOW));
        }
        Intent open = new Intent(this, MainActivity.class);
        PendingIntent pi = PendingIntent.getActivity(this, 0, open,
                PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(this, "overlay")
                : new Notification.Builder(this);
        return b.setContentTitle("MoonClient overlay activo")
                .setContentText("Toca para abrir MoonClient. Apágalo en Módulos.")
                .setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentIntent(pi)
                .build();
    }

    private int overlayType() {
        return Build.VERSION.SDK_INT >= 26
                ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                : WindowManager.LayoutParams.TYPE_PHONE;
    }

    private void showPanel() {
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.HORIZONTAL);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(0xCC0A0E18);
        bg.setCornerRadius(28f);
        bg.setStroke(2, 0xFF2A3A5C);
        panel.setBackground(bg);
        panel.setPadding(28, 16, 20, 16);

        label = new TextView(this);
        label.setTextColor(0xFFE8F2FF);
        label.setTextSize(14);
        panel.addView(label);

        TextView close = new TextView(this);
        close.setText("  ✕");
        close.setTextColor(0xFF9DB4D8);
        close.setTextSize(16);
        close.setOnClickListener(v -> {
            prefs.setBool("overlay_on", false);
            stopSelf();
        });
        panel.addView(close);

        panelParams = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.WRAP_CONTENT,
                overlayType(),
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
                PixelFormat.TRANSLUCENT);
        panelParams.gravity = Gravity.TOP | Gravity.START;
        panelParams.x = prefs.getInt("overlay_x", 24);
        panelParams.y = prefs.getInt("overlay_y", 120);

        panel.setOnTouchListener(new View.OnTouchListener() {
            private int startX, startY;
            private float touchX, touchY;
            private boolean moved;

            @Override public boolean onTouch(View v, MotionEvent e) {
                switch (e.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        startX = panelParams.x; startY = panelParams.y;
                        touchX = e.getRawX(); touchY = e.getRawY();
                        moved = false;
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        int dx = (int) (e.getRawX() - touchX);
                        int dy = (int) (e.getRawY() - touchY);
                        if (Math.abs(dx) + Math.abs(dy) > 18) moved = true;
                        panelParams.x = startX + dx;
                        panelParams.y = startY + dy;
                        wm.updateViewLayout(panel, panelParams);
                        return true;
                    case MotionEvent.ACTION_UP:
                        prefs.setInt("overlay_x", panelParams.x);
                        prefs.setInt("overlay_y", panelParams.y);
                        if (!moved) onPanelTap();
                        return true;
                    default:
                        return false;
                }
            }
        });
        wm.addView(panel, panelParams);
    }

    private void onPanelTap() {
        long now = SystemClock.uptimeMillis();
        taps.addLast(now);
        while (!taps.isEmpty() && now - taps.peekFirst() > 1000) taps.pollFirst();
        if (prefs.module("stopwatch")) {
            if (now - lastTap < 350) {           // doble toque: reinicia
                stopwatchStart = -1;
                stopwatchAccum = 0;
            } else if (stopwatchStart < 0) {
                stopwatchStart = now;
            } else {
                stopwatchAccum += now - stopwatchStart;
                stopwatchStart = -1;
            }
        }
        lastTap = now;
        updateLabel();
    }

    private void showCrosshair() {
        crosshair = new View(this) {
            @Override protected void onDraw(android.graphics.Canvas c) {
                android.graphics.Paint p = new android.graphics.Paint();
                p.setColor(0xE6FFFFFF);
                p.setStrokeWidth(3f);
                float cx = getWidth() / 2f, cy = getHeight() / 2f, r = 16f, gap = 5f;
                c.drawLine(cx - r, cy, cx - gap, cy, p);
                c.drawLine(cx + gap, cy, cx + r, cy, p);
                c.drawLine(cx, cy - r, cx, cy - gap, p);
                c.drawLine(cx, cy + gap, cx, cy + r, p);
            }
        };
        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                120, 120, overlayType(),
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                        | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE,
                PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.CENTER;
        wm.addView(crosshair, lp);
    }

    private void updateLabel() {
        if (label == null) return;
        StringBuilder sb = new StringBuilder();
        if (prefs.module("texthud")) {
            String t = prefs.getString("hud_text", "MoontopiaSMP");
            if (t != null && !t.trim().isEmpty()) sb.append(t.trim()).append("\n");
        }
        if (prefs.module("clock")) {
            sb.append(new SimpleDateFormat("HH:mm:ss", Locale.getDefault())
                    .format(new Date())).append("\n");
        }
        if (prefs.module("stopwatch")) {
            long ms = stopwatchAccum
                    + (stopwatchStart >= 0 ? SystemClock.uptimeMillis() - stopwatchStart : 0);
            sb.append(String.format(Locale.US, "%d:%02d.%d",
                    ms / 60000, (ms / 1000) % 60, (ms / 100) % 10)).append("\n");
        }
        if (prefs.module("cps")) {
            long now = SystemClock.uptimeMillis();
            while (!taps.isEmpty() && now - taps.peekFirst() > 1000) taps.pollFirst();
            sb.append(taps.size()).append(" CPS táctil\n");
        }
        if (prefs.module("battery")) {
            Intent bat = registerReceiver(null,
                    new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (bat != null) {
                int level = bat.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
                int scale = bat.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
                if (level >= 0) sb.append("Batería ").append(level * 100 / scale).append("%\n");
            }
        }
        if (prefs.module("refreshrate")) {
            Display d = wm.getDefaultDisplay();
            sb.append(Math.round(d.getRefreshRate())).append(" Hz pantalla\n");
        }
        String text = sb.toString().trim();
        label.setText(text.isEmpty() ? "MoonClient" : text);
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacks(tick);
        if (wm != null) {
            if (panel != null) { wm.removeView(panel); panel = null; }
            if (crosshair != null) { wm.removeView(crosshair); crosshair = null; }
        }
        super.onDestroy();
    }
}
