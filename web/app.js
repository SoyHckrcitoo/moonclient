// MoonClient — web de descarga: detección de dispositivo, parallax y reveal.
(function () {
  "use strict";
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var RELEASE = "https://github.com/SoyHckrcitoo/moonclient/releases";
  var PLATFORMS = {
    windows: {
      name: "Windows",
      url: RELEASE + "/download/v0.1.0/MoonClient-Setup-0.1.0.exe",
      label: "Descargar para Windows",
      eyebrow: "Cliente + launcher para Minecraft Java · Windows 10/11",
      lead: "Estás en Windows: MoonClient es tu cliente y launcher premium de Minecraft Java, con módulos HUD y PvP, Moon Library con Modrinth y CurseForge, perfiles aislados y cosméticos gratis.",
      note: "Descarga directa del instalador NSIS desde la release oficial de GitHub. Aún no está firmado con certificado de pago, así que SmartScreen puede avisar la primera vez: «Más información» → «Ejecutar de todas formas».",
      note2: "Instalador sin firmar por ahora: SmartScreen puede avisar. Tus ajustes y perfiles se conservan al actualizar."
    },
    android: {
      name: "Android",
      url: RELEASE + "/download/v0.1.0/MoonClient-Bedrock-0.4.0.apk",
      label: "Descargar APK para Android",
      eyebrow: "MoonClient Bedrock · Android · Requiere Minecraft de Google Play",
      lead: "Estás en Android: MoonClient Bedrock es la versión pequeña para tu teléfono, con módulos integrados dentro del juego mediante packs oficiales, HUD en pantalla, 35.000 cosméticos y buscador de skins NameMC. Exige Minecraft Bedrock oficial instalado desde Google Play y mejorará poco a poco.",
      note: "Descarga directa del APK (367 KB) desde la release oficial de GitHub. Android te pedirá permitir instalar desde tu navegador. MoonClient no incluye Minecraft: si no lo tienes, la app te manda a su ficha oficial de Google Play.",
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
    var ctx = skin.getContext("2d"), palettes = [["#1b2340", "#8fc1ff", "#0a0e1a"], ["#241b3d", "#b7a6ff", "#0d0a1a"], ["#10262b", "#6fe3c1", "#071417"]];
    var p = palettes[Math.floor(Math.random() * palettes.length)];
    ctx.fillStyle = p[2]; ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = p[0]; ctx.fillRect(40, 14, 48, 48); ctx.fillRect(34, 66, 60, 46);
    ctx.fillStyle = p[1]; ctx.fillRect(50, 36, 10, 8); ctx.fillRect(70, 36, 10, 8); ctx.fillRect(58, 78, 14, 22);
    ctx.fillStyle = "#f2c9a4"; ctx.fillRect(46, 30, 36, 26);
    ctx.fillStyle = "#14100e"; ctx.fillRect(40, 14, 48, 18);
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

// Preview animado de cosméticos en la demo
(function () {
  "use strict";
  var canvas = document.getElementById("demo-cos-preview");
  if (!canvas) return;
  var ctx = canvas.getContext("2d");
  var current = { name: "Aura Lunar", color: "#f5c451", kind: "aura" };
  var kinds = { "Aura Lunar": "aura", "Muerte Meme": "muerte", "Kill Explosiva": "kill", "Badge Founder": "badge" };
  document.querySelectorAll("#demo-cosmetics .cos-item").forEach(function (el) {
    el.style.cursor = "pointer";
    el.addEventListener("click", function () {
      var name = el.querySelector("strong").textContent;
      var color = el.querySelector("small").style.color || "#8fc1ff";
      current = { name: name, color: color, kind: kinds[name] || "aura" };
      document.getElementById("demo-cos-name").textContent = "Preview: " + name;
    });
  });
  function frame(t) {
    ctx.clearRect(0, 0, 300, 190);
    var cx = 150, cy = 96, bob = Math.sin(t / 420) * 4;
    // personaje voxel simple
    ctx.fillStyle = "#f2c9a4"; ctx.fillRect(cx - 17, cy - 58 + bob, 34, 34);
    ctx.fillStyle = "#14100e"; ctx.fillRect(cx - 17, cy - 58 + bob, 34, 12);
    ctx.fillStyle = "#1b2340"; ctx.fillRect(cx - 21, cy - 22 + bob, 42, 52);
    ctx.fillStyle = "#8fc1ff"; ctx.fillRect(cx - 10, cy - 38 + bob, 6, 6); ctx.fillRect(cx + 5, cy - 38 + bob, 6, 6);
    ctx.fillStyle = current.color;
    if (current.kind === "aura" || current.kind === "kill") {
      for (var i = 0; i < 26; i++) {
        var a = t / 700 + i * 2.4, r = 52 + Math.sin(t / 300 + i) * 10;
        ctx.globalAlpha = 0.35 + 0.6 * Math.abs(Math.sin(t / 500 + i));
        ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.55, 3, 0, 6.2832); ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (current.kind === "kill") { ctx.font = "bold 15px system-ui"; ctx.textAlign = "center"; ctx.fillText("¡KILL!", cx, 28); }
    } else if (current.kind === "muerte") {
      for (var j = 0; j < 34; j++) {
        var p = ((t / 900) + j / 34) % 1, ang = j * 2.399;
        ctx.globalAlpha = 1 - p;
        ctx.beginPath(); ctx.arc(cx + Math.cos(ang) * p * 95, cy + Math.sin(ang) * p * 70 - p * 26, 4 * (1 - p) + 1, 0, 6.2832); ctx.fill();
      }
      ctx.globalAlpha = 1; ctx.font = "bold 15px system-ui"; ctx.textAlign = "center"; ctx.fillText("F en el chat", cx, 28);
    } else {
      ctx.beginPath(); ctx.arc(cx + 44, cy - 52 + bob, 17, 0, 6.2832); ctx.fill();
      ctx.fillStyle = "#0a0f1c"; ctx.font = "bold 16px system-ui"; ctx.textAlign = "center";
      ctx.fillText("★", cx + 44, cy - 46 + bob);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
