'use strict';
/* MoonClient renderer — JS vanilla, sin frameworks ni CDN.
   Solo habla con el proceso principal vía window.moon (ver docs/IPC-CONTRACT.md).
   Ningún dato inventado: sin sesión se dice "Sin sesión", sin noticias, estado vacío. */

const $ = (sel, root) => (root || document).querySelector(sel);
const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = (name, cls) => `<svg class="ic ${cls || ''}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const fmtNum = (n) => {
  n = Number(n) || 0;
  if (n >= 1e6) return (n / 1e6).toFixed(1).replace('.0', '') + ' M';
  if (n >= 1e3) return (n / 1e3).toFixed(1).replace('.0', '') + ' mil';
  return String(n);
};
const fmtBytes = (n) => {
  n = Number(n) || 0;
  if (n >= 1073741824) return (n / 1073741824).toFixed(2) + ' GB';
  if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB';
  if (n >= 1024) return (n / 1024).toFixed(0) + ' KB';
  return n + ' B';
};
const fmtDate = (d) => {
  if (!d) return '';
  const t = new Date(d);
  return isNaN(t) ? String(d) : t.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
};

const KINDS = ['Vanilla', 'PvP', 'Survival', 'Hypixel', 'SkyBlock', 'Modded', 'Performance', 'Personalizado'];
const LOADERS = [
  { id: 'vanilla', label: 'Vanilla' }, { id: 'fabric', label: 'Fabric' },
  { id: 'quilt', label: 'Quilt' }, { id: 'forge', label: 'Forge' }, { id: 'neoforge', label: 'NeoForge' },
];
const loaderLabel = (id) => (LOADERS.find((l) => l.id === String(id || 'vanilla').toLowerCase()) || {}).label || id || 'Vanilla';

/* Catálogo de módulos MoonClient. El estado real lo confirma el mod en juego:
   si la config trae `_supported`, se muestra Implementado/Pendiente; si no, "Sin verificar".
   Los toggles siempre editan la config real de la instancia (modules:get/set). */
const MODULE_CATALOG = [
  { cat: 'Interfaz', items: [
    ['fps', 'FPS', 'Contador de fotogramas por segundo.', 1, ['scale', 'color']],
    ['cps', 'CPS', 'Clics por segundo (izquierdo y derecho).', 0, ['scale', 'color']],
    ['ping', 'Ping', 'Latencia con el servidor.', 0, ['scale', 'color']],
    ['coords', 'Coordenadas', 'Posición X/Y/Z y bioma.', 1, ['scale', 'color']],
    ['direction', 'Dirección', 'Brújula con el rumbo que miras.', 0, ['scale', 'color']],
    ['armor', 'Armadura', 'Piezas equipadas y su durabilidad.', 1, ['scale', 'opacity']],
    ['potions', 'Efectos de poción', 'Efectos activos y tiempo restante.', 1, ['scale', 'opacity']],
    ['keystrokes', 'Keystrokes', 'Teclas WASD, salto y clics en pantalla.', 1, ['scale', 'color', 'opacity']],
    ['crosshair', 'Crosshair', 'Mira personalizada.', 0, ['scale', 'color', 'opacity']],
    ['scoreboard', 'Scoreboard', 'Tabla lateral con fondo y escala propios.', 0, ['scale', 'opacity']],
    ['bossbar', 'Boss Bar', 'Barra de jefe recolocable y escalable.', 0, ['scale', 'opacity']],
    ['memory', 'Memoria', 'RAM usada por el juego.', 0, ['scale', 'color']],
    ['clock', 'Reloj', 'Hora real en pantalla.', 0, ['scale', 'color']],
    ['stopwatch', 'Cronómetro', 'Temporizador con tecla de inicio/pausa.', 0, ['scale', 'color']],
    ['texthud', 'Texto HUD', 'Texto libre fijo en pantalla.', 0, ['scale', 'color', 'text']],
    ['combo', 'Combo', 'Golpes seguidos sin recibir daño.', 0, ['scale', 'color']],
    ['reach', 'Alcance', 'Distancia del último golpe.', 0, ['scale', 'color']],
    ['speed', 'Velocidad', 'Bloques por segundo a los que te mueves.', 0, ['scale', 'color']],
  ] },
  { cat: 'Jugabilidad', items: [
    ['togglesprint', 'Toggle Sprint', 'Correr sin mantener la tecla.', 1, []],
    ['togglesneak', 'Toggle Sneak', 'Agacharse con un toque. Ojo: algunos servidores lo prohíben.', 0, []],
    ['freelook', 'Freelook', 'Mirar alrededor en tercera persona sin girar el personaje. Algunos servidores lo prohíben.', 0, []],
    ['zoom', 'Zoom', 'Acercar la vista con una tecla.', 1, ['value']],
    ['fullbright', 'Fullbright', 'Brillo máximo para ver en cuevas.', 0, ['value']],
    ['waypoints', 'Waypoints', 'Marcadores con nombre en el mundo.', 0, ['color']],
    ['timechanger', 'Hora del mundo', 'Hora visual fija (solo en tu pantalla).', 0, ['value']],
    ['weatherchanger', 'Clima visual', 'Quitar lluvia/nieve solo en tu pantalla.', 0, []],
    ['autogg', 'Auto GG', 'Escribe «gg» al terminar la partida.', 0, ['text']],
    ['autotext', 'Auto Text', 'Mensaje rápido con una tecla.', 0, ['text']],
    ['quickplay', 'Quick Play', 'Acceso rápido a servidores guardados.', 0, []],
    ['motionblur', 'Motion Blur', 'Desenfoque de movimiento opcional.', 0, ['value']],
    ['itemphysics', 'Física de ítems', 'Los ítems tirados se apoyan en el suelo.', 0, []],
    ['particles', 'Partículas', 'Cantidad y tipo de partículas.', 0, ['value']],
    ['hitcolor', 'Color de golpe', 'Color del destello al golpear entidades.', 0, ['color', 'opacity']],
    ['damagetint', 'Tinte de daño', 'Color de la pantalla al recibir daño.', 0, ['color', 'opacity']],
  ] },
  { cat: 'Personalización', items: [
    ['hudeditor', 'Editor HUD', 'Arrastrar elementos del HUD en juego con RShift.', 1, []],
    ['chat', 'Chat', 'Fondo, escala y animación del chat.', 0, ['scale', 'opacity']],
    ['menuBlur', 'Desenfoque de menús', 'Fondo borroso al abrir inventario/menús.', 0, ['value']],
    ['fov', 'FOV dinámico', 'Control del cambio de FOV al correr/volar.', 0, ['value']],
    ['animations17', 'Animaciones 1.7', 'Animaciones clásicas de bloqueo/golpeo.', 0, []],
    ['scrollableTooltips', 'Tooltips con scroll', 'Desplazar descripciones largas con la rueda.', 0, []],
  ] },
  { cat: 'Optimización', items: [
    ['performance', 'Modo rendimiento', 'Ajustes gráficos agresivos para PCs modestos.', 0, []],
    ['entityculling', 'Entity Culling', 'No dibujar entidades que no ves.', 0, []],
    ['particlelimit', 'Límite de partículas', 'Techo de partículas para ganar FPS.', 0, ['value']],
    ['fpsdiagnostic', 'Diagnóstico FPS', 'FPS medios/mínimos y frametime en Logs.', 0, []],
  ] },
];
const MODULE_VALUE_META = {
  zoom: ['Nivel de zoom', 2, 10, 0.5, 4], fullbright: ['Brillo', 0, 100, 5, 100],
  timechanger: ['Hora (0-24000)', 0, 24000, 500, 6000], motionblur: ['Intensidad', 0, 100, 5, 40],
  particles: ['Cantidad %', 0, 200, 10, 100], menuBlur: ['Desenfoque', 0, 20, 1, 6],
  fov: ['FOV', 60, 110, 1, 80], particlelimit: ['Máx. partículas', 0, 5000, 100, 1500],
};

const state = {
  section: 'home', info: null, settings: {}, accounts: [], instances: [],
  selectedId: localStorage.getItem('moonclient.selectedInstance') || null,
  versions: null, news: null, newsError: null,
  playing: false, busy: false, progress: null, logs: [],
  lib: { hits: [], total: 0, offset: 0, searched: false, loading: false },
  mods: [], modUpdates: {}, modulesCfg: null, modulesInstanceId: null,
  javaList: null, login: null, loginError: null,
};
const selectedInstance = () => state.instances.find((i) => i.id === state.selectedId) || state.instances[0] || null;
const activeAccount = () => state.accounts.find((a) => a.active) || null;

/* ---------- IPC ---------- */
async function invoke(channel, payload) {
  if (!window.moon || typeof window.moon.invoke !== 'function') {
    throw new Error('La interfaz no está conectada con MoonClient. Ábrela desde la aplicación de escritorio, no desde un navegador.');
  }
  const res = await window.moon.invoke(channel, payload || {});
  if (res && typeof res === 'object' && 'ok' in res) {
    if (!res.ok) throw new Error(res.error || 'Error desconocido');
    return res.data;
  }
  return res;
}
function toast(msg, kind) {
  const el = document.createElement('div');
  el.className = 'toast ' + (kind || 'info');
  el.innerHTML = icon(kind === 'err' ? 'alert' : kind === 'ok' ? 'check' : 'eye') + `<div>${esc(msg)}</div>`;
  $('#toasts').appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 380); }, kind === 'err' ? 7000 : 4200);
}
const fail = (e) => toast(e && e.message ? e.message : String(e), 'err');
async function act(fn, okMsg) {
  try { const r = await fn(); if (okMsg) toast(okMsg, 'ok'); return r; }
  catch (e) { fail(e); return undefined; }
}
function openExternal(url) { act(() => invoke('shell:openExternal', { url })); }

/* ---------- Modal ---------- */
function openModal(html, wide) {
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-backdrop"><div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div></div>`;
  const backdrop = $('.modal-backdrop', root);
  backdrop.addEventListener('mousedown', (e) => { if (e.target === backdrop) closeModal(); });
  const first = $('input,select,textarea,button', root);
  if (first) setTimeout(() => first.focus(), 60);
  return $('.modal', root);
}
function closeModal() { $('#modal-root').innerHTML = ''; }
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
function confirmModal(title, body, confirmLabel) {
  return new Promise((resolve) => {
    const m = openModal(`<h2>${esc(title)}</h2><p class="modal-sub">${esc(body)}</p>
      <div class="modal-actions"><button class="btn btn-ghost" data-x="no">Cancelar</button>
      <button class="btn btn-danger" data-x="yes">${esc(confirmLabel || 'Confirmar')}</button></div>`);
    m.addEventListener('click', (e) => {
      const b = e.target.closest('[data-x]'); if (!b) return;
      closeModal(); resolve(b.dataset.x === 'yes');
    });
  });
}

/* ---------- Ajustes visuales ---------- */
function applyVisualSettings() {
  const s = state.settings || {};
  document.body.dataset.theme = s.theme === 'oled' ? 'oled' : 'dark';
  document.body.dataset.accent = s.accent || 'blue';
  document.body.classList.toggle('low-end', !!s.lowEnd || s.perfMode === 'low');
  document.body.classList.toggle('no-anim', s.animations === false);
}
let saveTimer = null;
function saveSettings(patch, immediate) {
  Object.assign(state.settings, patch);
  applyVisualSettings();
  const send = () => act(async () => {
    const full = await invoke('settings:set', { patch });
    if (full && typeof full === 'object') state.settings = Object.assign({}, state.settings, full);
  });
  if (immediate) { clearTimeout(saveTimer); send(); }
  else { clearTimeout(saveTimer); saveTimer = setTimeout(send, 450); }
}

