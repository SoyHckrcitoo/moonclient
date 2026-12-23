// MoonClient — web de descarga: detección de dispositivo, parallax y reveal.
(function () {
  "use strict";
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var RELEASE = "https://github.com/SoyHckrcitoo/moonclient/releases";
  var PLATFORMS = {
    windows: {
      name: "Windows",
      url: "downloads/MoonClient-Setup-0.2.1.exe",
      label: "Descargar para Windows",
      eyebrow: "Cliente + launcher para Minecraft Java · Windows 10/11",
      lead: "Estás en Windows: MoonClient es tu cliente y launcher premium de Minecraft Java, con módulos HUD y PvP, Moon Library con Modrinth y CurseForge, perfiles aislados y cosméticos gratis.",
      note: "Descarga directa desde esta web, sin cuenta de GitHub ni iniciar sesión. Aún no está firmado con certificado de pago, así que SmartScreen puede avisar la primera vez: «Más información» → «Ejecutar de todas formas».",
      note2: "Instalador sin firmar por ahora: SmartScreen puede avisar. Tus ajustes y perfiles se conservan al actualizar."
    },
    android: {
      name: "Android",
      url: "downloads/MoonClient-Bedrock-0.5.0.apk",
      label: "Descargar APK para Android",
      eyebrow: "MoonClient Bedrock · Android · Requiere Minecraft de Google Play",
      lead: "Estás en Android: MoonClient Bedrock es la versión pequeña para tu teléfono, con módulos integrados dentro del juego mediante packs oficiales, HUD en pantalla, 35.000 cosméticos y buscador de skins NameMC. Exige Minecraft Bedrock oficial instalado desde Google Play y mejorará poco a poco.",
      note: "Descarga directa del APK (395 KB) desde esta web, sin cuenta de GitHub ni iniciar sesión. Android te pedirá permitir instalar desde tu navegador. MoonClient no incluye Minecraft: si no lo tienes, la app te manda a su ficha oficial de Google Play.",
      note2: "APK firmado en modo debug por ahora. Necesitas Minecraft Bedrock oficial de Google Play para jugar; MoonClient no lo incluye ni lo modifica."
    },
    other: {
      name: "tu dispositivo",
      url: RELEASE + "/latest",
      label: "Ver todas las descargas",
      eyebrow: "MoonClient · Windows y Android",
      lead: "MoonClient tiene versión para Windows (cliente Java completo) y para Android (Bedrock móvil). En tu dispositivo aún no hay versión nativa, pero puedes ver todas las descargas y el código en GitHub.",
      note: "El botón lleva a la última release de GitHub con el instalador de Windows, el portable, el APK de Android y el código fuente.",
      note2: "Windows y Android por ahora. El código es abierto: puedes compilarlo o seguir el proyecto en GitHub."
    }
  };
  function detect() {
    var ua = navigator.userAgent || "";
    var platform = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "";
    if (/Android/i.test(ua)) return "android";
    if (/Windows/i.test(ua) || /Win/i.test(platform)) return "windows";
    return "other";
  }
  function deviceName() {
    var ua = navigator.userAgent || "";
    if (/Android/i.test(ua)) return "Android";
    if (/iPhone|iPad|iPod/i.test(ua)) return "iOS";
    if (/Windows/i.test(ua)) return "Windows";
    if (/Macintosh|Mac OS/i.test(ua)) return "macOS";
    if (/Linux/i.test(ua)) return "Linux";
    return "tu dispositivo";
  }
  var detected = detect();
  function apply(key, manual) {
    var p = PLATFORMS[key] || PLATFORMS.other;
    document.body.dataset.device = key;
    document.querySelectorAll("[data-download]").forEach(function (a) { a.href = p.url; });
    document.querySelectorAll("[data-download-label]").forEach(function (el) { el.textContent = p.label; });
    var set = function (id, text) { var el = document.getElementById(id); if (el) el.textContent = text; };
    set("device-eyebrow", p.eyebrow);
    set("device-lead", p.lead);
    set("device-note", p.note);
    set("device-note-2", p.note2);
    set("device-detected", manual ? "Mostrando la versión de " + p.name + "." : "Detectado: " + deviceName() + ". Te mostramos tu versión.");
    document.querySelectorAll("[data-platform]").forEach(function (b) {
      b.setAttribute("aria-pressed", b.dataset.platform === key ? "true" : "false");
    });
    var bedrock = document.getElementById("card-bedrock");
    var req = document.getElementById("card-requisitos");
    if (bedrock) bedrock.classList.toggle("device-match", key === "android");
    if (req) req.classList.toggle("device-match", key === "windows");
  }
  document.querySelectorAll("[data-platform]").forEach(function (b) {
    b.addEventListener("click", function () { apply(b.dataset.platform, true); });
  });
  apply(detected, false);

  // Reveal on scroll
  var items = document.querySelectorAll(".reveal");
  if (reduce || !("IntersectionObserver" in window)) {
    items.forEach(function (el) { el.classList.add("visible"); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { entry.target.classList.add("visible"); io.unobserve(entry.target); }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    items.forEach(function (el) { io.observe(el); });
  }
  if (reduce) return;

  // Barra de progreso + parallax de capas al hacer scroll (rAF, solo transform)
  var bar = document.createElement("div"); bar.className = "progress"; document.body.appendChild(bar);
  var layers = Array.prototype.slice.call(document.querySelectorAll("[data-parallax]"));
  var ticking = false;
  function onScroll() {
    if (ticking) return; ticking = true;
    requestAnimationFrame(function () {
      var y = window.scrollY || 0;
      var max = document.documentElement.scrollHeight - window.innerHeight;
      bar.style.width = (max > 0 ? (y / max) * 100 : 0) + "%";
      layers.forEach(function (el) {
        var speed = parseFloat(el.dataset.parallax) || 0;
        el.style.translate = "0 " + (y * speed) + "px";
      });
      ticking = false;
    });
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // Campo de estrellas con parallax de ratón/dedo en el hero
  var canvas = document.getElementById("stars");
  if (canvas && canvas.getContext) {
    var ctx = canvas.getContext("2d"), stars = [], mx = 0, my = 0, w = 0, h = 0;
    function resize() {
      var r = canvas.parentElement.getBoundingClientRect();
      w = canvas.width = Math.max(320, r.width); h = canvas.height = Math.max(320, r.height);
      stars = [];
      var n = Math.min(170, Math.floor(w * h / 9000));
      for (var i = 0; i < n; i++) stars.push({ x: Math.random() * w, y: Math.random() * h, z: 0.25 + Math.random() * 0.75, r: Math.random() * 1.5 + 0.4 });
    }
    function draw() {
      ctx.clearRect(0, 0, w, h);
      stars.forEach(function (s) {
        var tw = 0.55 + 0.45 * Math.sin(Date.now() / 900 + s.x);
        ctx.globalAlpha = 0.25 + 0.65 * s.z * tw;
        ctx.fillStyle = "#cfe2ff";
        ctx.beginPath();
        ctx.arc(s.x + mx * 26 * s.z, s.y + my * 18 * s.z + (window.scrollY || 0) * 0.06 * s.z, s.r, 0, 6.2832);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
      requestAnimationFrame(draw);
    }
    resize(); draw();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", function (e) {
      mx = (e.clientX / window.innerWidth - 0.5) * 2;
      my = (e.clientY / window.innerHeight - 0.5) * 2;
    }, { passive: true });
  }

  // Tilt 3D suave de la vista previa (solo puntero fino)
  var mock = document.querySelector("[data-tilt] .mock-window");
  if (mock && window.matchMedia("(pointer: fine)").matches) {
    var wrap = mock.parentElement;
    wrap.addEventListener("pointermove", function (e) {
      var r = wrap.getBoundingClientRect();
      var dx = (e.clientX - r.left) / r.width - 0.5;
      var dy = (e.clientY - r.top) / r.height - 0.5;
      mock.style.transform = "rotateY(" + dx * 7 + "deg) rotateX(" + (-dy * 7) + "deg)";
    });
    wrap.addEventListener("pointerleave", function () { mock.style.transform = ""; });
  }
})();

// Skin real de SoyHckrcitoo (64×64, cuernos morados pintados en la
// textura) para la demo: incrustada como data URI para que nunca haya
// rutas rotas; el mismo PNG está en assets/skin-soyhckrcitoo.png.
window.MoonSkin = (function () {
  "use strict";
  var DATA_URI = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAMAAACdt4HsAAAAV1BMVEUAAAAAAAADAwMJCQkKAQ8LCwsNDQ0PDw8WACkYASMcHBwmADhGBmVMCG5sU0OXl5eYfm2bdHSdEOGkEOumCvGppKKtCvuuloaxsbGyhmizhGK5ubnAnIOvCmL9AAAAAXRSTlMAQObYZgAAAhlJREFUWMPdlolygyAQhgnLEUps0kut5f2fswuC2RjwTNuZ/jMJAu7HzyUwFgUAUkJQSNlYvihTfK2XSmsVERkA1jOG9WUANiyFMEUAXP+zklIpjDepG2ytfA8wHgGua5oNAGzUG7DQeMAF1gOk8gbsBQFdc3ne4AC8gerSO8gAvMF8oJRVVVcR8Fqd0AhZD/3A1wnwTtdE+Ek0D1WNBGHs6e3tZMNQ9uUhDYCaWW2sT0N/+3L/BwrHX6oqOQjxRkEsxzRatUJjfcykcgVMav+ixlUEPjKEG4H5WJ7CrfYAY+3d/CcA56bX0Ygx4IDrTIdBMJIdR4OIVp1zAJy70DxmlJCxCxqGherngTEj7+cfB+uAgObTuc8GAUchxHUQowOiY2YawRFhvJjY1jlxVNu2Z5qnouW+iX2Abhng46MA6PYC7rrA83KOT2sOMKsBcPC6lqdHa1cBiGJ8XdtdgN0O1o7BbwC+RroFtO0s4CWoD/ZPA6DtdQ7ChyUOXqiDpQA30uMABHRme/QPAJt1uy4Z30whyQ865emZVMQtMGRWk/8e8Bi17ewr9DNCNvP9blzS3tcWkw91kBUN9ktmnM9+RNYBOgrgWwDdToCbdrD0uJ/dbJsAZJ8O94TSMbV0cxWPupuGMlHLABPN/hVgYgyK94LS9+AJxckZO1wIwvUg3gsoLe3C8a5M+eK9oPRdGAOyx/oaB3P3gm+Xc0Go8lYoRAAAAABJRU5ErkJggg==";
  var img = null, ready = false, waiters = [];
  function ensure(cb) {
    if (ready) { if (cb) cb(); return; }
    if (cb) waiters.push(cb);
    if (img) return;
    img = new Image();
    img.onload = function () {
      ready = true;
      waiters.splice(0).forEach(function (fn) { try { fn(); } catch (e) { /* noop */ } });
    };
    img.src = DATA_URI;
  }
  function parse(c) {
    var m = String(c || "").match(/^#([0-9a-f]{6})$/i);
    if (m) { var n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
    m = String(c || "").match(/rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
    return m ? [+m[1], +m[2], +m[3]] : [124, 196, 255];
  }
  function rgba(c, a) { var v = parse(c); return "rgba(" + v[0] + "," + v[1] + "," + v[2] + "," + a + ")"; }
  function mix(a, b, f) {
    var A = parse(a), B = parse(b);
    return "rgb(" + A.map(function (x, i) { return Math.round(x + (B[i] - x) * f); }).join(",") + ")";
  }
  function glowDot(ctx, x, y, r, color, alpha) {
    if (alpha <= 0 || r <= 0) return;
    var g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2);
    g.addColorStop(0, rgba(color, alpha * 0.85));
    g.addColorStop(0.35, rgba(color, alpha * 0.3));
    g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r * 3.2, 0, 6.2832); ctx.fill();
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.fillStyle = mix(color, "#ffffff", 0.45);
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
    ctx.globalAlpha = 1;
  }
  function sparkle(ctx, x, y, r, color, alpha, rot) {
    if (alpha <= 0) return;
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot || 0);
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.shadowColor = color; ctx.shadowBlur = r * 1.6;
    ctx.fillStyle = mix(color, "#ffffff", 0.35);
    ctx.beginPath();
    ctx.moveTo(0, -r); ctx.quadraticCurveTo(r * 0.16, -r * 0.16, r, 0);
    ctx.quadraticCurveTo(r * 0.16, r * 0.16, 0, r);
    ctx.quadraticCurveTo(-r * 0.16, r * 0.16, -r, 0);
    ctx.quadraticCurveTo(-r * 0.16, -r * 0.16, 0, -r);
    ctx.fill();
    ctx.restore(); ctx.globalAlpha = 1;
  }
  // Personaje de frente con recortes reales 64×64 + capas overlay.
  // u = px de pantalla por píxel de skin; (cx, top) = centro arriba.
  function drawFront(ctx, cx, top, u) {
    if (!ready) { ensure(); return false; }
    ctx.imageSmoothingEnabled = false;
    function blit(sx, sy, w, h, dx, dy, inflate) {
      var inf = (inflate || 0) * u;
      ctx.drawImage(img, sx, sy, w, h, dx - inf, dy - inf, w * u + inf * 2, h * u + inf * 2);
    }
    blit(4, 20, 4, 12, cx - 4 * u, top + 20 * u); blit(4, 36, 4, 12, cx - 4 * u, top + 20 * u, 0.25);
    blit(20, 52, 4, 12, cx, top + 20 * u);        blit(4, 52, 4, 12, cx, top + 20 * u, 0.25);
    blit(20, 20, 8, 12, cx - 4 * u, top + 8 * u); blit(20, 36, 8, 12, cx - 4 * u, top + 8 * u, 0.25);
    blit(44, 20, 4, 12, cx - 8 * u, top + 8 * u); blit(44, 36, 4, 12, cx - 8 * u, top + 8 * u, 0.25);
    blit(36, 52, 4, 12, cx + 4 * u, top + 8 * u); blit(52, 52, 4, 12, cx + 4 * u, top + 8 * u, 0.25);
    blit(8, 8, 8, 8, cx - 4 * u, top);            blit(40, 8, 8, 8, cx - 4 * u, top, 0.5);
    return true;
  }
  function shield(ctx, x, y, s, color, t) {
    ctx.save();
    ctx.translate(x, y);
    ctx.shadowColor = color; ctx.shadowBlur = 18;
    var g = ctx.createLinearGradient(0, -s, 0, s);
    g.addColorStop(0, mix(color, "#ffffff", 0.5));
    g.addColorStop(0.5, color);
    g.addColorStop(1, mix(color, "#000000", 0.35));
    ctx.fillStyle = g;
    ctx.strokeStyle = "#ffe45e"; ctx.lineWidth = Math.max(1.6, s * 0.09);
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.quadraticCurveTo(s * 0.85, -s * 0.82, s * 0.8, -s * 0.1);
    ctx.quadraticCurveTo(s * 0.75, s * 0.55, 0, s);
    ctx.quadraticCurveTo(-s * 0.75, s * 0.55, -s * 0.8, -s * 0.1);
    ctx.quadraticCurveTo(-s * 0.85, -s * 0.82, 0, -s);
    ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#fff3c4";
    ctx.font = "700 " + (s * 0.95) + "px system-ui, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("★", 0, -s * 0.08);
    var sweep = ((t * 0.00045) % 1.6) - 0.3;
    if (sweep > 0 && sweep < 1) {
      ctx.save(); ctx.clip();
      ctx.globalAlpha = 0.35 * Math.sin(sweep * Math.PI);
      ctx.fillStyle = "#ffffff";
      ctx.translate(-s + sweep * 2 * s, 0); ctx.rotate(0.5);
      ctx.fillRect(-s * 0.16, -s * 1.4, s * 0.32, s * 2.8);
      ctx.restore();
    }
    ctx.restore(); ctx.globalAlpha = 1;
    sparkle(ctx, x + s * 0.75, y - s * 0.8, s * 0.34, "#ffe45e", 0.55 + 0.45 * Math.sin(t / 200), t / 1000);
  }
  function ghost(ctx, x, y, s, color, alpha, t) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.shadowColor = color; ctx.shadowBlur = 22;
    var g = ctx.createLinearGradient(0, y - s, 0, y + s);
    g.addColorStop(0, "rgba(248,251,255,.96)");
    g.addColorStop(1, rgba(color, 0.55));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y - s * 0.25, s * 0.72, Math.PI, 0);
    ctx.lineTo(x + s * 0.72, y + s * 0.75);
    for (var i = 0; i < 4; i++) {
      var x0 = x + s * 0.72 - i * s * 0.36;
      ctx.quadraticCurveTo(x0 - s * 0.18, y + s * (0.45 + 0.22 * Math.sin(t / 160 + i * 1.6)), x0 - s * 0.36, y + s * 0.75);
    }
    ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#141a2e";
    ctx.beginPath(); ctx.ellipse(x - s * 0.27, y - s * 0.32, s * 0.11, s * 0.17, 0, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + s * 0.27, y - s * 0.32, s * 0.11, s * 0.17, 0, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x, y + s * 0.08, s * 0.13, s * 0.17, 0, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = rgba(color, 0.9); ctx.lineWidth = Math.max(1.6, s * 0.07);
    ctx.beginPath(); ctx.ellipse(x, y - s * 1.08, s * 0.42, s * 0.13, -0.12, 0, 6.2832); ctx.stroke();
    ctx.restore(); ctx.globalAlpha = 1;
  }
  function lightning(ctx, x, yTop, yBot, color, t) {
    var seed = Math.floor(t / 110), pts = [], segs = 7, i, f;
    function hash(n) { var v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); }
    for (i = 0; i <= segs; i++) {
      f = i / segs;
      pts.push([x + (i === 0 || i === segs ? 0 : (hash(seed * 13 + i * 7) - 0.5) * 30 * (1 - f * 0.4)), yTop + (yBot - yTop) * f]);
    }
    ctx.save();
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    function stroke(width, style, blur) {
      ctx.strokeStyle = style; ctx.lineWidth = width;
      ctx.shadowColor = color; ctx.shadowBlur = blur;
      ctx.beginPath();
      pts.forEach(function (p, j) { j ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); });
      ctx.stroke();
    }
    stroke(7, rgba(color, 0.35), 22);
    stroke(3.4, color, 16);
    stroke(1.6, "#ffffff", 8);
    ctx.strokeStyle = rgba(color, 0.8); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(pts[3][0], pts[3][1]);
    ctx.lineTo(pts[3][0] + 20, pts[3][1] + 24); ctx.lineTo(pts[3][0] + 12, pts[3][1] + 44); ctx.stroke();
    ctx.restore();
  }
  function banner(ctx, w, text, color) {
    ctx.save();
    ctx.font = "800 15px system-ui, sans-serif";
    var tw = Math.min(w - 24, ctx.measureText(text).width + 36);
    var x = w / 2 - tw / 2;
    ctx.shadowColor = color; ctx.shadowBlur = 14;
    ctx.fillStyle = "rgba(5,7,16,.85)";
    ctx.strokeStyle = color; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.roundRect(x, 12, tw, 34, 17); ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#eef4ff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(text, w / 2, 30, tw - 20);
    ctx.restore();
  }
  return { ensure: ensure, drawFront: drawFront, glowDot: glowDot, sparkle: sparkle,
    shield: shield, ghost: ghost, lightning: lightning, banner: banner, rgba: rgba, mix: mix };
})();