/* ---------- Navegación ---------- */
function goto(section) {
  if (section !== 'cosmetics' && window.__moonViewerStop) window.__moonViewerStop();
  state.section = section;
  $$('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.section === section));
  $$('.section').forEach((s) => s.classList.toggle('active', s.id === 'section-' + section));
  $('#content').scrollTop = 0;
  renderSection(section);
}
function renderSection(section) {
  ({ home: renderHome, instances: renderInstances, library: renderLibrary,
     modules: renderModules, cosmetics: renderCosmetics, profile: renderProfile, settings: renderSettings, logs: renderLogs,
  }[section] || renderHome)();
}
function refreshChrome() {
  const acc = activeAccount();
  $('#account-chip-name').textContent = acc ? acc.name : 'Sin sesión';
  $('#account-dot').classList.toggle('on', !!acc);
  const inst = selectedInstance();
  $('#playbar-instance-name').textContent = inst ? inst.name : 'Sin instancia';
  $('#playbar-instance-meta').textContent = inst
    ? `${inst.kind || 'Personalizado'} · Minecraft ${inst.mcVersion} · ${loaderLabel(inst.loader)}${inst.loaderVersion ? ' ' + inst.loaderVersion : ''} · ${Math.round((inst.ramMb || state.settings.ramMb || 4096) / 1024 * 10) / 10} GB RAM`
    : 'Crea una instancia para jugar';
  const btn = $('#play-btn'), txt = $('#play-btn-text');
  $('#stop-btn').classList.toggle('hidden', !state.playing);
  if (state.playing) { txt.textContent = 'JUGANDO'; btn.disabled = true; }
  else if (state.busy) { txt.textContent = 'PREPARANDO…'; btn.disabled = true; }
  else if (!inst) { txt.textContent = 'CREAR INSTANCIA'; btn.disabled = false; }
  else if (!acc) { txt.textContent = 'INICIAR SESIÓN'; btn.disabled = false; }
  else { txt.textContent = 'JUGAR'; btn.disabled = false; }
}
function setProgress(p) {
  state.progress = p;
  const wrap = $('#playbar-progress-wrap');
  if (!p) { wrap.classList.add('hidden'); return; }
  wrap.classList.remove('hidden');
  const pct = p.percent != null ? p.percent : (p.total ? Math.round(p.done / p.total * 100) : 0);
  $('#playbar-progress').style.width = Math.min(100, Math.max(0, pct)) + '%';
  $('#playbar-progress-label').textContent =
    `${p.label || p.phase || 'Preparando'}${p.total ? ` · ${fmtNum(p.done)}/${fmtNum(p.total)}` : ''} · ${pct}%`;
}
function addLog(line, cls) {
  state.logs.push({ line: String(line), cls: cls || '' });
  if (state.logs.length > 600) state.logs.splice(0, state.logs.length - 600);
  if (state.section === 'logs') renderLogBox();
}

/* ---------- Actualizaciones automáticas (estilo Discord/Lunar) ---------- */
function updateStatusText(u) {
  if (!u) return 'Sin comprobar';
  if (typeof u === 'string') return u;
  if (u.state === 'comprobando') return 'Buscando actualizaciones…';
  if (u.state === 'actualizacion-disponible') return `Nueva versión ${u.latestVersion} disponible (tienes ${u.currentVersion})`;
  if (u.state === 'descargando') return `Descargando actualización ${u.latestVersion || ''} en segundo plano… ${u.progress || 0}%`;
  if (u.state === 'lista') return `Actualización ${u.downloadedVersion || u.latestVersion} lista: reinicia MoonClient para aplicarla`;
  if (u.state === 'actualizado') return `Estás en la última versión (${u.currentVersion})`;
  if (u.state === 'instalando') return 'Instalando actualización… MoonClient se reiniciará solo';
  if (u.state === 'error-instalacion') return u.detail || 'No se pudo iniciar el instalador de la actualización';
  if (u.state === 'error' || u.state === 'sin-releases') return u.detail || 'No se pudo comprobar';
  return u.message || u.state || 'Sin comprobar';
}
function updateLastCheckText(u) {
  if (!u || !u.lastCheckAt) return 'Última comprobación: aún no se ha comprobado';
  const d = new Date(u.lastCheckAt);
  return 'Última comprobación: ' + (isNaN(d) ? u.lastCheckAt : d.toLocaleString('es-ES'));
}
/* Indicador discreto en cabecera, como Discord: progreso o «lista». */
function renderUpdateBadge(u) {
  const badge = $('#update-badge');
  if (!badge) return;
  if (!u || !['descargando', 'lista', 'actualizacion-disponible', 'error-instalacion'].includes(u.state)) {
    badge.classList.add('hidden');
    return;
  }
  badge.classList.remove('hidden');
  badge.classList.toggle('ready', u.state === 'lista');
  if (u.state === 'descargando') {
    badge.innerHTML = `${icon('download')}<span>Actualizando… ${u.progress || 0}%</span>`
      + `<span class="update-badge-bar"><span style="width:${u.progress || 0}%"></span></span>`;
    badge.title = `Descargando MoonClient ${u.latestVersion || ''} en segundo plano`;
  } else if (u.state === 'error-instalacion') {
    badge.innerHTML = `${icon('refresh')}<span>Error al actualizar · Reintentar</span>`;
    badge.title = u.detail || 'No se pudo iniciar el instalador. Pulsa para reintentar.';
  } else if (u.state === 'lista') {
    badge.innerHTML = `${icon('refresh')}<span>Actualización lista · Reiniciar</span>`;
    badge.title = `MoonClient ${u.downloadedVersion || u.latestVersion} descargada. Pulsa para reiniciar y actualizar.`;
  } else {
    badge.innerHTML = `${icon('download')}<span>Nueva versión ${esc(u.latestVersion)}</span>`;
    badge.title = 'Hay una versión nueva de MoonClient';
  }
}
async function openUpdateFolder(btn) {
  if (btn) btn.disabled = true;
  await act(() => invoke('update:openFolder'));
  if (btn) btn.disabled = false;
}
async function restartAndUpdate(btn) {
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>Actualizando…'; }
  const r = await act(() => invoke('update:install'),
    'Actualizando: MoonClient se cierra, se instala encima sin borrar tus datos y se vuelve a abrir solo');
  if (r === undefined && btn) { btn.disabled = false; btn.innerHTML = icon('refresh') + 'Reiniciar y actualizar'; }
}
function showUpdateBanner(u) {
  renderUpdateBadge(u);
  let banner = $('#update-banner');
  const showable = u && ['actualizacion-disponible', 'lista', 'error-instalacion'].includes(u.state);
  if (!showable || state.updateDismissed === (u.downloadedVersion || u.latestVersion)) {
    if (banner) banner.remove();
    return;
  }
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'update-banner';
    banner.className = 'update-banner';
    banner.setAttribute('role', 'status');
    document.body.appendChild(banner);
  }
  const ready = u.state === 'lista';
  const failed = u.state === 'error-instalacion';
  banner.innerHTML = `
    <div class="update-banner-text">
      <strong>${icon(failed ? 'refresh' : ready ? 'check' : 'download')} ${failed
        ? `No se pudo instalar MoonClient ${esc(u.downloadedVersion || u.latestVersion)}`
        : ready
          ? `Actualización lista: MoonClient ${esc(u.downloadedVersion || u.latestVersion)}`
          : `Nueva versión de MoonClient: ${esc(u.latestVersion)}`}</strong>
      <span>${failed
        ? esc(u.detail || 'El instalador no arrancó. MoonClient sigue abierto: reintenta o instala a mano desde la carpeta de la actualización.')
        : ready
          ? 'Ya está descargada. Reinicia y se instala sola encima, sin desinstalar y conservando tus datos. Si cierras la app, se aplica al salir.'
          : `Tienes la ${esc(u.currentVersion)}. Se descargará en segundo plano y se instalará encima, sin desinstalar y conservando tus datos.`}</span>
      ${u.notes && !failed ? `<details><summary>Notas de la versión</summary><pre>${esc(u.notes)}</pre></details>` : ''}
    </div>
    <div class="update-banner-actions">
      <button class="btn btn-primary btn-sm" id="update-now">${icon('refresh')}${failed ? 'Reintentar' : ready ? 'Reiniciar y actualizar' : 'Descargar y actualizar'}</button>
      ${failed ? `<button class="btn btn-ghost btn-sm" id="update-open-folder">${icon('download')}Abrir carpeta de la actualización</button>` : ''}
      <button class="btn btn-ghost btn-sm" id="update-later">Más tarde</button>
    </div>`;
  $('#update-later', banner).addEventListener('click', () => {
    state.updateDismissed = u.downloadedVersion || u.latestVersion;
    banner.remove();
  });
  $('#update-now', banner).addEventListener('click', (e) => restartAndUpdate(e.currentTarget));
  const openFolderBtn = $('#update-open-folder', banner);
  if (openFolderBtn) openFolderBtn.addEventListener('click', (e) => openUpdateFolder(e.currentTarget));
}
async function checkUpdatesManual(btn) {
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>Buscando…'; }
  const u = await act(() => invoke('update:check'));
  if (btn) { btn.disabled = false; btn.innerHTML = icon('refresh') + 'Buscar actualizaciones'; }
  if (u) {
    if (state.info) state.info.updateStatus = u;
    state.updateDismissed = null;
    showUpdateBanner(u);
    toast(updateStatusText(u), ['actualizacion-disponible', 'lista', 'descargando'].includes(u.state) ? 'ok' : 'info');
    if (state.section === 'settings') renderSettings();
    if (state.section === 'home') renderHome();
  }
}

/* ---------- Inicio ---------- */
function renderHome() {
  const inst = selectedInstance(), acc = activeAccount(), s = state.settings;
  const ramMb = (inst && inst.ramMb) || s.ramMb || 4096;
  const update = state.info && state.info.updateStatus;
  $('#section-home').innerHTML = `
    <div class="hero">
      <img class="hero-logo" src="assets/logo.svg" alt="">
      <div>
        <h1>${acc ? 'Hola, ' + esc(acc.name) : 'MoonClient'}</h1>
        <div class="tagline">Your Minecraft. Your Universe.</div>
        <div class="hero-badges">
          <span class="badge blue">${inst ? esc(inst.name) : 'Sin instancia seleccionada'}</span>
          <span class="badge">${acc ? 'Sesión Microsoft activa' : 'Sin sesión'}</span>
          <span class="badge purple">${esc(perfLabel(s.perfMode))}</span>
          ${state.info ? `<span class="badge">MoonClient v${esc(state.info.version || '?')}</span>` : ''}
        </div>
      </div>
    </div>
    ${!s.msClientId && !acc ? `<div class="notice">${icon('key')}
      <p><strong>Falta tu Client ID de Microsoft.</strong> El login oficial exige una app de Azure propia aprobada por Mojang; sin eso Minecraft rechaza el acceso. Es gratis y se hace una sola vez.</p>
      <button class="btn btn-ghost btn-sm" data-go="settings">Configurarlo</button></div>` : ''}
    <div class="grid grid-3">
      <div class="card stat-card"><div class="stat-label">Instancia</div>
        <div class="stat-value">${inst ? esc(inst.name) : '—'}</div>
        <div class="stat-sub">${inst ? `${esc(inst.kind || '')} · ${esc(inst.mcVersion)} · ${esc(loaderLabel(inst.loader))}` : 'Crea tu primera instancia'}</div>
        <button class="btn btn-ghost btn-sm" data-go="instances" style="margin-top:13px">${icon('layers')}Gestionar</button></div>
      <div class="card stat-card"><div class="stat-label">Memoria RAM</div>
        <div class="stat-value" id="home-ram-value">${(ramMb / 1024).toFixed(1)} GB</div>
        <input type="range" id="home-ram" min="1024" max="16384" step="512" value="${ramMb}" aria-label="RAM asignada">
        <div class="stat-sub">${inst ? 'Para la instancia seleccionada' : 'Valor por defecto'}</div></div>
      <div class="card stat-card"><div class="stat-label">Estado</div>
        <div class="stat-value" style="font-size:16.5px;padding-top:5px">${state.playing ? 'Minecraft en marcha' : state.busy ? 'Preparando el juego…' : 'Listo'}</div>
        <div class="stat-sub">${esc(updateStatusText(update))}</div>
        <button class="btn btn-ghost btn-sm" id="home-check-update" style="margin-top:13px">${icon('refresh')}Buscar actualizaciones</button></div>
    </div>
    <h2 class="section-title">Novedades de Minecraft</h2>
    <div id="home-news">${state.news === null && !state.newsError
      ? '<div class="loading-row"><span class="spinner"></span>Cargando novedades oficiales…</div>'
      : newsHtml()}</div>`;
  $$('[data-go]', $('#section-home')).forEach((b) => b.addEventListener('click', () => goto(b.dataset.go)));
  const ram = $('#home-ram');
  ram.addEventListener('input', () => { $('#home-ram-value').textContent = (ram.value / 1024).toFixed(1) + ' GB'; });
  ram.addEventListener('change', async () => {
    const v = Number(ram.value);
    if (inst) {
      const r = await act(() => invoke('instances:update', { id: inst.id, patch: { ramMb: v } }), 'RAM actualizada');
      if (r !== undefined) { inst.ramMb = v; refreshChrome(); }
    } else saveSettings({ ramMb: v }, true), toast('RAM por defecto actualizada', 'ok');
  });
  $('#home-check-update').addEventListener('click', (e) => checkUpdatesManual(e.currentTarget));
  bindNews();
  if (state.news === null && !state.newsError) loadNews();
}
function perfLabel(m) { return { low: 'Modo Low-End', balanced: 'Modo equilibrado', performance: 'Modo rendimiento' }[m] || 'Modo equilibrado'; }
function newsHtml() {
  if (state.newsError) return `<div class="empty"><strong>No se pudieron cargar las novedades</strong>${esc(state.newsError)}<br>
    <button class="btn btn-ghost btn-sm" id="news-retry" style="margin-top:13px">${icon('refresh')}Reintentar</button></div>`;
  if (!state.news || !state.news.length) return '<div class="empty"><strong>Sin novedades ahora mismo</strong>Cuando Mojang publique algo, saldrá aquí.</div>';
  return `<div class="news-grid">${state.news.slice(0, 9).map((n) => `
    <button class="card news-card" data-news-url="${esc(n.url || '')}">
      ${n.imageUrl ? `<img src="${esc(n.imageUrl)}" alt="" loading="lazy">` : ''}
      <div class="news-body"><h3>${esc(n.title || 'Novedad de Minecraft')}</h3>
      <div class="news-date">${esc(fmtDate(n.date))}</div></div>
    </button>`).join('')}</div>`;
}
function bindNews() {
  $$('[data-news-url]').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.newsUrl) openExternal(b.dataset.newsUrl);
    else toast('Esta novedad no trae enlace', 'info');
  }));
  const r = $('#news-retry');
  if (r) r.addEventListener('click', () => { state.newsError = null; state.news = null; renderHome(); });
}
async function loadNews() {
  try { state.news = await invoke('news:list'); }
  catch (e) { state.newsError = e.message; }
  if (state.section === 'home') {
    const box = $('#home-news');
    if (box) { box.innerHTML = newsHtml(); bindNews(); }
  }
}

/* ---------- Instancias ---------- */
function renderInstances() {
  const sel = selectedInstance();
  $('#section-instances').innerHTML = `
    <div class="section-head"><div><h1>Instancias</h1>
      <p class="subtitle">Cada instancia es un perfil aislado: su versión, su loader, sus mods y su configuración. Nada se mezcla.</p></div>
      <div class="row" style="flex:none">
        <button class="btn btn-ghost" id="inst-import">${icon('download')}Importar modpack</button>
        <button class="btn btn-primary" id="inst-create">${icon('plus')}Nueva instancia</button>
      </div></div>
    ${state.instances.length ? `<div class="instance-grid">${state.instances.map((i) => `
      <div class="card instance-card ${sel && i.id === sel.id ? 'selected' : ''}">
        <div class="instance-top">
          <div class="instance-icon">${icon('layers')}</div>
          <div style="min-width:0"><div class="instance-name">${esc(i.name)}</div>
          <div class="instance-meta">${i.lastPlayed ? 'Última vez: ' + esc(fmtDate(i.lastPlayed)) : 'Sin jugar todavía'}</div></div>
          ${sel && i.id === sel.id ? '<span class="badge blue" style="margin-left:auto">Seleccionada</span>' : ''}
        </div>
        <div class="instance-badges">
          <span class="badge">${esc(i.kind || 'Personalizado')}</span>
          <span class="badge blue">Minecraft ${esc(i.mcVersion)}</span>
          <span class="badge purple">${esc(loaderLabel(i.loader))}${i.loaderVersion ? ' ' + esc(i.loaderVersion) : ''}</span>
          <span class="badge">${((i.ramMb || state.settings.ramMb || 4096) / 1024).toFixed(1)} GB RAM</span>
        </div>
        <div class="instance-actions">
          <button class="btn btn-primary btn-sm" data-inst-play="${esc(i.id)}">${icon('play')}Jugar</button>
          <button class="btn btn-ghost btn-sm" data-inst-select="${esc(i.id)}">${icon('check')}Seleccionar</button>
          <button class="icon-btn" title="Editar nombre y RAM" data-inst-edit="${esc(i.id)}">${icon('sliders')}</button>
          <button class="icon-btn" title="Abrir carpeta" data-inst-folder="${esc(i.id)}">${icon('folder')}</button>
          <button class="icon-btn" title="Reparar instalación" data-inst-repair="${esc(i.id)}">${icon('wrench')}</button>
          <button class="icon-btn" title="Copias de seguridad" data-inst-backup="${esc(i.id)}">${icon('archive')}</button>
          <button class="icon-btn" title="Exportar como modpack .mrpack" data-inst-export="${esc(i.id)}">${icon('download')}</button>
          <button class="icon-btn" title="Duplicar" data-inst-dupe="${esc(i.id)}">${icon('copy')}</button>
          <button class="icon-btn danger" title="Borrar" data-inst-delete="${esc(i.id)}">${icon('trash')}</button>
        </div>
      </div>`).join('')}</div>`
    : `<div class="empty"><strong>Todavía no tienes instancias</strong>Crea la primera: elige versión, loader y a jugar.
       <br><button class="btn btn-primary" id="inst-create-empty" style="margin-top:15px">${icon('plus')}Crear instancia</button></div>`}`;
  const root = $('#section-instances');
  const create = () => createInstanceModal();
  if ($('#inst-create')) $('#inst-create').addEventListener('click', create);
  if ($('#inst-create-empty')) $('#inst-create-empty').addEventListener('click', create);
  $('#inst-import').addEventListener('click', importModpack);
  $$('[data-inst-select]', root).forEach((b) => b.addEventListener('click', () => selectInstance(b.dataset.instSelect)));
  $$('[data-inst-play]', root).forEach((b) => b.addEventListener('click', () => { selectInstance(b.dataset.instPlay, true); play(); }));
  $$('[data-inst-folder]', root).forEach((b) => b.addEventListener('click', () =>
    act(() => invoke('instances:openFolder', { id: b.dataset.instFolder }))));
  $$('[data-inst-dupe]', root).forEach((b) => b.addEventListener('click', async () => {
    const r = await act(() => invoke('instances:duplicate', { id: b.dataset.instDupe }), 'Instancia duplicada');
    if (r !== undefined) reloadInstances();
  }));
  $$('[data-inst-delete]', root).forEach((b) => b.addEventListener('click', async () => {
    const inst = state.instances.find((i) => i.id === b.dataset.instDelete);
    if (!await confirmModal('Borrar instancia', `Se borrará «${inst ? inst.name : ''}» con sus mods y configuración. Los mundos de esa instancia también se pierden si no tienes copia.`, 'Borrar')) return;
    const r = await act(() => invoke('instances:delete', { id: b.dataset.instDelete }), 'Instancia borrada');
    if (r !== undefined) reloadInstances();
  }));
  $$('[data-inst-repair]', root).forEach((b) => b.addEventListener('click', async () => {
    toast('Reparando: se verificarán los archivos y se re-descargará lo dañado', 'info');
    state.busy = true; refreshChrome();
    const r = await act(() => invoke('game:repair', { instanceId: b.dataset.instRepair }), 'Instalación reparada y verificada');
    state.busy = false; setProgress(null); refreshChrome();
    if (r === undefined) addLog('La reparación falló; revisa el error mostrado.', 'log-err');
  }));
  $$('[data-inst-edit]', root).forEach((b) => b.addEventListener('click', () => editInstanceModal(b.dataset.instEdit)));
  $$('[data-inst-backup]', root).forEach((b) => b.addEventListener('click', () => backupsModal(b.dataset.instBackup)));
  $$('[data-inst-export]', root).forEach((b) => b.addEventListener('click', () => exportModpack(b.dataset.instExport)));
}
function selectInstance(id, silent) {
  state.selectedId = id;
  localStorage.setItem('moonclient.selectedInstance', id);
  state.modulesCfg = null; state.mods = [];
  refreshChrome();
  if (!silent && state.section === 'instances') renderInstances();
}
async function reloadInstances() {
  const list = await act(() => invoke('instances:list'));
  if (Array.isArray(list)) state.instances = list;
  if (!state.instances.find((i) => i.id === state.selectedId)) {
    state.selectedId = state.instances[0] ? state.instances[0].id : null;
  }
  refreshChrome();
  if (state.section === 'instances') renderInstances();
  if (state.section === 'home') renderHome();
}
async function ensureVersions() {
  if (state.versions) return state.versions;
  state.versions = await invoke('versions:list', {});
  return state.versions;
}
const loaderVersionId = (v) => typeof v === 'string' ? v
  : (v && (v.version || v.id || (v.loader && v.loader.version) || v.name)) || '';
async function createInstanceModal() {
  const m = openModal(`<h2>Nueva instancia</h2>
    <p class="modal-sub">Se descargará la versión oficial de Minecraft y el loader que elijas la primera vez que juegues.</p>
    <div class="field"><label>Nombre</label><input class="input" id="ci-name" placeholder="Mi perfil PvP" maxlength="60"></div>
    <div class="row">
      <div class="field"><label>Tipo de perfil</label><select class="input" id="ci-kind">
        ${KINDS.map((k) => `<option>${k}</option>`).join('')}</select></div>
      <div class="field"><label>Loader</label><select class="input" id="ci-loader">
        ${LOADERS.map((l) => `<option value="${l.id}">${l.label}</option>`).join('')}</select></div>
    </div>
    <div class="row">
      <div class="field"><label>Versión de Minecraft</label><select class="input" id="ci-version"><option>Cargando versiones oficiales…</option></select>
        <label style="display:flex;gap:7px;align-items:center;margin-top:8px;font-weight:500">
          <input type="checkbox" id="ci-snapshots"> Mostrar snapshots y versiones antiguas</label></div>
      <div class="field" id="ci-loaderver-wrap"><label>Versión del loader</label>
        <select class="input" id="ci-loaderver"><option value="">La más reciente estable</option></select></div>
    </div>
    <div class="modal-actions"><button class="btn btn-ghost" id="ci-cancel">Cancelar</button>
      <button class="btn btn-primary" id="ci-ok">${icon('plus')}Crear instancia</button></div>`);
  $('#ci-cancel', m).addEventListener('click', closeModal);
  const verSel = $('#ci-version', m), loaderSel = $('#ci-loader', m), lvSel = $('#ci-loaderver', m);
  const fillVersions = () => {
    const showAll = $('#ci-snapshots', m).checked;
    const list = (state.versions || []).filter((v) => showAll || v.type === 'release');
    verSel.innerHTML = list.map((v) =>
      `<option value="${esc(v.id)}">${esc(v.id)}${v.type !== 'release' ? ' (' + esc(v.type) + ')' : ''}</option>`).join('')
      || '<option value="">Sin versiones</option>';
  };
  const fillLoaders = async () => {
    const loader = loaderSel.value;
    $('#ci-loaderver-wrap', m).style.opacity = loader === 'vanilla' ? '.4' : '1';
    lvSel.disabled = loader === 'vanilla';
    if (loader === 'vanilla' || !verSel.value) { lvSel.innerHTML = '<option value="">La más reciente estable</option>'; return; }
    lvSel.innerHTML = '<option value="">Cargando…</option>';
    try {
      const data = await invoke('versions:loaders', { mcVersion: verSel.value });
      const arr = (data && data[loader]) || [];
      lvSel.innerHTML = '<option value="">La más reciente estable</option>' +
        arr.map((v) => { const id = loaderVersionId(v); return id ? `<option value="${esc(id)}">${esc(id)}</option>` : ''; }).join('');
      if (!arr.length) lvSel.innerHTML = '<option value="">Sin versiones de este loader para esta versión de Minecraft</option>';
    } catch (e) { lvSel.innerHTML = '<option value="">La más reciente estable</option>'; fail(e); }
  };
  try { await ensureVersions(); fillVersions(); }
  catch (e) { verSel.innerHTML = '<option value="">No se pudo cargar el manifiesto oficial</option>'; fail(e); }
  $('#ci-snapshots', m).addEventListener('change', () => { fillVersions(); fillLoaders(); });
  loaderSel.addEventListener('change', fillLoaders);
  verSel.addEventListener('change', fillLoaders);
  fillLoaders();
  $('#ci-ok', m).addEventListener('click', async () => {
    const name = $('#ci-name', m).value.trim();
    if (!name) { toast('Ponle un nombre a la instancia', 'err'); $('#ci-name', m).focus(); return; }
    if (!verSel.value) { toast('Elige una versión de Minecraft', 'err'); return; }
    const btn = $('#ci-ok', m); btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>Creando…';
    const created = await act(() => invoke('instances:create', {
      name, kind: $('#ci-kind', m).value, mcVersion: verSel.value,
      loader: loaderSel.value, loaderVersion: lvSel.value || undefined,
    }), 'Instancia creada');
    if (created !== undefined) {
      closeModal();
      await reloadInstances();
      if (created && created.id) selectInstance(created.id);
      goto('instances');
    } else { btn.disabled = false; btn.innerHTML = icon('plus') + 'Crear instancia'; }
  });
}
function editInstanceModal(id) {
  const inst = state.instances.find((i) => i.id === id);
  if (!inst) return;
  const ramMb = inst.ramMb || state.settings.ramMb || 4096;
  const m = openModal(`<h2>Editar instancia</h2><p class="modal-sub">${esc(inst.mcVersion)} · ${esc(loaderLabel(inst.loader))}</p>
    <div class="field"><label>Nombre</label><input class="input" id="ei-name" value="${esc(inst.name)}" maxlength="60"></div>
    <div class="field"><label>Tipo de perfil</label><select class="input" id="ei-kind">
      ${KINDS.map((k) => `<option ${k === inst.kind ? 'selected' : ''}>${k}</option>`).join('')}</select></div>
    <div class="field"><label>RAM: <span id="ei-ram-value">${(ramMb / 1024).toFixed(1)} GB</span></label>
      <input type="range" id="ei-ram" min="1024" max="16384" step="512" value="${ramMb}"></div>
    <div class="modal-actions"><button class="btn btn-ghost" id="ei-cancel">Cancelar</button>
      <button class="btn btn-primary" id="ei-ok">${icon('check')}Guardar</button></div>`);
  $('#ei-ram', m).addEventListener('input', (e) => {
    $('#ei-ram-value', m).textContent = (e.target.value / 1024).toFixed(1) + ' GB';
  });
  $('#ei-cancel', m).addEventListener('click', closeModal);
  $('#ei-ok', m).addEventListener('click', async () => {
    const r = await act(() => invoke('instances:update', { id, patch: {
      name: $('#ei-name', m).value.trim() || inst.name,
      kind: $('#ei-kind', m).value, ramMb: Number($('#ei-ram', m).value),
    } }), 'Instancia actualizada');
    if (r !== undefined) { closeModal(); reloadInstances(); }
  });
}
async function backupsModal(id) {
  const inst = state.instances.find((i) => i.id === id);
  const m = openModal(`<h2>Copias de seguridad</h2>
    <p class="modal-sub">Copias de «${esc(inst ? inst.name : '')}» guardadas por MoonClient.</p>
    <div id="backup-list"><div class="loading-row"><span class="spinner"></span>Cargando copias…</div></div>
    <div class="modal-actions"><button class="btn btn-ghost" id="bk-close">Cerrar</button>
      <button class="btn btn-primary" id="bk-create">${icon('archive')}Crear copia ahora</button></div>`);
  $('#bk-close', m).addEventListener('click', closeModal);
  const load = async () => {
    const list = await act(() => invoke('backup:list', { instanceId: id }));
    const box = $('#backup-list', m); if (!box) return;
    if (!Array.isArray(list) || !list.length) {
      box.innerHTML = '<div class="empty"><strong>Sin copias todavía</strong>Crea la primera antes de tocar mods.</div>'; return;
    }
    box.innerHTML = list.map((b) => {
      const file = typeof b === 'string' ? b : b.file || b.name || '';
      const when = typeof b === 'object' ? (b.date || b.createdAt || '') : '';
      const size = typeof b === 'object' && b.size ? ' · ' + fmtBytes(b.size) : '';
      return `<div class="version-row"><div class="grow"><div style="font-weight:620">${esc(file)}</div>
        <div style="color:var(--faint);font-size:12px">${esc(fmtDate(when))}${size}</div></div>
        <button class="btn btn-ghost btn-sm" data-bk-restore="${esc(file)}">${icon('refresh')}Restaurar</button></div>`;
    }).join('');
    $$('[data-bk-restore]', box).forEach((btn) => btn.addEventListener('click', async () => {
      if (!await confirmModal('Restaurar copia', 'La instancia volverá al estado de esta copia. Lo que hayas cambiado después se perderá.', 'Restaurar')) return;
      const r = await act(() => invoke('backup:restore', { instanceId: id, file: btn.dataset.bkRestore }), 'Copia restaurada');
      if (r !== undefined) { closeModal(); reloadInstances(); }
    }));
  };
  $('#bk-create', m).addEventListener('click', async (e) => {
    e.target.disabled = true;
    const r = await act(() => invoke('backup:create', { instanceId: id }), 'Copia creada');
    e.target.disabled = false;
    if (r !== undefined) load();
  });
  load();
}
async function importModpack() {
  const picked = await act(() => invoke('dialog:pickFile', {
    filters: [{ name: 'Modpacks', extensions: ['mrpack', 'zip'] }],
  }));
  const filePath = typeof picked === 'string' ? picked : picked && (picked.filePath || picked.path);
  if (!filePath) return;
  toast('Importando modpack… se descargarán sus mods verificando hashes', 'info');
  state.busy = true; refreshChrome();
  const r = await act(() => invoke('modpacks:import', { filePath }), 'Modpack importado como instancia nueva');
  state.busy = false; setProgress(null); refreshChrome();
  if (r !== undefined) { await reloadInstances(); goto('instances'); }
}
async function exportModpack(id) {
  const inst = state.instances.find((i) => i.id === id);
  const picked = await act(() => invoke('dialog:saveFile', {
    defaultName: (inst ? inst.name.replace(/[^\w\- ]/g, '') : 'moonclient') + '.mrpack',
  }));
  const filePath = typeof picked === 'string' ? picked : picked && (picked.filePath || picked.path);
  if (!filePath) return;
  const r = await act(() => invoke('modpacks:export', { instanceId: id, filePath, format: 'mrpack' }),
    'Modpack exportado (.mrpack)');
  if (r !== undefined) addLog('Modpack exportado a ' + filePath, 'log-sys');
}