// Demo interactiva de la app en la web (prueba, no instala nada)
(function () {
  "use strict";
  var modules = [
    ["Coordenadas", "Tu posición dentro del juego", true],
    ["Velocidad y dirección", "Bloques por segundo y rumbo", true],
    ["Reloj del mundo", "Hora y día en el HUD", true],
    ["Crosshair personalizado", "Mira integrada en la interfaz", false],
    ["Waypoints", "Puntos guardados por ti", false],
    ["Contador de muertes", "Estadísticas en pantalla", false]
  ];
  var wrap = document.getElementById("demo-modules");
  function summary() {
    var n = modules.filter(function (m) { return m[2]; }).length;
    var el = document.getElementById("demo-summary");
    if (el) el.textContent = n + " módulos activos listos para generar tu pack.";
    return n;
  }
  if (wrap) {
    modules.forEach(function (m, i) {
      var row = document.createElement("div"); row.className = "module-row";
      row.innerHTML = "<div><strong></strong><small></small></div>";
      row.querySelector("strong").textContent = m[0];
      row.querySelector("small").textContent = m[1];
      var sw = document.createElement("button");
      sw.type = "button"; sw.className = "switch"; sw.setAttribute("role", "switch");
      sw.setAttribute("aria-checked", m[2] ? "true" : "false");
      sw.setAttribute("aria-label", m[0]);
      sw.addEventListener("click", function () {
        modules[i][2] = !modules[i][2];
        sw.setAttribute("aria-checked", modules[i][2] ? "true" : "false");
        summary();
      });
      row.appendChild(sw); wrap.appendChild(row);
    });
    summary();
  }
  document.querySelectorAll(".app-nav [data-tab]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      document.querySelectorAll(".app-nav [data-tab]").forEach(function (b) { b.classList.toggle("active", b === btn); });
      document.querySelectorAll(".app-page").forEach(function (p) { p.classList.toggle("active", p.dataset.page === btn.dataset.tab); });
    });
  });
  var gen = document.getElementById("demo-generate");
  if (gen) gen.addEventListener("click", function () {
    var st = document.getElementById("demo-gen-status");
    var n = summary();
    gen.disabled = true; gen.textContent = "Generando pack…";
    setTimeout(function () {
      gen.disabled = false; gen.textContent = "Generar pack de prueba";
      st.textContent = "Pack de prueba listo con " + n + " módulos. En la app real se genera el .mcaddon y se importa a tu Minecraft oficial.";
    }, 900);
  });
  var play = document.getElementById("demo-play");
  if (play) play.addEventListener("click", function () {
    var st = document.getElementById("demo-mc-status");
    st.textContent = "Esto es la demo web. En tu Android, este botón abre tu Minecraft Bedrock oficial instalado desde Google Play.";
  });
  var cos = [["Aura Lunar", "2.500 auras", "#f5c451"], ["Muerte Meme", "2.500 muertes", "#b7a6ff"], ["Kill Explosiva", "2.500 kills", "#8fc1ff"], ["Badge Founder", "2.500 badges", "#ff8fb3"]];
  var grid = document.getElementById("demo-cosmetics");
  if (grid) cos.forEach(function (c) {
    var d = document.createElement("div"); d.className = "cos-item";
    d.innerHTML = "<strong></strong><small></small>";
    d.querySelector("strong").textContent = c[0];
    var s = d.querySelector("small"); s.textContent = c[1] + " · Gratis"; s.style.color = c[2];
    grid.appendChild(d);
  });
  var skin = document.getElementById("demo-skin");
  function drawSkin() {
    if (!skin) return;
    var ctx = skin.getContext("2d");
    var bg = ctx.createLinearGradient(0, 0, 0, 128);
    bg.addColorStop(0, "#080d20"); bg.addColorStop(1, "#05030f");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 128, 128);
    var halo = ctx.createRadialGradient(64, 60, 6, 64, 60, 66);
    halo.addColorStop(0, "rgba(157,123,255,.30)");
    halo.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = halo; ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = "rgba(0,0,0,.5)";
    ctx.beginPath(); ctx.ellipse(64, 119, 34, 6, 0, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = "rgba(157,123,255,.75)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(64, 119, 46, 9, 0, 0, 6.2832); ctx.stroke();
    // Skin real de SoyHckrcitoo de frente, grande y con píxel duro
    if (!window.MoonSkin.drawFront(ctx, 64, 8, 3.4)) {
      window.MoonSkin.ensure(drawSkin);
    }
    window.MoonSkin.sparkle(ctx, 24, 26, 6, "#9d7bff", 0.85, 0.4);
    window.MoonSkin.sparkle(ctx, 106, 44, 5, "#ffffff", 0.8, -0.3);
  }
  drawSkin();
  var skinBtn = document.getElementById("demo-skin-btn");
  if (skinBtn) skinBtn.addEventListener("click", function () {
    drawSkin();
    var q = document.getElementById("demo-skin-q");
    var st = document.getElementById("demo-skin-status");
    if (st) st.textContent = q && q.value ? "Demo: en la app real buscaría «" + q.value + "» en NameMC y podrías ponértela directo." : "Escribe un usuario y en la app real se busca en NameMC al momento.";
  });
})();