/* ---------- Jugar ---------- */
async function play() {
  const inst = selectedInstance(), acc = activeAccount();
  if (!inst) { goto('instances'); toast('Crea primero una instancia', 'info'); return; }
  if (!acc) { goto('profile'); toast('Inicia sesión con tu cuenta Microsoft para jugar', 'info'); return; }
  if (state.playing || state.busy) return;
  state.busy = true; refreshChrome();
  addLog(`Lanzando «${inst.name}» (Minecraft ${inst.mcVersion}, ${loaderLabel(inst.loader)})…`, 'log-sys');
  try {
    await invoke('game:play', { instanceId: inst.id });
    /* El arranque real llega por game:started; si el proceso principal resuelve
       tras lanzar, marcamos en marcha hasta game:exit. */
    if (!state.playing) { state.playing = true; }
    state.busy = false; setProgress(null); refreshChrome();
    if (state.settings.closeOnLaunch) toast('Minecraft lanzado. MoonClient seguirá abierto hasta que lo cierres tú.', 'info');
    else toast('Minecraft lanzado', 'ok');
  } catch (e) {
    state.busy = false; state.playing = false; setProgress(null); refreshChrome();
    fail(e); addLog('Error al lanzar: ' + e.message, 'log-err');
  }
}

/* ---------- Moon Library ---------- */
const LIB_TYPES = [
  ['mod', 'Mods'], ['modpack', 'Modpacks'], ['shader', 'Shaders'],
  ['resourcepack', 'Resource packs'], ['datapack', 'Datapacks'],
];
function renderLibrary() {
  const inst = selectedInstance(), s = state.settings;
  const lib = state.lib;
  $('#section-library').innerHTML = `
    <div class="section-head"><div><h1>Moon Library</h1>
      <p class="subtitle">Mods, modpacks, shaders y packs de Modrinth y CurseForge en un solo sitio, instalados en tu instancia con dependencias y hashes verificados.</p></div></div>
    ${!s.curseforgeApiKeySet ? `<div class="notice info">${icon('key')}
      <p><strong>Modrinth funciona ya, sin clave.</strong> CurseForge exige una API key propia y gratuita para buscar y descargar; pégala una vez en Ajustes y aparecerá aquí.</p>
      <button class="btn btn-ghost btn-sm" data-go-settings>Ir a Ajustes</button></div>` : ''}
    <div class="lib-toolbar">
      <div class="search-box">${icon('search')}
        <input class="input" id="lib-query" placeholder="Buscar en Moon Library… (ej. sodium, iris, create)"
          value="${esc(lib.query || '')}" aria-label="Buscar mods"></div>
      <div class="segmented" id="lib-source" role="group" aria-label="Fuente">
        ${[['both', 'Ambas'], ['modrinth', 'Modrinth'], ['curseforge', 'CurseForge']]
          .map(([v, l]) => `<button data-source="${v}" class="${(lib.source || 'both') === v ? 'active' : ''}">${l}</button>`).join('')}
      </div>
      <button class="btn btn-primary" id="lib-search">${icon('search')}Buscar</button>
    </div>
    <div class="lib-filters">
      <select class="input" id="lib-type" aria-label="Tipo de contenido">
        ${LIB_TYPES.map(([v, l]) => `<option value="${v}" ${(lib.type || 'mod') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <select class="input" id="lib-loader" aria-label="Loader">
        <option value="">Cualquier loader</option>
        ${LOADERS.slice(1).map((l) => `<option value="${l.id}" ${lib.loader === l.id ? 'selected' : ''}>${l.label}</option>`).join('')}</select>
      <input class="input" id="lib-mcversion" style="width:190px" placeholder="Versión MC (ej. 1.21.4)"
        value="${esc(lib.mcVersion != null ? lib.mcVersion : (inst ? inst.mcVersion : ''))}" aria-label="Versión de Minecraft">
      <span class="badge" style="align-self:center">${inst ? 'Instalar en: ' + esc(inst.name) : 'Sin instancia: crea una para instalar'}</span>
    </div>
    <div id="lib-results">${libResultsHtml()}</div>
    <h2 class="section-title">Mods instalados${inst ? ' en «' + esc(inst.name) + '»' : ''}</h2>
    <div class="card" id="installed-mods">
      ${inst ? '<div class="loading-row"><span class="spinner"></span>Leyendo la carpeta de mods…</div>'
             : '<div class="empty"><strong>Sin instancia seleccionada</strong>Crea una instancia y sus mods aparecerán aquí.</div>'}
    </div>
    <div class="row" style="margin-top:14px">
      <button class="btn btn-ghost" id="lib-import">${icon('download')}Importar modpack (.mrpack / .zip)</button>
      <button class="btn btn-ghost" id="lib-export" ${inst ? '' : 'disabled'}>${icon('archive')}Exportar instancia como modpack</button>
      <button class="btn btn-ghost" id="lib-check-updates" ${inst ? '' : 'disabled'}>${icon('refresh')}Buscar actualizaciones</button>
    </div>`;
  const root = $('#section-library');
  const goSet = $('[data-go-settings]', root);
  if (goSet) goSet.addEventListener('click', () => goto('settings'));
  $$('#lib-source button', root).forEach((b) => b.addEventListener('click', () => {
    state.lib.source = b.dataset.source;
    $$('#lib-source button', root).forEach((x) => x.classList.toggle('active', x === b));
  }));
  const doSearch = () => {
    state.lib.query = $('#lib-query', root).value.trim();
    state.lib.type = $('#lib-type', root).value;
    state.lib.loader = $('#lib-loader', root).value;
    state.lib.mcVersion = $('#lib-mcversion', root).value.trim();
    state.lib.offset = 0;
    searchLibrary();
  };
  $('#lib-search', root).addEventListener('click', doSearch);
  $('#lib-query', root).addEventListener('keydown', (e) => { if (e.key === 'Enter') doSearch(); });
  $('#lib-import', root).addEventListener('click', importModpack);
  if (inst) {
    $('#lib-export', root).addEventListener('click', () => exportModpack(inst.id));
    $('#lib-check-updates', root).addEventListener('click', checkModUpdates);
    loadInstalledMods();
  }
  bindLibResults();
}
function libResultsHtml() {
  const lib = state.lib;
  if (lib.loading) return '<div class="loading-row"><span class="spinner"></span>Buscando en las fuentes elegidas…</div>';
  if (!lib.searched) return `<div class="empty"><strong>Busca tu primer mod</strong>
    Prueba con «sodium» para rendimiento o «iris» para shaders. Todo se descarga de la fuente oficial del autor.</div>`;
  if (!lib.hits.length) return `<div class="empty"><strong>Sin resultados</strong>
    Prueba con otro nombre, quita el filtro de versión o cambia de fuente.</div>`;
  return `<p style="color:var(--muted);margin-bottom:13px">${fmtNum(lib.total)} resultados</p>
    <div class="mod-grid">${lib.hits.map((h, idx) => `
    <button class="card mod-card" data-lib-hit="${idx}">
      ${h.iconUrl ? `<img class="mod-icon" src="${esc(h.iconUrl)}" alt="" loading="lazy">`
                  : `<div class="mod-icon mod-icon-fallback">${icon('library')}</div>`}
      <div class="mod-info">
        <div class="mod-title">${esc(h.title || h.slug || 'Sin nombre')}</div>
        <div class="mod-author">por ${esc(h.author || 'autor desconocido')}</div>
        <div class="mod-desc">${esc(h.description || '')}</div>
        <div class="mod-stats">
          <span class="badge ${h.source === 'curseforge' ? 'purple' : 'blue'}">${h.source === 'curseforge' ? 'CurseForge' : 'Modrinth'}</span>
          <span class="badge">${icon('download')} ${fmtNum(h.downloads)}</span>
          ${h.follows ? `<span class="badge">${fmtNum(h.follows)} seguidores</span>` : ''}
        </div>
      </div>
    </button>`).join('')}</div>
    ${lib.hits.length < lib.total ? `<div style="text-align:center;margin-top:18px">
      <button class="btn btn-ghost" id="lib-more">Cargar más resultados</button></div>` : ''}`;
}
function bindLibResults() {
  $$('[data-lib-hit]').forEach((b) => b.addEventListener('click', () =>
    projectModal(state.lib.hits[Number(b.dataset.libHit)])));
  const more = $('#lib-more');
  if (more) more.addEventListener('click', () => { state.lib.offset = state.lib.hits.length; searchLibrary(true); });
}
async function searchLibrary(append) {
  const lib = state.lib, s = state.settings;
  let source = lib.source || 'both';
  if (source === 'curseforge' && !s.curseforgeApiKeySet) {
    toast('CurseForge necesita tu API key gratuita. Pégala en Ajustes → Moon Library.', 'err');
    goto('settings'); return;
  }
  if (source === 'both' && !s.curseforgeApiKeySet) {
    source = 'modrinth';
    toast('Buscando solo en Modrinth: falta tu clave de CurseForge (Ajustes)', 'info');
  }
  lib.loading = true;
  const box = $('#lib-results'); if (box) box.innerHTML = libResultsHtml();
  try {
    const data = await invoke('library:search', {
      query: lib.query || '', source, type: lib.type || 'mod',
      mcVersion: lib.mcVersion || undefined, loader: lib.loader || undefined,
      offset: lib.offset || 0,
    });
    const hits = (data && data.hits) || [];
    lib.hits = append ? lib.hits.concat(hits) : hits;
    lib.total = (data && data.total) || lib.hits.length;
    lib.searched = true;
  } catch (e) { fail(e); lib.searched = true; if (!append) { lib.hits = []; lib.total = 0; } }
  lib.loading = false;
  const box2 = $('#lib-results');
  if (box2 && state.section === 'library') { box2.innerHTML = libResultsHtml(); bindLibResults(); }
}
async function projectModal(hit) {
  if (!hit) return;
  const inst = selectedInstance();
  const m = openModal(`<div style="display:flex;gap:16px;align-items:flex-start">
      ${hit.iconUrl ? `<img class="mod-icon" style="width:68px;height:68px" src="${esc(hit.iconUrl)}" alt="">`
                    : `<div class="mod-icon mod-icon-fallback" style="width:68px;height:68px">${icon('library')}</div>`}
      <div style="min-width:0"><h2>${esc(hit.title || hit.slug)}</h2>
      <div style="color:var(--muted);font-size:13px">por ${esc(hit.author || 'autor desconocido')} ·
        ${hit.source === 'curseforge' ? 'CurseForge' : 'Modrinth'} · ${fmtNum(hit.downloads)} descargas</div></div></div>
    <p class="modal-sub" style="margin-top:14px">${esc(hit.description || 'Sin descripción.')}</p>
    <div id="project-versions"><div class="loading-row"><span class="spinner"></span>Cargando versiones compatibles…</div></div>
    <div class="modal-actions">
      <button class="btn btn-ghost" id="pj-close">Cerrar</button>
      <button class="btn btn-primary" id="pj-install" ${inst ? '' : 'disabled'}>
        ${icon('download')}${inst ? 'Instalar la compatible más reciente' : 'Crea una instancia para instalar'}</button>
    </div>`, true);
  $('#pj-close', m).addEventListener('click', closeModal);
  const install = async (versionId, btn) => {
    if (!inst) return;
    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>Instalando…'; }
    const r = await act(() => invoke('library:install', {
      source: hit.source, projectId: hit.id, versionId: versionId || undefined, instanceId: inst.id,
    }), `«${hit.title || hit.slug}» instalado en ${inst.name}`);
    if (r !== undefined) { closeModal(); loadInstalledMods(); }
    else if (btn) { btn.disabled = false; btn.innerHTML = icon('download') + 'Reintentar instalación'; }
  };
  const mainBtn = $('#pj-install', m);
  if (mainBtn) mainBtn.addEventListener('click', () => install(null, mainBtn));
  try {
    const project = await invoke('library:project', { source: hit.source, id: hit.id });
    const versions = (project && project.versions) || [];
    const box = $('#project-versions', m); if (!box) return;
    if (!versions.length) {
      box.innerHTML = `<div class="empty"><strong>Sin versiones listadas</strong>
        ${inst ? 'Puede que no haya versión para Minecraft ' + esc(inst.mcVersion) + ' / ' + esc(loaderLabel(inst.loader)) + '.'
               : 'Selecciona una instancia para ver compatibilidad.'}</div>`;
      return;
    }
    box.innerHTML = `<h3 style="margin-bottom:8px;font-size:15px">Versiones</h3>` + versions.slice(0, 30).map((v) => {
      const name = v.name || v.versionNumber || v.version_number || v.id;
      const loaders = (v.loaders || []).join(', ');
      const games = (v.gameVersions || v.game_versions || []).slice(0, 4).join(', ');
      return `<div class="version-row"><div class="grow">
          <div style="font-weight:620">${esc(name)}</div>
          <div style="color:var(--faint);font-size:12px">${esc([games, loaders, fmtDate(v.datePublished || v.date_published || v.date)].filter(Boolean).join(' · '))}</div>
        </div>
        <button class="btn btn-ghost btn-sm" data-pj-version="${esc(v.id)}" ${inst ? '' : 'disabled'}>${icon('download')}Instalar</button>
      </div>`;
    }).join('');
    $$('[data-pj-version]', box).forEach((b) =>
      b.addEventListener('click', () => install(b.dataset.pjVersion, b)));
  } catch (e) {
    const box = $('#project-versions', m);
    if (box) box.innerHTML = `<div class="empty"><strong>No se pudo cargar la ficha</strong>${esc(e.message)}</div>`;
  }
}
async function loadInstalledMods() {
  const inst = selectedInstance(); if (!inst) return;
  try {
    const mods = await invoke('mods:list', { instanceId: inst.id });
    state.mods = Array.isArray(mods) ? mods : [];
  } catch (e) { state.mods = []; fail(e); }
  renderInstalledMods();
}
function renderInstalledMods() {
  const box = $('#installed-mods'); if (!box) return;
  if (!state.mods.length) {
    box.innerHTML = '<div class="empty"><strong>Sin mods instalados</strong>Busca arriba e instala con un clic, o importa un modpack.</div>';
    return;
  }
  box.innerHTML = state.mods.map((mod) => {
    const upd = state.modUpdates[mod.file];
    return `<div class="installed-row ${mod.enabled === false ? 'disabled' : ''}">
      <div class="grow"><div class="name">${esc(mod.name || mod.file)}</div>
        <div class="meta">${esc(mod.file)}${mod.version ? ' · v' + esc(mod.version) : ''}${mod.source ? ' · ' + esc(mod.source) : ''}${mod.size ? ' · ' + fmtBytes(mod.size) : ''}</div></div>
      ${upd ? `<button class="btn btn-primary btn-sm" data-mod-update="${esc(mod.file)}">${icon('refresh')}Actualizar a ${esc(upd)}</button>` : ''}
      <button class="switch" role="switch" aria-checked="${mod.enabled !== false}"
        aria-label="Activar o desactivar ${esc(mod.name || mod.file)}" data-mod-toggle="${esc(mod.file)}"></button>
      <button class="icon-btn danger" title="Eliminar mod" data-mod-remove="${esc(mod.file)}">${icon('trash')}</button>
    </div>`;
  }).join('');
  const inst = selectedInstance();
  $$('[data-mod-toggle]', box).forEach((b) => b.addEventListener('click', async () => {
    const r = await act(() => invoke('mods:toggle', { instanceId: inst.id, file: b.dataset.modToggle }));
    if (r !== undefined) loadInstalledMods();
  }));
  $$('[data-mod-remove]', box).forEach((b) => b.addEventListener('click', async () => {
    if (!await confirmModal('Eliminar mod', `Se borrará «${b.dataset.modRemove}» de la instancia.`, 'Eliminar')) return;
    const r = await act(() => invoke('mods:remove', { instanceId: inst.id, file: b.dataset.modRemove }), 'Mod eliminado');
    if (r !== undefined) loadInstalledMods();
  }));
  $$('[data-mod-update]', box).forEach((b) => b.addEventListener('click', async () => {
    b.disabled = true; b.innerHTML = '<span class="spinner"></span>Actualizando…';
    const r = await act(() => invoke('mods:update', { instanceId: inst.id, file: b.dataset.modUpdate }), 'Mod actualizado');
    if (r !== undefined) { delete state.modUpdates[b.dataset.modUpdate]; loadInstalledMods(); }
    else { b.disabled = false; b.textContent = 'Reintentar'; }
  }));
}
async function checkModUpdates() {
  const inst = selectedInstance(); if (!inst) return;
  toast('Comprobando actualizaciones en la fuente de cada mod…', 'info');
  const list = await act(() => invoke('mods:checkUpdates', { instanceId: inst.id }));
  if (!Array.isArray(list)) return;
  state.modUpdates = {};
  list.forEach((u) => { if (u && u.file) state.modUpdates[u.file] = u.latestVersion || u.version || 'nueva'; });
  toast(list.length ? `${list.length} actualización(es) disponible(s)` : 'Todos tus mods están al día',
    list.length ? 'info' : 'ok');
  renderInstalledMods();
}

/* ---------- Módulos MoonClient ---------- */
function modulesMap(cfg) {
  if (!cfg || typeof cfg !== 'object') return {};
  if (cfg.modules && typeof cfg.modules === 'object') return cfg.modules;
  return cfg;
}
async function renderModules() {
  const inst = selectedInstance();
  const root = $('#section-modules');
  if (!inst) {
    root.innerHTML = `<h1>Módulos MoonClient</h1>
      <p class="subtitle">El HUD y las mejoras tipo Lunar, con código propio, se configuran por instancia.</p>
      <div class="empty"><strong>Sin instancia seleccionada</strong>Crea una instancia (con Fabric para usar los módulos en juego) y vuelve aquí.
      <br><button class="btn btn-primary" id="mod-go-inst" style="margin-top:15px">${icon('layers')}Ir a Instancias</button></div>`;
    $('#mod-go-inst').addEventListener('click', () => goto('instances'));
    return;
  }
  root.innerHTML = `<h1>Módulos MoonClient</h1>
    <p class="subtitle">Configuración de «${esc(inst.name)}» (${esc(inst.mcVersion)} · ${esc(loaderLabel(inst.loader))}).
    Se guarda en la instancia y el mod la aplica en juego; dentro del juego se abre el editor con <span class="kbd">RShift</span>.
    ${inst.loader !== 'fabric' ? '<strong>Ojo:</strong> los módulos en juego necesitan el loader Fabric; con ' + esc(loaderLabel(inst.loader)) + ' la config se guarda pero el mod no cargará.' : ''}</p>
    <div id="modules-body"><div class="loading-row"><span class="spinner"></span>Leyendo la configuración de módulos…</div></div>`;
  if (state.modulesInstanceId !== inst.id || !state.modulesCfg) {
    try {
      state.modulesCfg = await invoke('modules:get', { instanceId: inst.id }) || {};
      state.modulesInstanceId = inst.id;
    } catch (e) {
      const body = $('#modules-body');
      if (body) body.innerHTML = `<div class="empty"><strong>No se pudo leer la configuración</strong>${esc(e.message)}
        <br><button class="btn btn-ghost btn-sm" id="mod-retry" style="margin-top:13px">${icon('refresh')}Reintentar</button></div>`;
      const r = $('#mod-retry'); if (r) r.addEventListener('click', renderModules);
      return;
    }
  }
  drawModules();
}
function drawModules() {
  const body = $('#modules-body'); if (!body) return;
  const cfg = state.modulesCfg || {};
  const map = modulesMap(cfg);
  const supported = cfg._supported || cfg.supported || null;
  body.innerHTML = MODULE_CATALOG.map((group) => `
    <div class="module-cat">${esc(group.cat)}</div>
    <div class="module-grid">${group.items.map(([id, name, desc, defOn, opts]) => {
      const entry = map[id] && typeof map[id] === 'object' ? map[id] : {};
      const on = entry.enabled != null ? !!entry.enabled : !!defOn;
      const badge = supported
        ? (supported.includes(id) ? '<span class="badge ok">Implementado</span>' : '<span class="badge warn">Pendiente en el mod</span>')
        : '<span class="badge">Sin verificar</span>';
      return `<div class="card module-card ${on ? 'on' : ''}" data-module="${id}">
        <div class="module-head"><div class="grow">
          <div class="module-name">${esc(name)} ${badge}</div>
          <div class="module-desc">${esc(desc)}</div></div>
          <button class="switch" role="switch" aria-checked="${on}" aria-label="Activar ${esc(name)}" data-module-toggle="${id}"></button>
        </div>
        ${on && opts.length ? `<div class="module-opts">${opts.map((opt) => moduleOptHtml(id, opt, entry)).join('')}</div>` : ''}
      </div>`;
    }).join('')}</div>`).join('') +
    `<p style="color:var(--faint);font-size:12.5px;margin-top:22px">
      «Sin verificar» significa que el launcher guarda tu configuración pero esta versión del mod aún no confirma qué módulos aplica;
      no te vendemos humo. La posición de cada elemento del HUD se arrastra en juego con el editor (RShift).</p>`;
  $$('[data-module-toggle]', body).forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.moduleToggle;
    const entry = ensureModuleEntry(id);
    entry.enabled = !(entry.enabled != null ? entry.enabled : defaultEnabled(id));
    saveModules(); drawModules();
  }));
  $$('[data-module-opt]', body).forEach((input) => {
    input.addEventListener('change', () => {
      const entry = ensureModuleEntry(input.dataset.moduleId);
      const key = input.dataset.moduleOpt;
      entry[key] = input.type === 'range' || input.type === 'number' ? Number(input.value) : input.value;
      saveModules();
      const val = input.closest('.field') && $('.opt-value', input.closest('.field'));
      if (val) val.textContent = input.value;
    });
    if (input.type === 'range') input.addEventListener('input', () => {
      const val = input.closest('.field') && $('.opt-value', input.closest('.field'));
      if (val) val.textContent = input.value;
    });
  });
}
function defaultEnabled(id) {
  for (const g of MODULE_CATALOG) for (const it of g.items) if (it[0] === id) return !!it[3];
  return false;
}
function ensureModuleEntry(id) {
  if (!state.modulesCfg || typeof state.modulesCfg !== 'object') state.modulesCfg = {};
  if (!state.modulesCfg.modules || typeof state.modulesCfg.modules !== 'object') {
    /* Normaliza a {modules:{...}} conservando el resto de claves de la config. */
    const rest = {};
    Object.keys(state.modulesCfg).forEach((k) => {
      if (MODULE_CATALOG.some((g) => g.items.some((it) => it[0] === k))) return;
      rest[k] = state.modulesCfg[k];
    });
    const mods = {};
    MODULE_CATALOG.forEach((g) => g.items.forEach(([mid]) => {
      if (state.modulesCfg[mid] && typeof state.modulesCfg[mid] === 'object') mods[mid] = state.modulesCfg[mid];
    }));
    state.modulesCfg = Object.assign(rest, { modules: mods });
  }
  if (!state.modulesCfg.modules[id] || typeof state.modulesCfg.modules[id] !== 'object') {
    state.modulesCfg.modules[id] = { enabled: defaultEnabled(id) };
  }
  return state.modulesCfg.modules[id];
}
let modulesSaveTimer = null;
function saveModules() {
  clearTimeout(modulesSaveTimer);
  modulesSaveTimer = setTimeout(() => {
    const inst = selectedInstance(); if (!inst) return;
    act(() => invoke('modules:set', { instanceId: inst.id, config: state.modulesCfg }));
  }, 350);
}
function moduleOptHtml(id, opt, entry) {
  const wrap = (label, control) => `<div class="field"><label>${label}</label>${control}</div>`;
  if (opt === 'scale') {
    const v = entry.scale != null ? entry.scale : 1;
    return wrap(`Escala · <span class="opt-value">${v}</span>`,
      `<input type="range" min="0.5" max="2" step="0.1" value="${v}" data-module-id="${id}" data-module-opt="scale">`);
  }
  if (opt === 'opacity') {
    const v = entry.opacity != null ? entry.opacity : 100;
    return wrap(`Opacidad % · <span class="opt-value">${v}</span>`,
      `<input type="range" min="0" max="100" step="5" value="${v}" data-module-id="${id}" data-module-opt="opacity">`);
  }
  if (opt === 'color') {
    const v = /^#[0-9a-f]{6}$/i.test(entry.color || '') ? entry.color : '#7cc4ff';
    return wrap('Color', `<input type="color" value="${v}" data-module-id="${id}" data-module-opt="color">`);
  }
  if (opt === 'text') {
    return wrap('Texto', `<input class="input" value="${esc(entry.text || '')}" placeholder="Escribe aquí…"
      data-module-id="${id}" data-module-opt="text">`);
  }
  if (opt === 'value') {
    const meta = MODULE_VALUE_META[id] || ['Valor', 0, 100, 1, 50];
    const v = entry.value != null ? entry.value : meta[4];
    return wrap(`${meta[0]} · <span class="opt-value">${v}</span>`,
      `<input type="range" min="${meta[1]}" max="${meta[2]}" step="${meta[3]}" value="${v}"
        data-module-id="${id}" data-module-opt="value">`);
  }
  return '';
}

/* ---------- Perfil / cuenta ---------- */
function renderProfile() {
  const s = state.settings;
  $('#section-profile').innerHTML = `
    <h1>Perfil</h1>
    <p class="subtitle">Tu cuenta oficial de Microsoft. MoonClient nunca ve tu contraseña: el login se hace en la web de Microsoft con un código, y solo se juega si la cuenta tiene Minecraft Java comprado.</p>
    ${!s.msClientId ? `<div class="notice">${icon('key')}
      <p><strong>Falta el Client ID de Microsoft.</strong> Para que el login oficial funcione, MoonClient necesita una app de Azure propia aprobada por Mojang (gratis, una sola vez). Sin eso, Minecraft rechaza el acceso con error 403.</p>
      <button class="btn btn-ghost btn-sm" id="prof-go-settings">Configurarlo en Ajustes</button></div>` : ''}
    <div class="grid grid-2">
      <div class="card">
        <h3>${icon('user')} Cuentas</h3>
        <p class="hint" style="margin-bottom:10px">La cuenta activa es con la que se lanza el juego.</p>
        <div id="accounts-list">${accountsHtml()}</div>
      </div>
      <div class="card">
        <h3>${icon('key')} Añadir cuenta Microsoft</h3>
        <p class="hint">Pulsa el botón, copia el código y pégalo en la página oficial de Microsoft. Vuelve aquí: la sesión se completa sola.</p>
        <div id="login-area" style="margin-top:16px">${loginHtml()}</div>
      </div>
    </div>
    <div class="card" style="margin-top:16px">
      <h3>${icon('search')} Buscador de skins</h3>
      <p class="hint" style="margin:6px 0 13px">Busca por nombre de jugador: la skin se resuelve por la API oficial de Mojang y se previsualiza aquí mismo.
        <a href="#" id="skin-namemc-link">Ver skins en NameMC</a> como fuente secundaria. Póntela directo en tu cuenta con el botón; sin sesión activa puedes guardar el PNG.</p>
      <div class="row">
        <div class="search-box" style="flex:1">${icon('search')}
          <input class="input" id="skin-query" placeholder="Nombre de jugador: SoyHckrcitoo, Dream, Notch…" aria-label="Buscar skins"></div>
        <select class="input" id="skin-mode" aria-label="Modo de búsqueda" style="max-width:190px">
          <option value="">Automático</option><option value="username">Por usuario</option><option value="term">Por término</option>
        </select>
        <button class="btn btn-primary" id="skin-search-btn">${icon('search')}Buscar</button>
      </div>
      <div id="skin-results"></div>
    </div>`;
  const go = $('#prof-go-settings');
  const nmLink = $('#skin-namemc-link');
  if (nmLink) nmLink.addEventListener('click', (e) => { e.preventDefault(); openExternal('https://namemc.com/minecraft-skins'); });
  bindSkinSearch();
  if (go) go.addEventListener('click', () => goto('settings'));
  bindAccounts(); bindLogin();
}
function accountsHtml() {
  if (!state.accounts.length) {
    return '<div class="empty"><strong>Sin sesión</strong>Todavía no has añadido ninguna cuenta Microsoft.</div>';
  }
  return state.accounts.map((a) => `
    <div class="account-row">
      <div class="avatar">${esc((a.name || '?').slice(0, 1).toUpperCase())}</div>
      <div class="grow" style="flex:1;min-width:0">
        <div style="font-weight:670">${esc(a.name)} ${a.active ? '<span class="badge ok">Activa</span>' : ''}</div>
        <div style="color:var(--faint);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(a.uuid || '')}</div>
      </div>
      ${a.active ? '' : `<button class="btn btn-ghost btn-sm" data-acc-active="${esc(a.id)}">Usar esta</button>`}
      <button class="icon-btn" title="Refrescar sesión" data-acc-refresh="${esc(a.id)}">${icon('refresh')}</button>
      <button class="icon-btn danger" title="Quitar cuenta" data-acc-remove="${esc(a.id)}">${icon('trash')}</button>
    </div>`).join('');
}
function bindAccounts() {
  $$('[data-acc-active]').forEach((b) => b.addEventListener('click', async () => {
    const r = await act(() => invoke('accounts:setActive', { id: b.dataset.accActive }), 'Cuenta activa cambiada');
    if (r !== undefined) reloadAccounts();
  }));
  $$('[data-acc-refresh]').forEach((b) => b.addEventListener('click', async () => {
    b.disabled = true;
    const r = await act(() => invoke('accounts:refresh', { id: b.dataset.accRefresh }), 'Sesión refrescada');
    b.disabled = false;
    if (r !== undefined) reloadAccounts();
  }));
  $$('[data-acc-remove]').forEach((b) => b.addEventListener('click', async () => {
    if (!await confirmModal('Quitar cuenta', 'Se cerrará la sesión de esta cuenta en MoonClient. Tu cuenta de Microsoft no se toca.', 'Quitar')) return;
    const r = await act(() => invoke('accounts:remove', { id: b.dataset.accRemove }), 'Cuenta quitada');
    if (r !== undefined) reloadAccounts();
  }));
}
function loginHtml() {
  if (state.login) {
    const l = state.login;
    return `<div class="device-code">${esc(l.userCode || '')}</div>
      <p class="hint" style="text-align:center;margin-top:12px">Introduce este código en
        <strong style="color:var(--text)">${esc(l.verificationUri || 'microsoft.com/link')}</strong>
        ${l.expiresIn ? `· caduca en ${Math.round(l.expiresIn / 60)} min` : ''}</p>
      <div class="row" style="margin-top:15px">
        <button class="btn btn-primary" id="login-open">${icon('external')}Abrir página de Microsoft</button>
        <button class="btn btn-ghost" id="login-copy">${icon('copy')}Copiar código</button>
        <button class="btn btn-ghost" id="login-cancel">Cancelar</button>
      </div>
      <div class="loading-row"><span class="spinner"></span>Esperando a que completes el login…</div>`;
  }
  return `${state.loginError ? `<div class="notice" style="margin-bottom:14px">${icon('alert')}<p>${esc(state.loginError)}</p></div>` : ''}
    <button class="btn btn-primary" id="login-start" style="width:100%;justify-content:center;padding:13px">
      ${icon('key')}Iniciar sesión con Microsoft</button>
    <p class="hint" style="margin-top:11px">Sin atajos: si la cuenta no tiene Minecraft Java, MoonClient te lo dirá y no lanzará el juego.</p>`;
}
function bindLogin() {
  const start = $('#login-start');
  if (start) start.addEventListener('click', async () => {
    if (!state.settings.msClientId) {
      toast('Primero pega tu Client ID de Microsoft en Ajustes', 'err');
      goto('settings'); return;
    }
    start.disabled = true; start.innerHTML = '<span class="spinner"></span>Pidiendo código a Microsoft…';
    state.loginError = null;
    try {
      state.login = await invoke('accounts:loginStart');
      renderProfile();
    } catch (e) {
      state.loginError = e.message; renderProfile(); fail(e);
    }
  });
  const open = $('#login-open');
  if (open) open.addEventListener('click', () => {
    const uri = state.login && state.login.verificationUri;
    openExternal(uri && uri.startsWith('http') ? uri : 'https://microsoft.com/link');
  });
  const copy = $('#login-copy');
  if (copy) copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(state.login.userCode); toast('Código copiado', 'ok'); }
    catch (e) { toast('No se pudo copiar; cópialo a mano: ' + state.login.userCode, 'info'); }
  });
  const cancel = $('#login-cancel');
  if (cancel) cancel.addEventListener('click', async () => {
    await act(() => invoke('accounts:loginCancel'));
    state.login = null; renderProfile();
  });
}

/* ---------- Buscador de skins (API oficial + NameMC secundario) ---------- */
/* Vista previa local desde la textura PNG: frente y espalda, sin servicios externos. */
function drawSkinPreview(canvas, result) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#04060b'; ctx.fillRect(0, 0, W, H);
  if (!result || !result.textureDataUrl) {
    ctx.fillStyle = '#7c879e'; ctx.font = '13px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('Sin vista previa', W / 2, H / 2);
    return;
  }
  const img = new Image();
  img.onload = () => {
    ctx.imageSmoothingEnabled = false;
    const slim = result.variant === 'slim';
    const armW = slim ? 3 : 4;
    const legacy = img.height === 32;
    const part = (sx, sy, sw, sh, dx, dy, scale) => {
      if (sy + sh > img.height) return;
      ctx.drawImage(img, sx, sy, sw, sh, dx, dy, sw * scale, sh * scale);
    };
    const drawFigure = (ox, back) => {
      const sc = 3.2;
      const headX = back ? 24 : 8, hatX = back ? 56 : 40;
      const torsoX = back ? 32 : 20, jacketX = back ? 32 : 20;
      part(headX, 8, 8, 8, ox + 8 * sc, 8, sc);
      part(hatX, 8, 8, 8, ox + 8 * sc, 8, sc);
      part(torsoX, 20, 8, 12, ox + 8 * sc, 8 + 8 * sc, sc);
      part(jacketX, 36, 8, 12, ox + 8 * sc, 8 + 8 * sc, sc);
      const armRx = back ? 52 : 44, armLx = legacy ? armRx : (back ? 44 : 36);
      const armRy = 20, armLy = legacy ? 20 : 52;
      part(armRx, armRy, armW, 12, ox + (8 - armW) * sc, 8 + 8 * sc, sc);
      part(armLx, armLy, armW, 12, ox + 16 * sc, 8 + 8 * sc, sc);
      if (!legacy) {
        part(back ? 52 : 44, 36, armW, 12, ox + (8 - armW) * sc, 8 + 8 * sc, sc);
        part(back ? 52 : 44, 52, armW, 12, ox + 16 * sc, 8 + 8 * sc, sc);
      }
      const legRx = back ? 12 : 4, legLx = legacy ? legRx : (back ? 28 : 20);
      part(legRx, 20, 4, 12, ox + 8 * sc, 8 + 20 * sc, sc);
      part(legLx, legacy ? 20 : 52, 4, 12, ox + 12 * sc, 8 + 20 * sc, sc);
      if (!legacy) {
        part(back ? 12 : 4, 36, 4, 12, ox + 8 * sc, 8 + 20 * sc, sc);
        part(back ? 12 : 4, 52, 4, 12, ox + 12 * sc, 8 + 20 * sc, sc);
      }
    };
    drawFigure(6, false);
    drawFigure(W / 2 + 2, true);
    ctx.fillStyle = '#7c879e'; ctx.font = '11px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('Frente', W / 4, H - 6);
    ctx.fillText('Espalda', (W * 3) / 4, H - 6);
  };
  img.src = result.textureDataUrl;
}
function bindSkinSearch() {
  const btn = $('#skin-search-btn'), input = $('#skin-query');
  if (!btn || !input) return;
  const run = async () => {
    const query = input.value.trim();
    if (!query) { toast('Escribe un usuario o un término para buscar skins', 'err'); return; }
    const box = $('#skin-results');
    btn.disabled = true;
    box.innerHTML = '<div class="loading-row"><span class="spinner"></span>Buscando la skin por la API oficial de Mojang…</div>';
    try {
      const data = await invoke('skins:search', { query, mode: $('#skin-mode').value });
      const results = (data && data.results) || [];
      box.innerHTML = `
        <p class="hint" style="margin-top:13px">${esc((data && data.note) || '')}
          ${data && data.attributionUrl ? `<a href="#" data-skin-attr>Ver en NameMC</a>` : ''}</p>
        ${results.length ? `<div class="skin-grid">${results.map((r, i) => `
          <div class="card skin-card">
            <canvas class="skin-preview" data-skin-canvas="${i}" width="176" height="176" role="img" aria-label="Vista previa de ${esc(r.name)}"></canvas>
            <div class="cos-name">${esc(r.name)}</div>
            <div class="cos-meta" style="justify-content:center">
              <span class="badge">${r.source === 'mojang' ? 'API oficial de Mojang' : 'NameMC'}</span>
              ${r.variant ? `<span class="badge">${esc(r.variant)}</span>` : ''}
            </div>
            <div class="cos-actions">
              <button class="btn btn-primary btn-sm" data-skin-apply="${i}">${icon('check')}Ponérmela directo</button>
              <button class="btn btn-ghost btn-sm" data-skin-save="${i}">${icon('download')}Guardar PNG</button>
              <button class="btn btn-ghost btn-sm" data-skin-page="${i}">${icon('external')}NameMC</button>
            </div>
          </div>`).join('')}</div>`
        : '<div class="empty"><strong>Sin resultados</strong>Prueba con otro usuario o término.</div>'}`;
      box.querySelectorAll('[data-skin-canvas]').forEach((cv) => drawSkinPreview(cv, results[Number(cv.dataset.skinCanvas)]));
      const attr = box.querySelector('[data-skin-attr]');
      if (attr) attr.addEventListener('click', (e) => { e.preventDefault(); openExternal(data.attributionUrl); });
      box.querySelectorAll('[data-skin-apply]').forEach((b) => b.addEventListener('click', async () => {
        const r = results[Number(b.dataset.skinApply)];
        b.disabled = true; b.innerHTML = '<span class="spinner"></span>Aplicando…';
        const done = await act(() => invoke('skins:apply', { textureUrl: r.textureUrl, variant: r.variant }),
          'Skin aplicada a tu cuenta. Entra al juego y mírate');
        if (done === undefined) { b.disabled = false; b.innerHTML = icon('check') + 'Ponérmela directo'; }
        else b.innerHTML = icon('check') + 'Puesta';
      }));
      box.querySelectorAll('[data-skin-save]').forEach((b) => b.addEventListener('click', async () => {
        const r = results[Number(b.dataset.skinSave)];
        await act(() => invoke('skins:save', { textureUrl: r.textureUrl, name: r.name }),
          'PNG guardado en tu carpeta de skins de MoonClient');
      }));
      box.querySelectorAll('[data-skin-page]').forEach((b) => b.addEventListener('click', () => {
        openExternal(results[Number(b.dataset.skinPage)].pageUrl);
      }));
    } catch (e) {
      box.innerHTML = `<div class="empty"><strong>No se pudo buscar</strong>${esc(e.message)}</div>`;
    }
    btn.disabled = false;
  };
  btn.addEventListener('click', run);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
}

async function reloadAccounts() {
  const list = await act(() => invoke('accounts:list'));
  if (Array.isArray(list)) state.accounts = list;
  refreshChrome();
  if (state.section === 'profile') renderProfile();
  if (state.section === 'home') renderHome();
}

/* ---------- Ajustes ---------- */
function renderSettings() {
  const s = state.settings;
  const ramMb = s.ramMb || 4096;
  const res = s.resolution || { w: 1280, h: 720, fullscreen: false };
  const switchRow = (key, name, desc) => `
    <div class="setting-row"><div class="grow"><div class="name">${name}</div><div class="desc">${desc}</div></div>
      <button class="switch" role="switch" aria-checked="${!!s[key]}" aria-label="${name}" data-setting-switch="${key}"></button></div>`;
  $('#section-settings').innerHTML = `
    <h1>Ajustes</h1><p class="subtitle">Todo se guarda al momento en tu PC. Nada de esto sale de tu equipo.</p>
    <div class="grid grid-2">
      <div>
        <div class="card" style="margin-bottom:16px"><h3>${icon('gauge')} Rendimiento</h3>
          <div class="field" style="margin-top:12px"><label>Modo</label>
            <div class="segmented" id="set-perf">
              ${[['low', 'Low-End'], ['balanced', 'Equilibrado'], ['performance', 'Rendimiento']]
                .map(([v, l]) => `<button data-perf="${v}" class="${(s.perfMode || 'balanced') === v ? 'active' : ''}">${l}</button>`).join('')}
            </div><div class="hint">Low-End quita desenfoques y animaciones del launcher y sugiere ajustes ligeros en juego.</div></div>
          <div class="field"><label>RAM por defecto: <span id="set-ram-value">${(ramMb / 1024).toFixed(1)} GB</span></label>
            <input type="range" id="set-ram" min="1024" max="16384" step="512" value="${ramMb}">
            <div class="hint">Cada instancia puede tener la suya en Instancias → Editar.</div></div>
          ${switchRow('lowEnd', 'Modo Low-End del launcher', 'Sin glass ni animaciones: máximo ahorro en PCs modestos.')}
          ${switchRow('closeOnLaunch', 'Avisar al lanzar', 'Muestra un aviso cuando Minecraft arranca.')}
        </div>
        <div class="card"><h3>${icon('eye')} Apariencia</h3>
          <div class="field" style="margin-top:12px"><label>Tema</label>
            <div class="segmented" id="set-theme">
              ${[['dark', 'Oscuro'], ['oled', 'Negro OLED']].map(([v, l]) =>
                `<button data-theme="${v}" class="${(s.theme || 'dark') === v ? 'active' : ''}">${l}</button>`).join('')}
            </div></div>
          <div class="field"><label>Color de acento</label>
            <div class="segmented" id="set-accent">
              ${[['blue', 'Azul lunar'], ['purple', 'Morado'], ['white', 'Blanco']].map(([v, l]) =>
                `<button data-accent="${v}" class="${(s.accent || 'blue') === v ? 'active' : ''}">${l}</button>`).join('')}
            </div></div>
          <div class="field"><label>Idioma</label>
            <select class="input" id="set-language">
              <option value="es" ${s.language !== 'en' ? 'selected' : ''}>Español</option>
              <option value="en" ${s.language === 'en' ? 'selected' : ''}>English</option>
            </select><div class="hint">En esta fase la interfaz se muestra en español; la preferencia queda guardada.</div></div>
          ${switchRow('animations', 'Animaciones', 'Transiciones suaves estilo Apple. Se respeta «reducir movimiento» del sistema.')}
        </div>
      </div>
      <div>
        <div class="card" style="margin-bottom:16px"><h3>${icon('key')} Cuenta Microsoft</h3>
          <p class="hint" style="margin:8px 0 12px">El login oficial exige una app de Azure propia aprobada por Mojang.
            Nunca uses el Client ID de otro launcher: es contra las normas de Microsoft.</p>
          <div class="field"><label>Client ID de Azure (Application ID)</label>
            <input class="input" id="set-clientid" value="${esc(s.msClientId || '')}"
              placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" spellcheck="false">
            <div class="hint">Se crea gratis en portal.azure.com → Microsoft Entra ID → Registros de aplicaciones
              (cuentas personales, flujos de cliente público activados) y luego se pide la aprobación de Mojang.</div></div>
          <div class="row">
            <button class="btn btn-ghost btn-sm" id="set-azure-link">${icon('external')}Crear app en Azure</button>
            <button class="btn btn-ghost btn-sm" id="set-mojang-link">${icon('external')}Pedir aprobación a Mojang</button>
          </div>
        </div>
        <div class="card" style="margin-bottom:16px"><h3>${icon('library')} Moon Library</h3>
          <p class="hint" style="margin:8px 0 12px">Modrinth no necesita clave. CurseForge sí: una API key gratuita de tu cuenta de desarrollador.
            La clave se guarda solo en tu PC y nunca se muestra de vuelta.</p>
          <div class="field"><label>API key de CurseForge ${s.curseforgeApiKeySet ? '<span class="badge ok">Guardada</span>' : '<span class="badge warn">Sin clave</span>'}</label>
            <input class="input" id="set-cfkey" type="password" placeholder="${s.curseforgeApiKeySet ? '•••••••• (pega otra para cambiarla)' : 'Pega tu API key'}" spellcheck="false"></div>
          <div class="row">
            <button class="btn btn-primary btn-sm" id="set-cf-save">${icon('check')}Guardar clave</button>
            ${s.curseforgeApiKeySet ? '<button class="btn btn-danger btn-sm" id="set-cf-clear">Borrar clave</button>' : ''}
            <button class="btn btn-ghost btn-sm" id="set-cf-link">${icon('external')}Conseguir clave gratis</button>
          </div>
        </div>
        <div class="card"><h3>${icon('gear')} Juego y Java</h3>
          <div class="field" style="margin-top:12px"><label>Carpeta de datos</label>
            <div class="row"><input class="input" id="set-gamedir" value="${esc(s.gameDir || '')}" placeholder="Por defecto (%APPDATA%\\MoonClient)" spellcheck="false">
            <button class="btn btn-ghost" id="set-gamedir-pick">${icon('folder')}Elegir</button></div></div>
          <div class="field"><label>Java</label>
            <select class="input" id="set-java"><option value="">Automático (runtime oficial de Mojang)</option>
              ${s.javaPath ? `<option value="${esc(s.javaPath)}" selected>${esc(s.javaPath)}</option>` : ''}</select>
            <div class="hint" id="set-java-hint">MoonClient detecta tu Java y, si falta, descarga el runtime oficial que pide cada versión.</div></div>
          <div class="row" style="margin-bottom:15px">
            <button class="btn btn-ghost btn-sm" id="set-java-detect">${icon('search')}Detectar Java instalado</button>
            <button class="btn btn-ghost btn-sm" id="set-java-ensure">${icon('download')}Descargar Java oficial para mi instancia</button>
          </div>
          <div class="row">
            <div class="field"><label>Ancho</label><input class="input" id="set-res-w" type="number" min="640" max="7680" value="${res.w || 1280}"></div>
            <div class="field"><label>Alto</label><input class="input" id="set-res-h" type="number" min="480" max="4320" value="${res.h || 720}"></div>
          </div>
          <div class="setting-row"><div class="grow"><div class="name">Pantalla completa</div>
            <div class="desc">Arrancar Minecraft a pantalla completa.</div></div>
            <button class="switch" role="switch" aria-checked="${!!res.fullscreen}" id="set-fullscreen" aria-label="Pantalla completa"></button></div>
          <div class="field" style="margin-top:14px"><label>Argumentos JVM extra</label>
            <textarea class="input" id="set-jvm" placeholder="-XX:+UseG1GC (déjalo vacío si no sabes qué es)">${esc(s.jvmArgs || '')}</textarea></div>
          ${switchRow('autoUpdate', 'Actualizar automáticamente', 'Comprueba al abrir y cada 4 horas, descarga la nueva versión en segundo plano y la aplica al reiniciar o al cerrar, como Discord. Sin descargar instaladores a mano.')}
          <div class="row" style="margin-top:13px">
            <button class="btn btn-primary btn-sm" id="set-check-update">${icon('refresh')}Buscar actualizaciones</button>
            ${state.info && state.info.updateStatus && ['actualizacion-disponible', 'lista', 'error-instalacion'].includes(state.info.updateStatus.state)
              ? `<button class="btn btn-ghost btn-sm" id="set-install-update">${icon('refresh')}${state.info.updateStatus.state === 'error-instalacion' ? 'Reintentar actualización' : state.info.updateStatus.state === 'lista' ? 'Reiniciar y actualizar' : 'Descargar y actualizar a ' + esc(state.info.updateStatus.latestVersion)}</button>` : ''}
            ${state.info && state.info.updateStatus && state.info.updateStatus.state === 'error-instalacion'
              ? `<button class="btn btn-ghost btn-sm" id="set-open-update-folder">${icon('download')}Abrir carpeta de la actualización</button>` : ''}
          </div>
          <p class="hint" style="margin-top:12px">Versión instalada: ${esc((state.info && state.info.version) || '?')}<br>
            Estado de actualización: ${esc(updateStatusText(state.info && state.info.updateStatus))}<br>
            ${esc(updateLastCheckText(state.info && state.info.updateStatus))}
            ${state.info && state.info.updateStatus && state.info.updateStatus.notes
              ? `<details style="margin-top:8px"><summary>Notas de la última versión</summary><pre class="update-notes">${esc(state.info.updateStatus.notes)}</pre></details>` : ''}
            ${state.info && state.info.dataDir ? '<br>Datos en: ' + esc(state.info.dataDir) + ' (se conservan al actualizar)' : ''}</p>
        </div>
      </div>
    </div>`;
  const root = $('#section-settings');
  $$('#set-perf button', root).forEach((b) => b.addEventListener('click', () => {
    saveSettings({ perfMode: b.dataset.perf }, true);
    $$('#set-perf button', root).forEach((x) => x.classList.toggle('active', x === b));
    toast('Modo: ' + perfLabel(b.dataset.perf), 'ok');
  }));
  const ram = $('#set-ram', root);
  ram.addEventListener('input', () => { $('#set-ram-value', root).textContent = (ram.value / 1024).toFixed(1) + ' GB'; });
  ram.addEventListener('change', () => { saveSettings({ ramMb: Number(ram.value) }, true); refreshChrome(); });
  $$('[data-setting-switch]', root).forEach((b) => b.addEventListener('click', () => {
    const key = b.dataset.settingSwitch;
    const next = b.getAttribute('aria-checked') !== 'true';
    b.setAttribute('aria-checked', String(next));
    saveSettings({ [key]: next }, true);
  }));
  $$('#set-theme button', root).forEach((b) => b.addEventListener('click', () => {
    saveSettings({ theme: b.dataset.theme }, true);
    $$('#set-theme button', root).forEach((x) => x.classList.toggle('active', x === b));
  }));
  $$('#set-accent button', root).forEach((b) => b.addEventListener('click', () => {
    saveSettings({ accent: b.dataset.accent }, true);
    $$('#set-accent button', root).forEach((x) => x.classList.toggle('active', x === b));
  }));
  $('#set-language', root).addEventListener('change', (e) => {
    saveSettings({ language: e.target.value }, true);
    toast(e.target.value === 'en' ? 'Preferencia guardada. La interfaz seguirá en español en esta fase.' : 'Idioma: español', 'ok');
  });
  $('#set-clientid', root).addEventListener('change', (e) => {
    saveSettings({ msClientId: e.target.value.trim() }, true);
    toast(e.target.value.trim() ? 'Client ID guardado. Ya puedes iniciar sesión en Perfil.' : 'Client ID borrado', 'ok');
  });
  $('#set-azure-link', root).addEventListener('click', () => openExternal('https://portal.azure.com'));
  $('#set-mojang-link', root).addEventListener('click', () => openExternal('https://aka.ms/mce-reviewappid'));
  $('#set-cf-link', root).addEventListener('click', () => openExternal('https://console.curseforge.com'));
  $('#set-cf-save', root).addEventListener('click', async () => {
    const key = $('#set-cfkey', root).value.trim();
    if (!key) { toast('Pega primero tu API key de CurseForge', 'err'); return; }
    const r = await act(() => invoke('settings:set', { patch: { curseforgeApiKey: key } }), 'Clave de CurseForge guardada');
    if (r !== undefined) {
      state.settings.curseforgeApiKeySet = true;
      if (r && typeof r === 'object') state.settings = Object.assign({}, state.settings, r);
      renderSettings();
    }
  });
  const cfClear = $('#set-cf-clear', root);
  if (cfClear) cfClear.addEventListener('click', async () => {
    const r = await act(() => invoke('settings:set', { patch: { curseforgeApiKey: '' } }), 'Clave borrada');
    if (r !== undefined) { state.settings.curseforgeApiKeySet = false; renderSettings(); }
  });
  $('#set-gamedir', root).addEventListener('change', (e) => {
    saveSettings({ gameDir: e.target.value.trim() }, true);
    toast('Carpeta de datos actualizada (aplica al reiniciar MoonClient)', 'ok');
  });
  $('#set-gamedir-pick', root).addEventListener('click', async () => {
    const picked = await act(() => invoke('dialog:pickFolder'));
    const dir = typeof picked === 'string' ? picked : picked && (picked.filePath || picked.path);
    if (dir) { $('#set-gamedir', root).value = dir; saveSettings({ gameDir: dir }, true); }
  });
  $('#set-java', root).addEventListener('change', (e) => {
    saveSettings({ javaPath: e.target.value }, true);
    toast(e.target.value ? 'Java fijado a mano' : 'Java automático (runtime oficial)', 'ok');
  });
  $('#set-java-detect', root).addEventListener('click', async (e) => {
    e.target.disabled = true;
    const list = await act(() => invoke('java:list'));
    e.target.disabled = false;
    if (!Array.isArray(list)) return;
    state.javaList = list;
    const sel = $('#set-java', root);
    sel.innerHTML = '<option value="">Automático (runtime oficial de Mojang)</option>' + list.map((j) =>
      `<option value="${esc(j.path)}" ${state.settings.javaPath === j.path ? 'selected' : ''}>Java ${esc(j.version || '?')}${j.vendor ? ' · ' + esc(j.vendor) : ''} — ${esc(j.path)}</option>`).join('');
    $('#set-java-hint', root).textContent = list.length
      ? `Detectadas ${list.length} instalación(es) de Java en tu PC.`
      : 'No se ha detectado Java instalado: MoonClient descargará el runtime oficial de Mojang al jugar.';
    toast(list.length ? `${list.length} Java detectado(s)` : 'Sin Java detectado; se usará el oficial de Mojang', 'info');
  });
  $('#set-java-ensure', root).addEventListener('click', async (e) => {
    const inst = selectedInstance();
    if (!inst) { toast('Crea o selecciona una instancia primero', 'err'); goto('instances'); return; }
    e.target.disabled = true; e.target.innerHTML = '<span class="spinner"></span>Descargando Java oficial…';
    const r = await act(() => invoke('java:ensure', { mcVersion: inst.mcVersion }),
      'Java oficial listo para Minecraft ' + inst.mcVersion);
    e.target.disabled = false;
    e.target.innerHTML = icon('download') + 'Descargar Java oficial para mi instancia';
    if (r !== undefined) setProgress(null);
  });
  const saveRes = () => saveSettings({ resolution: {
    w: Number($('#set-res-w', root).value) || 1280,
    h: Number($('#set-res-h', root).value) || 720,
    fullscreen: $('#set-fullscreen', root).getAttribute('aria-checked') === 'true',
  } }, true);
  $('#set-res-w', root).addEventListener('change', saveRes);
  $('#set-res-h', root).addEventListener('change', saveRes);
  $('#set-fullscreen', root).addEventListener('click', (e) => {
    const b = e.currentTarget;
    b.setAttribute('aria-checked', String(b.getAttribute('aria-checked') !== 'true'));
    saveRes();
  });
  $('#set-jvm', root).addEventListener('change', (e) => {
    saveSettings({ jvmArgs: e.target.value.trim() }, true);
    toast('Argumentos JVM guardados', 'ok');
  });
  const checkBtn = $('#set-check-update', root);
  if (checkBtn) checkBtn.addEventListener('click', (e) => checkUpdatesManual(e.currentTarget));
  const installBtn = $('#set-install-update', root);
  if (installBtn) installBtn.addEventListener('click', async (e) => {
    restartAndUpdate(e.currentTarget);
  });
  const openFolderBtn = $('#set-open-update-folder', root);
  if (openFolderBtn) openFolderBtn.addEventListener('click', (e) => openUpdateFolder(e.currentTarget));
}

/* ---------- Logs ---------- */
function renderLogs() {
  $('#section-logs').innerHTML = `
    <div class="section-head"><div><h1>Logs</h1>
      <p class="subtitle">Lo que hace MoonClient y Minecraft, en directo. Si algo falla, esto es lo que hay que mirar (y compartir, sin claves: nunca salen aquí).</p></div>
      <div class="row" style="flex:none">
        <button class="btn btn-ghost" id="logs-copy">${icon('copy')}Copiar</button>
        <button class="btn btn-ghost" id="logs-clear">${icon('trash')}Limpiar</button>
      </div></div>
    <div class="log-box" id="log-box"></div>`;
  renderLogBox();
  $('#logs-clear').addEventListener('click', () => { state.logs = []; renderLogBox(); });
  $('#logs-copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(state.logs.map((l) => l.line).join('\n'));
      toast('Logs copiados', 'ok');
    } catch (e) { toast('No se pudieron copiar los logs', 'err'); }
  });
}
function renderLogBox() {
  const box = $('#log-box'); if (!box) return;
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 90;
  box.innerHTML = state.logs.length
    ? state.logs.map((l) => `<span class="${esc(l.cls)}">${esc(l.line)}</span>`).join('\n')
    : '<span class="log-sys">Sin actividad todavía. Al jugar o descargar algo, saldrá aquí.</span>';
  if (nearBottom) box.scrollTop = box.scrollHeight;
}

/* ---------- Eventos del proceso principal ---------- */
function bindEvents() {
  if (!window.moon || typeof window.moon.on !== 'function') return;
  window.moon.on('game:progress', (p) => { state.busy = true; setProgress(p); refreshChrome(); });
  window.moon.on('library:progress', (p) => setProgress(p));
  window.moon.on('game:log', (p) => addLog(p && p.line != null ? p.line : p));
  window.moon.on('game:started', () => {
    state.playing = true; state.busy = false; setProgress(null); refreshChrome();
    addLog('Minecraft en marcha.', 'log-sys');
    if (state.section === 'home') renderHome();
  });
  window.moon.on('game:exit', (p) => {
    const code = p && p.code;
    state.playing = false; state.busy = false; setProgress(null); refreshChrome();
    addLog(`Minecraft se cerró${code != null ? ' (código ' + code + ')' : ''}.`, code ? 'log-err' : 'log-sys');
    toast(code ? `Minecraft se cerró con código ${code}. Mira los Logs.` : 'Minecraft cerrado', code ? 'err' : 'info');
    reloadInstances();
  });
  window.moon.on('auth:done', (p) => {
    state.login = null; state.loginError = null;
    toast('Sesión iniciada' + (p && p.name ? ' como ' + p.name : ''), 'ok');
    reloadAccounts();
  });
  window.moon.on('auth:error', (p) => {
    state.login = null;
    state.loginError = (p && (p.error || p.message)) || 'El login no se completó.';
    toast(state.loginError, 'err');
    if (state.section === 'profile') renderProfile();
  });
  window.moon.on('update:status', (p) => {
    if (state.info) state.info.updateStatus = p;
    if (p && p.state === 'error-instalacion') state.updateDismissed = null;
    addLog('Actualización: ' + updateStatusText(p), 'log-sys');
    showUpdateBanner(p);
    if (state.section === 'home') renderHome();
    if (state.section === 'settings' && p && p.state !== 'descargando') renderSettings();
  });
  window.moon.on('update:progress', (p) => {
    if (!p) return;
    if (state.info && state.info.updateStatus) {
      state.info.updateStatus = { ...state.info.updateStatus, state: 'descargando', progress: p.percent || 0 };
      renderUpdateBadge(state.info.updateStatus);
    }
  });
  const badge = $('#update-badge');
  if (badge) badge.addEventListener('click', () => {
    const u = state.info && state.info.updateStatus;
    if (u && u.state === 'lista') restartAndUpdate(badge);
    else if (u && u.state === 'error-instalacion') { state.updateDismissed = null; showUpdateBanner(u); }
    else { state.updateDismissed = null; showUpdateBanner(u); }
  });
}

/* ---------- Arranque ---------- */
async function init() {
  const status = $('#splash-status'), bar = $('#splash-progress');
  const step = (pct, msg) => { bar.style.width = pct + '%'; status.textContent = msg; };
  bindEvents();
  $$('.nav-btn').forEach((b) => b.addEventListener('click', () => goto(b.dataset.section)));
  $('#account-chip').addEventListener('click', () => goto('profile'));
  $('#play-btn').addEventListener('click', play);
  $('#stop-btn').addEventListener('click', async () => {
    const r = await act(() => invoke('game:stop'), 'Cerrando Minecraft…');
    if (r !== undefined) addLog('Parada pedida desde MoonClient.', 'log-sys');
  });
  const started = Date.now();
  try {
    step(25, 'Leyendo ajustes…');
    const [info, settings] = await Promise.all([
      invoke('app:info').catch(() => null),
      invoke('settings:get'),
    ]);
    state.info = info;
    state.settings = settings || {};
    applyVisualSettings();
    step(55, 'Cargando cuentas e instancias…');
    const [accounts, instances, gameStatus] = await Promise.all([
      invoke('accounts:list').catch(() => []),
      invoke('instances:list').catch(() => []),
      invoke('game:status').catch(() => null),
    ]);
    state.accounts = Array.isArray(accounts) ? accounts : [];
    state.instances = Array.isArray(instances) ? instances : [];
    if (!state.instances.find((i) => i.id === state.selectedId)) {
      state.selectedId = state.instances[0] ? state.instances[0].id : null;
    }
    if (gameStatus && (gameStatus.playing || gameStatus.running)) state.playing = true;
    step(100, 'Listo');
  } catch (e) {
    /* Sin conexión con el proceso principal: se muestra la interfaz con el
       error claro, nunca datos inventados. */
    step(100, e.message);
    toast(e.message, 'err');
    addLog(e.message, 'log-err');
  }
  const wait = Math.max(0, 650 - (Date.now() - started));
  setTimeout(() => {
    $('#splash').classList.add('gone');
    $('#app').classList.remove('hidden');
    refreshChrome();
    goto('home');
    if (state.info) showUpdateBanner(state.info.updateStatus);
    setTimeout(() => $('#splash').remove(), 700);
  }, wait);
}
document.addEventListener('error', (e) => {
  const t = e.target;
  if (t && t.tagName === 'IMG') {
    if (t.classList.contains('mod-icon')) t.outerHTML = '<div class="mod-icon mod-icon-fallback">' + icon('library') + '</div>';
    else t.remove();
  }
}, true);
document.addEventListener('DOMContentLoaded', init);