// Preview animado de cosméticos en la demo: skin real de SoyHckrcitoo
// con aura/muerte/kill/badge premium (glow, partículas, anillos).
(function () {
  "use strict";
  var canvas = document.getElementById("demo-cos-preview");
  if (!canvas) return;
  var MS = window.MoonSkin;
  var ctx = canvas.getContext("2d");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var current = { name: "Aura Lunar", color: "#f5c451", kind: "aura" };
  var kinds = { "Aura Lunar": ["aura", "#f5c451"], "Muerte Meme": ["muerte", "#b7a6ff"],
    "Kill Explosiva": ["kill", "#8fc1ff"], "Badge Founder": ["badge", "#ff8fb3"] };
  document.querySelectorAll("#demo-cosmetics .cos-item").forEach(function (el) {
    el.style.cursor = "pointer";
    el.addEventListener("click", function () {
      var name = el.querySelector("strong").textContent;
      var k = kinds[name] || ["aura", "#8fc1ff"];
      current = { name: name, kind: k[0], color: k[1] };
      document.getElementById("demo-cos-name").textContent = "Preview: " + name;
      if (reduce) frame(1400);
    });
  });
  function hash(n) { var v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }
  function groundRing(cx, y, r, color, width, alpha, t) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round";
    ctx.shadowColor = color; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.ellipse(cx, y, r, r * 0.24, 0, 0, 6.2832); ctx.stroke();
    ctx.shadowBlur = 0;
    for (var i = 0; i < 10; i++) {
      var a = t / 900 + i / 10 * 6.2832;
      MS.glowDot(ctx, cx + Math.cos(a) * r, y + Math.sin(a) * r * 0.24, 1.9, color, 0.5 + 0.5 * Math.abs(Math.sin(t / 300 + i)));
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  function burst(bx, by, cycle, color, t, spread) {
    for (var i = 0; i < 40; i++) {
      var a = i * 2.399 + hash(i * 3) * 0.6;
      var r = cycle * (0.3 + hash(i * 3 + 1) * 0.85) * spread;
      var x = bx + Math.cos(a) * r;
      var y = by + Math.sin(a) * r * 0.72 - cycle * (10 + hash(i * 3 + 2) * 34);
      if (i % 6 === 0) MS.sparkle(ctx, x, y, 7 * (1 - cycle * 0.5), color, (1 - cycle) * 0.95, t / 500 + i);
      else MS.glowDot(ctx, x, y, 3 * (1 - cycle * 0.55), i % 2 ? color : "#ffffff", (1 - cycle) * 0.95);
    }
  }
  function frame(t) {
    var W = canvas.width, H = canvas.height;
    var cx = W / 2, ground = H - 18;
    var bob = reduce ? 0 : Math.sin(t / 420) * 3.4;
    var sway = reduce ? 0 : Math.sin(t / 900) * 5;
    var color = current.color;
    // Fondo oscuro premium con halo del cosmético
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#080d20"); bg.addColorStop(1, "#05030f");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    var halo = ctx.createRadialGradient(cx, H * 0.48, 8, cx, H * 0.48, W * 0.55);
    halo.addColorStop(0, MS.rgba(color, 0.24));
    halo.addColorStop(0.6, MS.rgba(color, 0.07));
    halo.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H);
    for (var i = 0; i < 34; i++) {
      ctx.globalAlpha = 0.2 + 0.55 * Math.abs(Math.sin(t / 800 + i * 1.7));
      ctx.fillStyle = i % 7 === 0 ? color : "#dbe7ff";
      ctx.beginPath(); ctx.arc(hash(i * 3 + 1) * W, hash(i * 3 + 2) * H * 0.72, 1.1, 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Plataforma + sombra
    var disc = ctx.createRadialGradient(cx, ground + 4, 4, cx, ground + 4, 104);
    disc.addColorStop(0, MS.rgba(color, 0.18));
    disc.addColorStop(0.7, "rgba(20,28,54,.5)");
    disc.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = disc;
    ctx.beginPath(); ctx.ellipse(cx, ground + 4, 104, 25, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,.52)";
    ctx.beginPath(); ctx.ellipse(cx + sway * 0.4, ground + 3, 42 - bob * 1.4, 8, 0, 0, 6.2832); ctx.fill();
    groundRing(cx, ground + 4, 92, color, 2.2, 0.75, t);
    groundRing(cx, ground + 4, 70, MS.mix(color, "#ffffff", 0.35), 1.3, 0.45, -t);

    var u = 3.9, top = ground - 32 * u + bob;
    if (current.kind === "aura") {
      groundRing(cx, ground + 4, 80 + Math.sin(t / 380) * 5, color, 3, 0.95, t * 1.4);
      for (var j = 0; j < 34; j++) {
        var a = t / 620 + j / 34 * 6.2832;
        var r = 66 + Math.sin(t / 300 + j * 1.3) * 9;
        var rise = (hash(j * 5 + 1) + (reduce ? 0.3 : t / 5200)) % 1;
        var x = cx + Math.cos(a) * r, y = ground - rise * 138;
        if (j % 6 === 0) MS.sparkle(ctx, x, y, 6.5, color, 0.85 * (1 - rise * 0.3), t / 600 + j);
        else MS.glowDot(ctx, x, y, 2.4, j % 2 ? color : "#ffffff", (0.35 + 0.6 * Math.abs(Math.sin(t / 420 + j))) * (1 - rise * 0.3));
      }
    }
    if (current.kind === "muerte") burst(cx, H * 0.55, reduce ? 0.45 : (t % 2800) / 2800, color, t, 92);
    if (current.kind === "kill") burst(cx + 86, ground - 26, reduce ? 0.45 : (t % 2300) / 2300, color, t, 58);

    // Personaje con la skin real (frente con balanceo suave)
    MS.drawFront(ctx, cx + sway, top, u);

    if (current.kind === "aura") {
      MS.sparkle(ctx, cx - 62, 42, 7, color, 0.6 + 0.4 * Math.sin(t / 260), t / 700);
      MS.sparkle(ctx, cx + 66, 64, 6, "#ffffff", 0.6 + 0.4 * Math.sin(t / 260 + 2), -t / 700);
    } else if (current.kind === "muerte") {
      var cycle = reduce ? 0.45 : (t % 2800) / 2800;
      MS.ghost(ctx, cx + 64, 96 - cycle * 52, 24, color,
        cycle < 0.12 ? cycle / 0.12 : 1 - Math.max(0, cycle - 0.75) * 3.2, t);
      groundRing(cx, ground + 4, 34 + cycle * 58, color, 2.6, (1 - cycle) * 0.9, t);
      MS.banner(ctx, W, "☠ F en el chat", color);
    } else if (current.kind === "kill") {
      var kc = reduce ? 0.2 : (t % 2300) / 2300;
      if (kc < 0.4) MS.lightning(ctx, cx + 86, 6, ground - 4, color, t);
      groundRing(cx + 86, ground + 2, 20 + kc * 38, color, 2.6, (1 - kc) * 0.95, t * 1.6);
      var mx = cx + 86, my = 84 + bob, mr = 19 * (1 + Math.sin(t / 160) * 0.07);
      ctx.save();
      ctx.strokeStyle = color; ctx.lineWidth = 2.6; ctx.lineCap = "round";
      ctx.shadowColor = color; ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.arc(mx, my, mr, t / 420, t / 420 + Math.PI * 1.45); ctx.stroke();
      ctx.beginPath(); ctx.arc(mx, my, mr, t / 420 + Math.PI, t / 420 + Math.PI * 2.45); ctx.stroke();
      [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(function (d) {
        ctx.beginPath();
        ctx.moveTo(mx + d[0] * mr * 0.55, my + d[1] * mr * 0.55);
        ctx.lineTo(mx + d[0] * mr * 1.3, my + d[1] * mr * 1.3);
        ctx.stroke();
      });
      ctx.restore();
      MS.sparkle(ctx, mx, my, 7, color, 0.7 + 0.3 * Math.sin(t / 130), t / 500);
      MS.banner(ctx, W, "⚔ ¡KILL!", color);
    } else if (current.kind === "badge") {
      var bx = cx + 78, by = 58 + bob;
      MS.glowDot(ctx, bx, by, 13, "#ffe45e", 0.55);
      MS.shield(ctx, bx, by, 25, color, t);
      for (var k = 0; k < 10; k++) {
        var aa = t / 700 + k / 10 * 6.2832;
        MS.glowDot(ctx, bx + Math.cos(aa) * 40, by + Math.sin(aa) * 34, 2.1, k % 2 ? "#ffe45e" : color,
          0.45 + 0.5 * Math.abs(Math.sin(t / 340 + k)));
      }
      MS.banner(ctx, W, "★ Badge Founder", "#ffe45e");
    }
  }
  MS.ensure(function () { if (reduce) frame(1400); });
  if (reduce) frame(1400);
  else {
    var loop = function (t) {
      // Solo dibuja si el canvas está en pantalla
      var rect = canvas.getBoundingClientRect();
      if (!document.hidden && rect.bottom > 0 && rect.top < window.innerHeight) frame(t);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
})();
