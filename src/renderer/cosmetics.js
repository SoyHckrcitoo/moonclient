'use strict';
/* Moon Cosmetics — TODO gratis, cero pagos.
   Catálogo virtual de 35.000 cosméticos (2.500 por tipo, 14 tipos con
   memes y animaciones de muerte/kill), paginado desde el proceso principal
   para no colgar la interfaz. Sin creación por IA: galería local con
   importados y editor manual. Visor 3D propio en canvas con la skin real. */

const COS_CATEGORIES = [
  ['aura', 'Auras'], ['capa', 'Capas'], ['alas', 'Alas'], ['sombrero', 'Sombreros'],
  ['mascara', 'Máscaras'], ['mochila', 'Mochilas'], ['accesorio', 'Accesorios flotantes'],
  ['mascota', 'Mascotas'], ['efecto', 'Efectos'], ['emote', 'Emotes'], ['badge', 'Badges'],
  ['muerte', 'Animaciones de muerte'], ['kill', 'Efectos de kill'], ['meme', 'Memes'],
];
const cos = {
  tab: 'catalog', loaded: false, loading: false, error: null,
  catalog: [], catalogTotal: 35000, page: 0, pageSize: 48,
  inventory: { unlocked: [], equipped: {}, favorites: [], presets: [], history: [] },
  badges: null, gallery: null,
  filters: { query: '', category: '', rarity: '', favorites: false },
  previewId: null, editingId: null,
  options: { color: '#7cc4ff', intensity: 70, scale: 1, rotation: 0, positionX: 0, positionY: 0, speed: 1, opacity: 100 },
};
const normTxt = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const asArray = (d, key) => Array.isArray(d) ? d : (d && Array.isArray(d[key]) ? d[key] : []);
function rarityClass(r) {
  const n = normTxt(r);
  if (n.includes('mitic') || n.includes('mythic')) return 'rarity-mitico';
  if (n.includes('legend')) return 'rarity-legendario';
  if (n.includes('epic')) return 'rarity-epico';
  if (n.includes('rar')) return 'rarity-raro';
  return 'rarity-comun';
}
function cosSlot(item) { return item.slot || item.category || 'otro'; }
function cosType(item) {
  const cat = normTxt(item && item.category);
  if (COS_CATEGORIES.some(([v]) => v === cat)) return cat;
  const t = normTxt([item && item.slot, item && item.category, item && item.type, item && item.name].join(' '));
  if (/capa|cape/.test(t)) return 'capa';
  if (/ala|wing/.test(t)) return 'alas';
  if (/sombrero|gorro|corona|hat|crown|casco|cuernos/.test(t)) return 'sombrero';
  if (/aura|halo/.test(t)) return 'aura';
  if (/mascota|pet|compan/.test(t)) return 'mascota';
  if (/estela|trail|particula/.test(t)) return 'estela';
  if (/bufanda|scarf/.test(t)) return 'bufanda';
  if (/gafa|glasses|lentes/.test(t)) return 'gafas';
  if (/emote|baile|gesto/.test(t)) return 'emote';
  if (/muerte|death/.test(t)) return 'muerte';
  if (/kill/.test(t)) return 'kill';
  if (/meme/.test(t)) return 'meme';
  if (/efecto|effect/.test(t)) return 'efecto';
  if (/mascara|mask/.test(t)) return 'mascara';
  if (/mochila|backpack/.test(t)) return 'mochila';
  if (/accesorio|accessory|orbe/.test(t)) return 'accesorio';
  if (/badge|insignia/.test(t)) return 'badge';
  return 'otro';
}
function equippedMap() {
  const eq = (cos.inventory && cos.inventory.equipped) || {};
  const out = {};
  Object.keys(eq).forEach((slot) => {
    const v = eq[slot];
    out[slot] = typeof v === 'string' ? v : (v && (v.id || v.itemId));
  });
  return out;
}
const isEquipped = (id) => Object.values(equippedMap()).includes(id);
const isFavorite = (id) => (cos.inventory.favorites || []).includes(id);
function isLocked(item) {
  const unlocked = cos.inventory.unlocked || [];
  if (!unlocked.length || unlocked.includes(item.id)) return false;
  if (!item.unlock || /gratis|free|todos/i.test(String(item.unlock))) return false;
  return true;
}
function findCosItem(id) {
  return cos.catalog.find((i) => i.id === id)
    || asArray(cos.gallery, 'items').find((i) => i.id === id)
    || null;
}
function itemColor(item) {
  if (cos.editingId && item && item.id === cos.editingId) return cos.options.color;
  const c = item && (item.color || (Array.isArray(item.colors) && item.colors[0]));
  return /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#7cc4ff';
}

async function loadCosmetics(force) {
  if (cos.loading) return;
  if (cos.loaded && !force) return;
  cos.loading = true; cos.error = null;
  try {
    const [catalog, inventory] = await Promise.all([
      invoke('cosmetics:catalog', {
        category: cos.filters.category, rarity: cos.filters.rarity,
        query: cos.filters.query, favoritesOnly: cos.filters.favorites,
        offset: cos.page * cos.pageSize, limit: cos.pageSize,
      }),
      invoke('cosmetics:inventory'),
    ]);
    cos.catalog = asArray(catalog, 'items');
    cos.catalogTotal = catalog && typeof catalog.total === 'number' ? catalog.total : cos.catalog.length;
    if (inventory && typeof inventory === 'object') {
      cos.inventory = Object.assign({ unlocked: [], equipped: {}, favorites: [], presets: [], history: [] }, inventory);
    }
    cos.loaded = true;
  } catch (e) {
    cos.error = e.message;
  }
  cos.loading = false;
  if (state.section === 'cosmetics') drawCosmetics();
}
function reloadCatalog(resetPage) {
  if (resetPage) cos.page = 0;
  cos.loaded = false;
  loadCosmetics(true);
}

function renderCosmetics() {
  const root = $('#section-cosmetics');
  root.innerHTML = `
    <div class="section-head"><div><h1>Moon Cosmetics</h1>
      <p class="subtitle">35.000 cosméticos: 2.500 de cada tipo, con memes y animaciones de muerte y kill. <strong>Todo gratis, para siempre:</strong>
      sin tienda, sin monedas y sin pagar por nada. Lo que equipes solo lo verán otros usuarios de MoonClient sincronizados, no todo Minecraft.</p></div>
      <span class="badge ok" style="font-size:13px;padding:7px 14px">${icon('check')} 100% gratis</span></div>
    <div class="cos-layout">
      <div class="card viewer-card">
        <div class="viewer-wrap">
          <canvas id="cos-viewer" aria-label="Vista previa 3D de tu personaje"></canvas>
          <div class="viewer-hint">Arrastra para girar · rueda para zoom</div>
        </div>
        <div id="viewer-caption" style="margin-top:12px"></div>
        <div class="viewer-tools">
          <button class="btn btn-ghost btn-sm" id="viewer-reset">${icon('refresh')}Centrar vista</button>
          <button class="btn btn-ghost btn-sm" id="viewer-spin">${icon('eye')}Giro automático</button>
        </div>
        <p class="hint" style="margin-top:11px;font-size:12px;color:var(--faint)">
          Tu skin real de SoyHckrcitoo con el cosmético en 3D; en juego lo renderiza el mod de MoonClient.</p>
      </div>
      <div>
        <div class="cos-tabs" role="tablist">
          ${[['catalog', 'sparkles', 'Catálogo'], ['equipped', 'check', 'Equipados y presets'],
             ['badges', 'eye', 'Badges'], ['gallery', 'library', 'Galería']]
            .map(([id, ic, label]) => `<button data-cos-tab="${id}" class="${cos.tab === id ? 'active' : ''}">${icon(ic)}${label}</button>`).join('')}
        </div>
        <div id="cos-body"></div>
      </div>
    </div>`;
  $$('[data-cos-tab]', root).forEach((b) => b.addEventListener('click', () => {
    cos.tab = b.dataset.cosTab;
    $$('[data-cos-tab]', root).forEach((x) => x.classList.toggle('active', x === b));
    drawCosmetics();
  }));
  $('#viewer-reset').addEventListener('click', () => { viewer.rotY = -0.5; viewer.rotX = 0.12; viewer.zoom = 1; });
  const spinBtn = $('#viewer-spin');
  const syncSpin = () => { spinBtn.innerHTML = icon('eye') + (viewer.autoSpin ? 'Parar giro' : 'Giro automático'); };
  spinBtn.addEventListener('click', () => { viewer.autoSpin = !viewer.autoSpin; syncSpin(); });
  syncSpin();
  startViewer();
  drawCosmetics();
  loadCosmetics(false);
}
function drawCosmetics() {
  const body = $('#cos-body'); if (!body) return;
  updateViewerCaption();
  if (cos.loading && !cos.loaded) {
    body.innerHTML = '<div class="loading-row"><span class="spinner"></span>Cargando el catálogo gratuito…</div>';
    return;
  }
  if (cos.error && !cos.loaded) {
    body.innerHTML = `<div class="empty"><strong>Moon Cosmetics no responde todavía</strong>${esc(cos.error)}
      <br><button class="btn btn-ghost btn-sm" id="cos-retry" style="margin-top:13px">${icon('refresh')}Reintentar</button></div>`;
    $('#cos-retry').addEventListener('click', () => loadCosmetics(true));
    return;
  }
  ({ catalog: drawCatalog, equipped: drawEquipped, badges: drawBadges,
     gallery: drawGallery }[cos.tab] || drawCatalog)(body);
}
function updateViewerCaption() {
  const cap = $('#viewer-caption'); if (!cap) return;
  const preview = cos.previewId ? findCosItem(cos.previewId) : null;
  const eq = equippedMap();
  const eqNames = Object.values(eq).map((id) => { const i = findCosItem(id); return i ? i.name : id; });
  cap.innerHTML = preview
    ? `<div style="font-weight:680">${esc(preview.name)} <span class="badge blue">Vista previa</span></div>
       <div style="color:var(--muted);font-size:12.5px">${esc(preview.category || '')} · ${esc(preview.rarity || 'Común')} · Gratis</div>`
    : `<div style="font-weight:680">${eqNames.length ? 'Llevas puesto' : 'Tu personaje'}</div>
       <div style="color:var(--muted);font-size:12.5px">${eqNames.length ? esc(eqNames.join(' · ')) : 'Pulsa un cosmético del catálogo para probártelo aquí.'}</div>`;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches && viewer.redraw) viewer.redraw();
}

/* ---------- Catálogo ---------- */
function drawCatalog(body) {
  const f = cos.filters;
  const rarities = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythic', 'Exclusive'];
  const pages = Math.max(1, Math.ceil(cos.catalogTotal / cos.pageSize));
  body.innerHTML = `
    <div class="lib-toolbar">
      <div class="search-box">${icon('search')}
        <input class="input" id="cos-query" placeholder="Buscar entre 35.000 cosméticos…" value="${esc(f.query)}" aria-label="Buscar cosméticos"></div>
      <button class="btn ${f.favorites ? 'btn-primary' : 'btn-ghost'}" id="cos-fav-filter">${icon('heart')}Favoritos</button>
      <button class="btn btn-ghost" id="cos-refresh" title="Recargar catálogo">${icon('refresh')}</button>
    </div>
    <div class="lib-filters">
      <select class="input" id="cos-category" aria-label="Tipo">
        <option value="">Todos los tipos (14)</option>
        ${COS_CATEGORIES.map(([v, l]) => `<option value="${v}" ${f.category === v ? 'selected' : ''}>${l} · 2.500</option>`).join('')}</select>
      <select class="input" id="cos-rarity" aria-label="Rareza">
        <option value="">Toda rareza</option>
        ${rarities.map((r) => `<option ${f.rarity === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select>
      <span class="badge ok" style="align-self:center">${cos.catalogTotal.toLocaleString('es')} cosméticos · todos gratis</span>
    </div>
    ${cos.catalog.length ? `<div class="cos-grid">${cos.catalog.map((i) => cosCardHtml(i)).join('')}</div>`
      : `<div class="empty"><strong>Nada con esos filtros</strong>Prueba con otra búsqueda o quita filtros.</div>`}
    <div class="row" style="justify-content:center;margin-top:18px;align-items:center">
      <button class="btn btn-ghost btn-sm" id="cos-prev" ${cos.page <= 0 ? 'disabled' : ''}>Anterior</button>
      <span style="color:var(--muted)">Página ${cos.page + 1} de ${pages.toLocaleString('es')}</span>
      <button class="btn btn-ghost btn-sm" id="cos-next" ${cos.page + 1 >= pages ? 'disabled' : ''}>Siguiente</button>
    </div>`;
  const query = $('#cos-query', body);
  let debounce = null;
  query.addEventListener('input', () => {
    cos.filters.query = query.value;
    clearTimeout(debounce);
    debounce = setTimeout(() => reloadCatalog(true), 350);
  });
  $('#cos-category', body).addEventListener('change', (e) => { cos.filters.category = e.target.value; reloadCatalog(true); });
  $('#cos-rarity', body).addEventListener('change', (e) => { cos.filters.rarity = e.target.value; reloadCatalog(true); });
  $('#cos-fav-filter', body).addEventListener('click', () => { cos.filters.favorites = !cos.filters.favorites; reloadCatalog(true); });
  $('#cos-refresh', body).addEventListener('click', () => reloadCatalog(false));
  const prev = $('#cos-prev', body), next = $('#cos-next', body);
  if (prev) prev.addEventListener('click', () => { cos.page = Math.max(0, cos.page - 1); reloadCatalog(false); });
  if (next) next.addEventListener('click', () => { cos.page += 1; reloadCatalog(false); });
  bindCosCards(body);
}
function cosCardHtml(item) {
  const equipped = isEquipped(item.id), locked = isLocked(item);
  const colors = Array.isArray(item.colors) ? item.colors.filter((c) => /^#[0-9a-f]{3,8}$/i.test(c)) : [];
  return `<div class="card cos-card ${equipped ? 'equipped' : ''} ${cos.previewId === item.id ? 'previewing' : ''}"
      data-cos-card="${esc(item.id)}" tabindex="0" role="button" aria-label="Ver ${esc(item.name)} en el visor">
    <div class="cos-icon"><canvas class="cos-thumb" data-cos-thumb="${esc(item.id)}" width="240" height="150" role="img" aria-label="Vista previa de ${esc(item.name)}"></canvas></div>
    <div class="cos-name">${esc(item.name)}</div>
    <div class="cos-desc">${esc(item.description || '')}</div>
    <div class="cos-meta">
      ${colors.map((c) => `<span class="swatch" style="background:${esc(c)}" title="${esc(c)}"></span>`).join('')}
      <span class="badge rarity ${rarityClass(item.rarity)}">${esc(item.rarity || 'Común')}</span>
      ${item.category ? `<span class="badge">${esc(item.category)}</span>` : ''}
      <span class="badge ok">Gratis</span>
    </div>
    ${locked ? `<p style="color:var(--warn);font-size:12.5px;margin-bottom:10px">Se desbloquea: ${esc(item.unlock)}</p>` : ''}
    <div class="cos-actions">
      ${equipped
        ? `<button class="btn btn-ghost btn-sm" data-cos-unequip="${esc(cosSlot(item))}">${icon('x')}Quitar</button>`
        : `<button class="btn btn-primary btn-sm" data-cos-equip="${esc(item.id)}" ${locked ? 'disabled' : ''}>${icon('check')}${locked ? 'Bloqueado' : 'Equipar gratis'}</button>`}
      <button class="fav-btn ${isFavorite(item.id) ? 'on' : ''}" data-cos-fav="${esc(item.id)}"
        title="${isFavorite(item.id) ? 'Quitar de favoritos' : 'Añadir a favoritos'}"
        aria-label="Favorito ${esc(item.name)}">${icon('heart')}</button>
    </div>
  </div>`;
}
function bindCosCards(body) {
  $$('[data-cos-thumb]', body).forEach((cv) => {
    const item = findCosItem(cv.dataset.cosThumb);
    if (item) drawCosThumb(cv, item);
  });
  $$('[data-cos-card]', body).forEach((card) => {
    const preview = () => {
      if (cos.previewId === card.dataset.cosCard) return;
      cos.previewId = card.dataset.cosCard;
      updateViewerCaption();
      $$('[data-cos-card]', body).forEach((c) => c.classList.toggle('previewing', c === card));
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) startViewer();
    };
    card.addEventListener('mouseenter', preview);
    card.addEventListener('focus', preview);
    card.addEventListener('click', (e) => { if (!e.target.closest('button')) preview(); });
    card.addEventListener('keydown', (e) => { if (e.key === 'Enter') preview(); });
  });
  $$('[data-cos-equip]', body).forEach((b) => b.addEventListener('click', () => equipCosmetic(b.dataset.cosEquip, b)));
  $$('[data-cos-unequip]', body).forEach((b) => b.addEventListener('click', () => unequipCosmetic(b.dataset.cosUnequip, b)));
  $$('[data-cos-fav]', body).forEach((b) => b.addEventListener('click', async () => {
    const id = b.dataset.cosFav;
    const r = await act(() => invoke('cosmetics:favorite', { itemId: id }));
    if (r === undefined) return;
    const favs = cos.inventory.favorites || (cos.inventory.favorites = []);
    const idx = favs.indexOf(id);
    if (idx >= 0) favs.splice(idx, 1); else favs.push(id);
    if (r && Array.isArray(r.favorites)) cos.inventory.favorites = r.favorites;
    drawCosmetics();
  }));
}
async function equipCosmetic(itemId, btn) {
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>Equipando…'; }
  const item = findCosItem(itemId);
  const r = await act(() => invoke('cosmetics:equip', { itemId }),
    item ? `«${item.name}» equipado` : 'Cosmético equipado');
  if (r !== undefined) {
    if (r && r.equipped) cos.inventory.equipped = r.equipped;
    else if (item) cos.inventory.equipped[cosSlot(item)] = itemId;
    cos.previewId = itemId;
    drawCosmetics();
  } else if (btn) { btn.disabled = false; btn.innerHTML = icon('check') + 'Equipar gratis'; }
}
async function unequipCosmetic(slot, btn) {
  if (btn) btn.disabled = true;
  const r = await act(() => invoke('cosmetics:unequip', { slot }), 'Cosmético quitado');
  if (r !== undefined) {
    if (r && r.equipped) cos.inventory.equipped = r.equipped;
    else delete cos.inventory.equipped[slot];
    drawCosmetics();
  } else if (btn) btn.disabled = false;
}

/* ---------- Equipados y presets ---------- */
function drawEquipped(body) {
  const eq = equippedMap();
  const slots = Object.keys(eq);
  const presets = cos.inventory.presets || [];
  body.innerHTML = `
    <div class="card" style="margin-bottom:16px"><h3>${icon('check')} Llevas puesto</h3>
      ${slots.length ? slots.map((slot) => {
        const item = findCosItem(eq[slot]);
        return `<div class="slot-row"><span class="slot-name">${esc(slot)}</span>
          <div style="flex:1;min-width:0"><strong>${esc(item ? item.name : eq[slot])}</strong>
          ${item ? `<span class="badge rarity ${rarityClass(item.rarity)}" style="margin-left:7px">${esc(item.rarity || 'Común')}</span>` : ''}</div>
          <button class="btn btn-ghost btn-sm" data-cos-unequip="${esc(slot)}">${icon('x')}Quitar</button></div>`;
      }).join('')
      : '<div class="empty"><strong>Nada equipado todavía</strong>Elige algo del catálogo: es gratis, todo.</div>'}
    </div>
    <div class="card"><h3>${icon('layers')} Presets</h3>
      <p class="hint" style="margin:6px 0 13px">Guarda tu combinación actual y cámbiala de un clic.</p>
      <div class="row" style="margin-bottom:14px">
        <input class="input" id="preset-name" placeholder="Nombre del preset (ej. PvP lunar)" maxlength="50">
        <button class="btn btn-primary" id="preset-save" ${slots.length ? '' : 'disabled'}>${icon('plus')}Guardar preset actual</button>
      </div>
      ${presets.length ? presets.map((p) => `
        <div class="slot-row"><div style="flex:1;min-width:0"><strong>${esc(p.name || p.id)}</strong>
          <div style="color:var(--faint);font-size:12px">${p.equipped ? esc(Object.values(p.equipped).map((id) => {
            const i = findCosItem(typeof id === 'string' ? id : id && id.id); return i ? i.name : id;
          }).join(' · ')) : ''}</div></div>
          <button class="btn btn-ghost btn-sm" data-preset-apply="${esc(p.id)}">${icon('check')}Aplicar</button>
          <button class="icon-btn danger" title="Borrar preset" data-preset-delete="${esc(p.id)}">${icon('trash')}</button>
        </div>`).join('')
      : '<p class="hint">Sin presets guardados.</p>'}
    </div>`;
  $$('[data-cos-unequip]', body).forEach((b) =>
    b.addEventListener('click', () => unequipCosmetic(b.dataset.cosUnequip, b)));
  const save = $('#preset-save', body);
  if (save) save.addEventListener('click', async () => {
    const name = $('#preset-name', body).value.trim();
    if (!name) { toast('Ponle un nombre al preset', 'err'); return; }
    const r = await act(() => invoke('cosmetics:presetSave', { name }), 'Preset guardado');
    if (r !== undefined) loadCosmetics(true);
  });
  $$('[data-preset-apply]', body).forEach((b) => b.addEventListener('click', async () => {
    const r = await act(() => invoke('cosmetics:presetApply', { id: b.dataset.presetApply }), 'Preset aplicado');
    if (r !== undefined) loadCosmetics(true);
  }));
  $$('[data-preset-delete]', body).forEach((b) => b.addEventListener('click', async () => {
    if (!await confirmModal('Borrar preset', 'Se borrará este preset. Tus cosméticos no se pierden.', 'Borrar')) return;
    const r = await act(() => invoke('cosmetics:presetDelete', { id: b.dataset.presetDelete }), 'Preset borrado');
    if (r !== undefined) loadCosmetics(true);
  }));
}

/* ---------- Badges ---------- */
async function drawBadges(body) {
  body.innerHTML = '<div class="loading-row"><span class="spinner"></span>Cargando badges…</div>';
  try {
    if (!cos.badges) cos.badges = await invoke('cosmetics:badges');
  } catch (e) {
    body.innerHTML = `<div class="empty"><strong>Badges no disponibles todavía</strong>${esc(e.message)}
      <br><button class="btn btn-ghost btn-sm" id="badges-retry" style="margin-top:13px">${icon('refresh')}Reintentar</button></div>`;
    $('#badges-retry', body).addEventListener('click', () => drawBadges(body));
    return;
  }
  if (state.section !== 'cosmetics' || cos.tab !== 'badges') return;
  const catalog = asArray(cos.badges, 'catalog').length ? asArray(cos.badges, 'catalog') : asArray(cos.badges, 'badges');
  const assignedRaw = (cos.badges && (cos.badges.assigned || cos.badges.owned)) || [];
  const assigned = assignedRaw.map((a) => typeof a === 'string' ? a : a && a.id);
  body.innerHTML = `
    <div class="notice info">${icon('eye')}<p>Los badges especiales los asigna el servidor o un admin de MoonClient.
      Desde el cliente no se pueden falsificar ni comprar: aquí solo se consultan.</p></div>
    ${catalog.length ? `<div class="cos-grid">${catalog.map((b) => `
      <div class="card cos-card ${assigned.includes(b.id) ? 'equipped' : ''}">
        <div class="cos-icon">${b.icon && /^(data:|https:)/.test(b.icon) ? `<img src="${esc(b.icon)}" alt="">` : icon('sparkles')}</div>
        <div class="cos-name">${esc(b.name || b.id)}</div>
        <div class="cos-desc">${esc(b.description || '')}</div>
        <div class="cos-meta">
          <span class="badge rarity ${rarityClass(b.rarity)}">${esc(b.rarity || 'Común')}</span>
          ${assigned.includes(b.id) ? '<span class="badge ok">Lo tienes</span>' : '<span class="badge">Sin asignar</span>'}
        </div>
        ${b.unlock ? `<p style="color:var(--muted);font-size:12.5px">Cómo se consigue: ${esc(b.unlock)}</p>` : ''}
      </div>`).join('')}</div>`
    : '<div class="empty"><strong>Sin badges en el catálogo</strong>Cuando existan, aparecerán aquí con cómo se consiguen.</div>'}`;
}

/* ---------- Galería local ---------- */
async function drawGallery(body) {
  body.innerHTML = '<div class="loading-row"><span class="spinner"></span>Cargando tu galería…</div>';
  try {
    if (!cos.gallery) cos.gallery = await invoke('cosmetics:gallery');
  } catch (e) {
    body.innerHTML = `<div class="empty"><strong>Galería no disponible todavía</strong>${esc(e.message)}
      <br><button class="btn btn-ghost btn-sm" id="gallery-retry" style="margin-top:13px">${icon('refresh')}Reintentar</button></div>`;
    $('#gallery-retry', body).addEventListener('click', () => { cos.gallery = null; drawGallery(body); });
    return;
  }
  if (state.section !== 'cosmetics' || cos.tab !== 'gallery') return;
  const items = asArray(cos.gallery, 'items');
  body.innerHTML = `
    <div class="notice info">${icon('library')}<p>Esta es tu galería <strong>local</strong>: los cosméticos que importes de amigos. Una galería pública necesita servidor y aún no existe; no te lo fingimos.</p>
      <button class="btn btn-ghost btn-sm" id="gallery-import">${icon('download')}Importar .mooncosmetic</button></div>
    ${items.length ? `<div class="cos-grid">${items.map((i) => `
      <div class="card cos-card ${isEquipped(i.id) ? 'equipped' : ''} ${cos.previewId === i.id ? 'previewing' : ''}"
          data-cos-card="${esc(i.id)}" tabindex="0" role="button">
        <div class="cos-icon"><canvas class="cos-thumb" data-cos-thumb="${esc(i.id)}" width="240" height="150" role="img" aria-label="Vista previa de ${esc(i.name || i.id)}"></canvas></div>
        <div class="cos-name">${esc(i.name || i.id)}</div>
        <div class="cos-desc">${esc(i.description || i.prompt || '')}</div>
        <div class="cos-meta"><span class="badge rarity ${rarityClass(i.rarity)}">${esc(i.rarity || 'Creación propia')}</span>
          <span class="badge">${esc(i.category || i.type || 'Cosmético')}</span><span class="badge ok">Gratis</span></div>
        <div class="cos-actions">
          ${isEquipped(i.id)
            ? `<button class="btn btn-ghost btn-sm" data-cos-unequip="${esc(cosSlot(i))}">${icon('x')}Quitar</button>`
            : `<button class="btn btn-primary btn-sm" data-cos-equip="${esc(i.id)}">${icon('check')}Equipar</button>`}
          <button class="icon-btn" title="Editar a mano" data-gallery-edit="${esc(i.id)}">${icon('sliders')}</button>
          <button class="icon-btn" title="Exportar .mooncosmetic" data-gallery-export="${esc(i.id)}">${icon('download')}</button>
        </div>
      </div>`).join('')}</div>`
    : `<div class="empty"><strong>Tu galería está vacía</strong>Importa un .mooncosmetic de un amigo o elige del catálogo de 35.000.</div>`}`;
  body.insertAdjacentHTML('afterbegin', editorHtml());
  bindEditor(body);
  $('#gallery-import', body).addEventListener('click', importCosmetic);
  bindCosCards(body);
  $$('[data-gallery-edit]', body).forEach((b) => b.addEventListener('click', () => {
    cos.editingId = b.dataset.galleryEdit;
    cos.previewId = cos.editingId;
    drawCosmetics();
  }));
  $$('[data-gallery-export]', body).forEach((b) => b.addEventListener('click', () => exportCosmetic(b.dataset.galleryExport)));
}
async function importCosmetic() {
  const picked = await act(() => invoke('dialog:pickFile', {
    filters: [{ name: 'Cosméticos MoonClient', extensions: ['mooncosmetic'] }],
  }));
  const filePath = typeof picked === 'string' ? picked : picked && (picked.filePath || picked.path);
  if (!filePath) return;
  const r = await act(() => invoke('cosmetics:import', { filePath }), 'Cosmético importado a tu galería');
  if (r !== undefined) { cos.gallery = null; loadCosmetics(true); }
}
async function exportCosmetic(itemId) {
  const item = findCosItem(itemId);
  const picked = await act(() => invoke('dialog:saveFile', {
    defaultName: ((item && item.name) || 'cosmetico').replace(/[^\w\- ]/g, '') + '.mooncosmetic',
  }));
  const filePath = typeof picked === 'string' ? picked : picked && (picked.filePath || picked.path);
  if (!filePath) return;
  await act(() => invoke('cosmetics:export', { itemId, filePath }), 'Cosmético exportado. Compártelo gratis con quien quieras');
}

/* ---------- Editor manual (sin IA) ---------- */
function optionsHtml(prefix) {
  const o = cos.options;
  const slider = (key, label, min, max, step) => `
    <div class="field"><label>${label} · <span data-opt-val="${key}">${o[key]}</span></label>
      <input type="range" min="${min}" max="${max}" step="${step}" value="${o[key]}" data-cos-opt="${key}"></div>`;
  return `<div class="ai-options">
    <div class="field"><label>Color principal</label>
      <input type="color" value="${o.color}" data-cos-opt="color"></div>
    ${slider('intensity', 'Intensidad', 0, 100, 5)}
    ${slider('scale', 'Escala', 0.5, 2, 0.1)}
    ${slider('rotation', 'Rotación °', -180, 180, 5)}
    ${slider('positionX', 'Posición X', -50, 50, 2)}
    ${slider('positionY', 'Posición Y', -50, 50, 2)}
    ${slider('speed', 'Velocidad', 0, 3, 0.25)}
    ${slider('opacity', 'Transparencia %', 10, 100, 5)}
  </div>`;
}
function bindOptions(body) {
  $$('[data-cos-opt]', body).forEach((input) => {
    input.addEventListener('input', () => {
      const key = input.dataset.cosOpt;
      cos.options[key] = input.type === 'color' ? input.value : Number(input.value);
      const val = $(`[data-opt-val="${key}"]`, body);
      if (val) val.textContent = input.value;
      /* La vista previa del visor usa estas opciones en directo. */
    });
  });
}
function editorHtml() {
  const editing = cos.editingId ? findCosItem(cos.editingId) : null;
  if (!editing) return '';
  return `<div class="card" style="margin-bottom:16px">
    <h3>${icon('sliders')} Editor manual · ${esc(editing.name)}</h3>
    <p class="hint" style="margin:6px 0 13px">Ajusta color e intensidad a mano; la textura se regenera en tu PC al guardar.</p>
    ${optionsHtml()}
    <div class="row" style="margin-top:6px">
      <button class="btn btn-primary" id="cos-edit-save">${icon('check')}Guardar cambios</button>
      <button class="btn btn-ghost" id="cos-edit-cancel">Dejar de editar</button>
    </div></div>`;
}
function bindEditor(body) {
  bindOptions(body);
  const save = $('#cos-edit-save', body);
  if (save) save.addEventListener('click', async () => {
    save.disabled = true;
    const r = await act(() => invoke('cosmetics:editOptions', {
      itemId: cos.editingId,
      options: { colors: [cos.options.color], intensity: cos.options.intensity / 70, scale: cos.options.scale },
    }), 'Cambios guardados');
    if (r !== undefined) { cos.gallery = null; drawGallery(body); }
    else save.disabled = false;
  });
  const cancel = $('#cos-edit-cancel', body);
  if (cancel) cancel.addEventListener('click', () => { cos.editingId = null; drawCosmetics(); });
}

/* ---------- Visor 3D propio: skin REAL de SoyHckrcitoo ----------
   Personaje Minecraft clásico (cabeza 8³, torso 8×12×4, brazos/piernas
   4×12×4 + capas overlay) texturizado con su PNG 64×64 tal cual: pelo
   negro y cuernos morados vienen pintados en la textura, no se añade
   nada por código. Cada cara es un quad texturizado partido en dos
   triángulos con transform afín y clip, sin suavizado (píxel duro) y
   sombreado por cara con variantes pre-sombreadas de la skin.
   La skin va incrustada como data URI (706 bytes) para que nunca haya
   rutas rotas; el mismo PNG está como asset en assets/. */
const SKIN_DATA_URI = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAMAAACdt4HsAAAAV1BMVEUAAAAAAAADAwMJCQkKAQ8LCwsNDQ0PDw8WACkYASMcHBwmADhGBmVMCG5sU0OXl5eYfm2bdHSdEOGkEOumCvGppKKtCvuuloaxsbGyhmizhGK5ubnAnIOvCmL9AAAAAXRSTlMAQObYZgAAAhlJREFUWMPdlolygyAQhgnLEUps0kut5f2fswuC2RjwTNuZ/jMJAu7HzyUwFgUAUkJQSNlYvihTfK2XSmsVERkA1jOG9WUANiyFMEUAXP+zklIpjDepG2ytfA8wHgGua5oNAGzUG7DQeMAF1gOk8gbsBQFdc3ne4AC8gerSO8gAvMF8oJRVVVcR8Fqd0AhZD/3A1wnwTtdE+Ek0D1WNBGHs6e3tZMNQ9uUhDYCaWW2sT0N/+3L/BwrHX6oqOQjxRkEsxzRatUJjfcykcgVMav+ixlUEPjKEG4H5WJ7CrfYAY+3d/CcA56bX0Ygx4IDrTIdBMJIdR4OIVp1zAJy70DxmlJCxCxqGherngTEj7+cfB+uAgObTuc8GAUchxHUQowOiY2YawRFhvJjY1jlxVNu2Z5qnouW+iX2Abhng46MA6PYC7rrA83KOT2sOMKsBcPC6lqdHa1cBiGJ8XdtdgN0O1o7BbwC+RroFtO0s4CWoD/ZPA6DtdQ7ChyUOXqiDpQA30uMABHRme/QPAJt1uy4Z30whyQ865emZVMQtMGRWk/8e8Bi17ewr9DNCNvP9blzS3tcWkw91kBUN9ktmnM9+RNYBOgrgWwDdToCbdrD0uJ/dbJsAZJ8O94TSMbV0cxWPupuGMlHLABPN/hVgYgyK94LS9+AJxckZO1wIwvUg3gsoLe3C8a5M+eK9oPRdGAOyx/oaB3P3gm+Xc0Go8lYoRAAAAABJRU5ErkJggg==';
const SKIN_SHADES = [1.14, 1, 0.84, 0.7, 0.6, 0.44]; /* arriba, frente, der, izq, espalda, abajo */
let skinImg = null, skinVariants = null;
const skinWaiters = [];
const pendingThumbs = [];
function ensureSkin(cb) {
  if (skinVariants) { if (cb) cb(); return; }
  if (cb) skinWaiters.push(cb);
  if (skinImg) return;
  skinImg = new Image();
  skinImg.onload = () => {
    skinVariants = SKIN_SHADES.map((f) => {
      const c = document.createElement('canvas'); c.width = 64; c.height = 64;
      const g = c.getContext('2d');
      g.drawImage(skinImg, 0, 0);
      if (f !== 1) {
        const data = g.getImageData(0, 0, 64, 64), px = data.data;
        for (let i = 0; i < px.length; i += 4) {
          px[i] = Math.min(255, px[i] * f);
          px[i + 1] = Math.min(255, px[i + 1] * f);
          px[i + 2] = Math.min(255, px[i + 2] * f);
        }
        g.putImageData(data, 0, 0);
      }
      return c;
    });
    skinWaiters.splice(0).forEach((fn) => { try { fn(); } catch (e) { /* noop */ } });
    for (let i = pendingThumbs.length - 1; i >= 0; i--) {
      const p = pendingThumbs[i];
      if (p.canvas.isConnected) drawCosThumb(p.canvas, p.item);
      pendingThumbs.splice(i, 1);
    }
    if (viewer.redraw) viewer.redraw();
  };
  skinImg.src = SKIN_DATA_URI;
}

/* ---------- Color y rareza ---------- */
function parseColor(c) {
  const s = String(c || '').trim();
  let m = s.match(/^#([0-9a-f]{6})$/i);
  if (m) { const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  m = s.match(/^#([0-9a-f]{3})$/i);
  if (m) return m[1].split('').map((ch) => parseInt(ch + ch, 16));
  m = s.match(/rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
  if (m) return [+m[1], +m[2], +m[3]];
  return [124, 196, 255];
}
const rgbaOf = (c, a) => { const [r, g, b] = parseColor(c); return `rgba(${r},${g},${b},${a})`; };
function mixColor(a, b, f, alpha) {
  const A = parseColor(a), B = parseColor(b);
  const v = A.map((x, i) => Math.round(x + (B[i] - x) * f));
  return alpha == null ? `rgb(${v[0]},${v[1]},${v[2]})` : `rgba(${v[0]},${v[1]},${v[2]},${alpha})`;
}
const hslColor = (h, s, l, a) => `hsla(${((h % 360) + 360) % 360},${s}%,${l}%,${a == null ? 1 : a})`;
const RARITY_TIERS = [
  [/exclusive|exclusiv/, 6, '#ffe45e'], [/mythic|mitic/, 5, '#ff5d8f'],
  [/legend/, 4, '#ffb84d'], [/epic|epico/, 3, '#9d7bff'],
  [/rare|raro/, 2, '#4db2ff'], [/uncommon|poco/, 1, '#5fd68a'],
];
function rarityTier(item) {
  const n = normTxt(item && item.rarity);
  for (const [re, tier] of RARITY_TIERS) if (re.test(n)) return tier;
  return 0;
}
function itemPalette(item, t) {
  const tier = rarityTier(item);
  const base = (RARITY_TIERS.find(([, tr]) => tr === tier) || [null, 0, '#b8c0cc'])[2];
  let rarity = base;
  if (tier === 6) rarity = hslColor(t * 70 - 53, 100, 68); /* dorado en estático, arcoíris al animar */               /* arcoíris animado */
  else if (tier === 5) rarity = mixColor('#ff5d8f', '#9d7bff', 0.5 + 0.5 * Math.sin(t * 2.2));
  else if (tier === 4) rarity = mixColor('#ffb84d', '#ffe45e', 0.5 + 0.5 * Math.sin(t * 2.6));
  const colors = (Array.isArray(item && item.colors) ? item.colors : [])
    .filter((c) => /^#[0-9a-f]{6}$/i.test(c || ''));
  const editing = item && (cos.editingId === item.id || cos.previewId === item.id);
  const c0 = editing && cos.editingId === item.id ? cos.options.color : (colors[0] || itemColor(item));
  const c1 = colors[1] || mixColor(c0, '#ffffff', 0.55);
  const c2 = colors[2] || rarity;
  return {
    tier, rarity, c0, c1, c2,
    glow: 0.35 + tier * 0.16,                    /* Common sobrio → Exclusive espectacular */
    mul: 0.55 + tier * 0.24,                     /* densidad de partículas */
  };
}
const hash01 = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/* ---------- Dibujo 2D premium compartido (visor y miniaturas) ---------- */
function glowDot(ctx, x, y, r, color, alpha, lowEnd) {
  if (alpha <= 0 || r <= 0) return;
  if (!lowEnd) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2);
    g.addColorStop(0, rgbaOf(color, alpha * 0.85));
    g.addColorStop(0.35, rgbaOf(color, alpha * 0.32));
    g.addColorStop(1, rgbaOf(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r * 3.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.fillStyle = mixColor(color, '#ffffff', 0.45);
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
}
function sparkle(ctx, x, y, r, color, alpha, rot, lowEnd) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot || 0);
  ctx.globalAlpha = Math.min(1, alpha);
  if (!lowEnd) { ctx.shadowColor = color; ctx.shadowBlur = r * 1.6; }
  ctx.fillStyle = mixColor(color, '#ffffff', 0.35);
  ctx.beginPath();
  ctx.moveTo(0, -r); ctx.quadraticCurveTo(r * 0.16, -r * 0.16, r, 0);
  ctx.quadraticCurveTo(r * 0.16, r * 0.16, 0, r);
  ctx.quadraticCurveTo(-r * 0.16, r * 0.16, -r, 0);
  ctx.quadraticCurveTo(-r * 0.16, -r * 0.16, 0, -r);
  ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;
}
function drawShield(ctx, x, y, s, pal, t, lowEnd) {
  ctx.save();
  ctx.translate(x, y);
  if (!lowEnd) { ctx.shadowColor = pal.rarity; ctx.shadowBlur = 18 * pal.glow; }
  const g = ctx.createLinearGradient(0, -s, 0, s);
  g.addColorStop(0, mixColor(pal.c0, '#ffffff', 0.45));
  g.addColorStop(0.5, pal.c0);
  g.addColorStop(1, mixColor(pal.c0, '#000000', 0.35));
  ctx.fillStyle = g;
  ctx.strokeStyle = pal.rarity; ctx.lineWidth = Math.max(1.6, s * 0.09);
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.quadraticCurveTo(s * 0.85, -s * 0.82, s * 0.8, -s * 0.1);
  ctx.quadraticCurveTo(s * 0.75, s * 0.55, 0, s);
  ctx.quadraticCurveTo(-s * 0.75, s * 0.55, -s * 0.8, -s * 0.1);
  ctx.quadraticCurveTo(-s * 0.85, -s * 0.82, 0, -s);
  ctx.fill(); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = mixColor(pal.rarity, '#ffffff', 0.25);
  ctx.font = `700 ${s * 0.95}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('★', 0, -s * 0.08);
  /* Destello que barre el escudo */
  const sweep = ((t * 0.45) % 1.6) - 0.3;
  if (sweep > 0 && sweep < 1) {
    ctx.save();
    ctx.clip();
    ctx.globalAlpha = 0.35 * Math.sin(sweep * Math.PI);
    ctx.fillStyle = '#ffffff';
    ctx.translate(-s + sweep * 2 * s, 0); ctx.rotate(0.5);
    ctx.fillRect(-s * 0.16, -s * 1.4, s * 0.32, s * 2.8);
    ctx.restore();
  }
  ctx.restore();
  sparkle(ctx, x + s * 0.75, y - s * 0.8, s * 0.34, pal.rarity, 0.55 + 0.45 * Math.sin(t * 5), t, lowEnd);
  sparkle(ctx, x - s * 0.8, y + s * 0.35, s * 0.24, pal.c1, 0.5 + 0.4 * Math.sin(t * 5 + 2), -t, lowEnd);
}
function drawGhost(ctx, x, y, s, color, alpha, t, lowEnd) {
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  if (!lowEnd) { ctx.shadowColor = color; ctx.shadowBlur = 22; }
  const g = ctx.createLinearGradient(0, y - s, 0, y + s);
  g.addColorStop(0, 'rgba(248,251,255,.96)');
  g.addColorStop(1, rgbaOf(color, 0.55));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y - s * 0.25, s * 0.72, Math.PI, 0);
  ctx.lineTo(x + s * 0.72, y + s * 0.75);
  for (let i = 0; i < 4; i++) {
    const x0 = x + s * 0.72 - i * s * 0.36;
    ctx.quadraticCurveTo(x0 - s * 0.18, y + s * (0.45 + 0.22 * Math.sin(t * 6 + i * 1.6)), x0 - s * 0.36, y + s * 0.75);
  }
  ctx.closePath(); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#141a2e';
  ctx.beginPath(); ctx.ellipse(x - s * 0.27, y - s * 0.32, s * 0.11, s * 0.17, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x + s * 0.27, y - s * 0.32, s * 0.11, s * 0.17, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x, y + s * 0.08, s * 0.13, s * 0.17, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = rgbaOf(color, 0.9); ctx.lineWidth = Math.max(1.6, s * 0.07);
  ctx.beginPath(); ctx.ellipse(x, y - s * 1.08, s * 0.42, s * 0.13, -0.12, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
  ctx.globalAlpha = 1;
}
function drawBubble(ctx, cx, topY, text, pal, t, lowEnd, maxW) {
  ctx.save();
  ctx.font = '700 14px system-ui, sans-serif';
  const label = String(text || '').slice(0, 42);
  const tw = Math.min(maxW || 260, ctx.measureText(label).width + 34);
  const th = 38, x = cx - tw / 2, y = topY;
  if (!lowEnd) { ctx.shadowColor = pal.rarity; ctx.shadowBlur = 16 * pal.glow; }
  const g = ctx.createLinearGradient(x, y, x, y + th);
  g.addColorStop(0, '#ffffff'); g.addColorStop(1, mixColor('#ffffff', pal.c0, 0.22));
  ctx.fillStyle = g;
  ctx.strokeStyle = pal.rarity; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.roundRect(x, y, tw, th, 16); ctx.fill(); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.moveTo(cx - 9, y + th - 2); ctx.lineTo(cx + 2, y + th + 15); ctx.lineTo(cx + 13, y + th - 2);
  ctx.closePath(); ctx.fillStyle = mixColor('#ffffff', pal.c0, 0.18); ctx.fill();
  ctx.strokeStyle = pal.rarity;
  ctx.beginPath(); ctx.moveTo(cx - 9, y + th - 2); ctx.lineTo(cx + 2, y + th + 15); ctx.lineTo(cx + 13, y + th - 2); ctx.stroke();
  ctx.fillStyle = '#141a2e'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, y + th / 2 + 1, tw - 22);
  ctx.restore();
  sparkle(ctx, x + 6, y + 4, 7, pal.rarity, 0.6 + 0.4 * Math.sin(t * 6), t, lowEnd);
  sparkle(ctx, x + tw - 6, y + th - 4, 6, pal.c1, 0.6 + 0.4 * Math.sin(t * 6 + 2), -t, lowEnd);
}
function drawBanner(ctx, w, text, color, lowEnd) {
  ctx.save();
  ctx.font = '800 15px system-ui, sans-serif';
  const label = String(text || '').slice(0, 46);
  const tw = Math.min(w - 24, ctx.measureText(label).width + 36);
  const x = w / 2 - tw / 2, y = 14;
  if (!lowEnd) { ctx.shadowColor = color; ctx.shadowBlur = 14; }
  ctx.fillStyle = 'rgba(5,7,16,.85)';
  ctx.strokeStyle = color; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.roundRect(x, y, tw, 36, 18); ctx.fill(); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#eef4ff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, w / 2, y + 19, tw - 20);
  ctx.restore();
}
function drawLightning(ctx, x, yTop, yBot, color, t, lowEnd) {
  const seed = Math.floor(t * 9);
  const pts = [];
  const segs = 7;
  for (let i = 0; i <= segs; i++) {
    const f = i / segs;
    pts.push([x + (i === 0 || i === segs ? 0 : (hash01(seed * 13 + i * 7) - 0.5) * 34 * (1 - f * 0.4)),
      yTop + (yBot - yTop) * f]);
  }
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const stroke = (width, style, blur) => {
    ctx.strokeStyle = style; ctx.lineWidth = width;
    if (!lowEnd && blur) { ctx.shadowColor = color; ctx.shadowBlur = blur; } else ctx.shadowBlur = 0;
    ctx.beginPath();
    pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
    ctx.stroke();
  };
  stroke(7, rgbaOf(color, 0.35), 22);
  stroke(3.4, color, 16);
  stroke(1.6, '#ffffff', 8);
  /* Rama lateral */
  const mid = pts[3];
  ctx.strokeStyle = rgbaOf(color, 0.8); ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(mid[0], mid[1]);
  ctx.lineTo(mid[0] + 22, mid[1] + 26); ctx.lineTo(mid[0] + 14, mid[1] + 48); ctx.stroke();
  ctx.restore();
}

/* Personaje de frente con recortes reales de la textura (miniaturas/web).
   u = píxeles de pantalla por píxel de skin; (cx, top) = centro arriba. */
function drawFrontSkin(ctx, cx, top, u) {
  if (!skinVariants) { ensureSkin(); return false; }
  const img = skinVariants[1];
  ctx.imageSmoothingEnabled = false;
  const blit = (sx, sy, w, h, dx, dy, inflate) => {
    const inf = (inflate || 0) * u;
    ctx.drawImage(img, sx, sy, w, h, dx - inf, dy - inf, w * u + inf * 2, h * u + inf * 2);
  };
  /* Piernas (derecha del personaje a la izquierda de pantalla) + pantalón */
  blit(4, 20, 4, 12, cx - 4 * u, top + 20 * u); blit(4, 36, 4, 12, cx - 4 * u, top + 20 * u, 0.25);
  blit(20, 52, 4, 12, cx, top + 20 * u);        blit(4, 52, 4, 12, cx, top + 20 * u, 0.25);
  /* Torso + chaqueta */
  blit(20, 20, 8, 12, cx - 4 * u, top + 8 * u); blit(20, 36, 8, 12, cx - 4 * u, top + 8 * u, 0.25);
  /* Brazos + mangas */
  blit(44, 20, 4, 12, cx - 8 * u, top + 8 * u); blit(44, 36, 4, 12, cx - 8 * u, top + 8 * u, 0.25);
  blit(36, 52, 4, 12, cx + 4 * u, top + 8 * u); blit(52, 52, 4, 12, cx + 4 * u, top + 8 * u, 0.25);
  /* Cabeza + capa overlay (cuernos morados pintados) */
  blit(8, 8, 8, 8, cx - 4 * u, top);            blit(40, 8, 8, 8, cx - 4 * u, top, 0.5);
  return true;
}

/* ---------- Visor 3D ---------- */
const viewer = { rotY: -0.5, rotX: 0.12, zoom: 1, autoSpin: false, raf: null, dragging: false, redraw: null };
function hexRgb(hex) {
  const n = parseInt(String(hex).replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function shade(hex, f, alpha) {
  const [r, g, b] = hexRgb(hex);
  return `rgba(${Math.min(255, r * f) | 0},${Math.min(255, g * f) | 0},${Math.min(255, b * f) | 0},${alpha == null ? 1 : alpha})`;
}
function startViewer() {
  const canvas = $('#cos-viewer');
  if (!canvas) return;
  stopViewer();
  ensureSkin();
  const ctx = canvas.getContext('2d');
  const pointers = new Map();
  let lastX = 0, lastY = 0, lastDist = 0;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  viewer.redraw = () => { if (document.body.contains(canvas)) drawViewer(ctx, canvas, 1.4); };
  const poke = () => { if (reduceMotion) viewer.redraw(); };
  canvas.onpointerdown = (e) => {
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    canvas.setPointerCapture(e.pointerId);
    viewer.dragging = true; lastX = e.clientX; lastY = e.clientY;
  };
  canvas.onpointermove = (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 2) {
      const [a, b] = Array.from(pointers.values());
      const dist = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (lastDist) viewer.zoom = Math.min(2.4, Math.max(0.55, viewer.zoom * dist / lastDist));
      lastDist = dist; poke(); return;
    }
    viewer.rotY += (e.clientX - lastX) * 0.012;
    viewer.rotX = Math.min(1.1, Math.max(-0.7, viewer.rotX + (e.clientY - lastY) * 0.008));
    lastX = e.clientX; lastY = e.clientY;
    poke();
  };
  const endPointer = (e) => { pointers.delete(e.pointerId); lastDist = 0; viewer.dragging = pointers.size > 0; };
  canvas.onpointerup = endPointer;
  canvas.onpointercancel = endPointer;
  canvas.onwheel = (e) => {
    e.preventDefault();
    viewer.zoom = Math.min(2.4, Math.max(0.55, viewer.zoom * (e.deltaY < 0 ? 1.09 : 0.92)));
    poke();
  };
  const frame = (now) => {
    if (!document.body.contains(canvas) || state.section !== 'cosmetics') { viewer.raf = null; return; }
    const rect = canvas.getBoundingClientRect();
    const visible = !document.hidden && canvas.offsetParent
      && rect.bottom > 0 && rect.top < window.innerHeight && rect.right > 0 && rect.left < window.innerWidth;
    if (visible) drawViewer(ctx, canvas, reduceMotion ? 1.4 : now / 1000);
    if (reduceMotion) { viewer.raf = null; return; }
    viewer.raf = requestAnimationFrame(frame);
  };
  viewer.raf = requestAnimationFrame(frame);
}
function stopViewer() {
  if (viewer.raf) cancelAnimationFrame(viewer.raf);
  viewer.raf = null;
}
window.__moonViewerStop = stopViewer;

/* Caras de una caja: esquinas [TL,TR,BR,BL] como se ven desde fuera,
   normal y rectángulo UV según el layout estándar 64×64. */
const BOX_FACES = [
  { n: [0, 0, 1],  c: [[-1, 1, 1], [1, 1, 1], [1, -1, 1], [-1, -1, 1]],     uv: (u, v, W, H, D) => [u + D, v + D, W, H], shade: 1 },
  { n: [0, 0, -1], c: [[1, 1, -1], [-1, 1, -1], [-1, -1, -1], [1, -1, -1]], uv: (u, v, W, H, D) => [u + 2 * D + W, v + D, W, H], shade: 4 },
  { n: [-1, 0, 0], c: [[-1, 1, -1], [-1, 1, 1], [-1, -1, 1], [-1, -1, -1]], uv: (u, v, W, H, D) => [u, v + D, D, H], shade: 2 },
  { n: [1, 0, 0],  c: [[1, 1, 1], [1, 1, -1], [1, -1, -1], [1, -1, 1]],     uv: (u, v, W, H, D) => [u + D + W, v + D, D, H], shade: 3 },
  { n: [0, 1, 0],  c: [[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]],     uv: (u, v, W, H, D) => [u + D, v, W, D], shade: 0 },
  { n: [0, -1, 0], c: [[-1, -1, 1], [1, -1, 1], [1, -1, -1], [-1, -1, -1]], uv: (u, v, W, H, D) => [u + D + W, v, W, D], shade: 5 },
];
const BOX_SHADE_F = [1, 0.6, 0.84, 0.7, 1.14, 0.44];

function drawViewer(ctx, canvas, t) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = false;
  const lowEnd = document.body.classList.contains('low-end');
  const speed = Math.max(0, cos.options.speed);
  const tt = t * speed;

  /* Cosméticos mostrados: equipados + vista previa (sustituye su hueco) */
  const shown = {};
  Object.entries(equippedMap()).forEach(([slot, id]) => {
    const item = findCosItem(id); if (item) shown[cosType(item)] = item;
  });
  const preview = cos.previewId ? findCosItem(cos.previewId) : null;
  if (preview) shown[cosType(preview)] = preview;
  if (cos.editingId) {
    const item = findCosItem(cos.editingId);
    if (item && !shown[cosType(item)]) shown[cosType(item)] = item;
  }
  const shownItems = Object.values(shown);
  const heroItem = preview || shownItems.slice().sort((a, b) => rarityTier(b) - rarityTier(a))[0] || null;
  const heroPal = heroItem ? itemPalette(heroItem, tt)
    : { tier: 3, rarity: '#9d7bff', c0: '#7cc4ff', c1: '#ffffff', glow: 0.8, mul: 1 };

  /* Fondo oscuro premium con halo de la rareza */
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#070b1a'); bg.addColorStop(0.55, '#04060f'); bg.addColorStop(1, '#0a0618');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  const halo = ctx.createRadialGradient(w / 2, h * 0.46, 10, w / 2, h * 0.46, Math.min(w, h) * 0.62);
  halo.addColorStop(0, rgbaOf(heroPal.rarity, 0.20 + heroPal.glow * 0.10));
  halo.addColorStop(0.55, rgbaOf(heroPal.c0, 0.07));
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo; ctx.fillRect(0, 0, w, h);
  if (!lowEnd) {
    for (let i = 0; i < 56; i++) {
      const sx = hash01(i * 3 + 1) * w, sy = hash01(i * 3 + 2) * h * 0.78;
      ctx.globalAlpha = 0.18 + 0.6 * Math.abs(Math.sin(tt * 0.8 + i * 1.7));
      ctx.fillStyle = i % 7 === 0 ? heroPal.rarity : '#dbe7ff';
      const r = hash01(i * 3 + 3) * 1.5 + 0.5;
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    /* Luna creciente discreta */
    ctx.save();
    ctx.shadowColor = '#cfe0ff'; ctx.shadowBlur = 18;
    ctx.fillStyle = 'rgba(226,236,255,.9)';
    ctx.beginPath(); ctx.arc(w - 42, 44, 15, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#070b1a';
    ctx.beginPath(); ctx.arc(w - 35, 39, 13, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  if (viewer.autoSpin && !viewer.dragging) viewer.rotY += 0.008;
  const sway = viewer.dragging || viewer.autoSpin ? 0 : Math.sin(tt * 0.45) * 0.13;
  const rotY = viewer.rotY + sway, rotX = viewer.rotX;
  const types = new Set(shownItems.map((i) => cosType(i)));
  let bob = Math.sin(tt * 2) * 0.028;
  if (types.has('emote')) bob += Math.abs(Math.sin(tt * 3.6)) * 0.17;
  if (types.has('meme')) bob += Math.abs(Math.sin(tt * 3.2)) * 0.07;
  const scale = Math.min(w, h) * 0.37 * viewer.zoom;
  const cx = w / 2, cy = h * 0.53;
  const cosY = Math.cos(rotY), sinY = Math.sin(rotY);
  const cosX = Math.cos(rotX), sinX = Math.sin(rotX);
  const toView = (p) => {
    const x1 = p[0] * cosY + p[2] * sinY, z1 = -p[0] * sinY + p[2] * cosY;
    return [x1, p[1] * cosX - z1 * sinX, p[1] * sinX + z1 * cosX]; /* +z hacia el espectador */
  };
  const project = (p) => {
    const v = toView(p);
    const persp = 3.6 / Math.max(1.4, 3.6 - v[2]);
    return [cx + v[0] * scale * persp, cy - v[1] * scale * persp, v[2]];
  };

  const faces = [], particles = [], lines = [], rings = [], overlay = [], texts = [];
  const pushFace = (pts3d, normal, data) => {
    const nv = toView(normal);
    if (!data.doubleSided && nv[2] <= 0.002) return;
    const proj = pts3d.map(project);
    faces.push(Object.assign({ proj, depth: proj.reduce((a, p) => a + p[2], 0) / proj.length }, data));
  };
  const quad = (pts, color, alpha, opts) => {
    const o = opts || {};
    const e1 = [pts[1][0] - pts[0][0], pts[1][1] - pts[0][1], pts[1][2] - pts[0][2]];
    const e2 = [pts[3][0] - pts[0][0], pts[3][1] - pts[0][1], pts[3][2] - pts[0][2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    pushFace(pts, n, { kind: 'color', color, alpha: alpha == null ? 1 : alpha,
      grad: o.grad || null, doubleSided: !!o.doubleSided, edge: o.edge || null });
  };
  const box = (x, y, z, bw, bh, bd, color, alpha, opts) => {
    const o = opts || {};
    BOX_FACES.forEach((f) => {
      const pts = f.c.map(([sx, sy, sz]) => [x + sx * bw / 2, y + sy * bh / 2, z + sz * bd / 2]);
      const grad = o.grad ? [mixColor(o.grad[0], '#000000', Math.max(0, 1 - BOX_SHADE_F[f.shade]) * 0.7),
        mixColor(o.grad[1], '#000000', Math.max(0, 1 - BOX_SHADE_F[f.shade]) * 0.7)] : null;
      pushFace(pts, f.n, { kind: 'color', alpha: alpha == null ? 1 : alpha, grad,
        color: /^#[0-9a-f]{6}$/i.test(color || '') ? shade(color, BOX_SHADE_F[f.shade], alpha == null ? 1 : alpha)
          : mixColor(color, '#000000', Math.max(0, 1 - BOX_SHADE_F[f.shade]) * 0.7, alpha == null ? 1 : alpha),
        edge: o.edge || null });
    });
  };
  const texBox = (center, size, uvOff, px, transform) => {
    if (!skinVariants) return;
    BOX_FACES.forEach((f) => {
      const pts = f.c.map(([sx, sy, sz]) => {
        const p = [center[0] + sx * size[0] / 2, center[1] + sy * size[1] / 2, center[2] + sz * size[2] / 2];
        return transform ? transform(p) : p;
      });
      pushFace(pts, f.n, { kind: 'tex', uv: f.uv(uvOff[0], uvOff[1], px[0], px[1], px[2]), shadeIdx: f.shade });
    });
  };

  /* Plataforma y sombra del suelo */
  const groundY = -1.04;
  const drawRing = (ring, part) => {
    const segs = ring.segs || 56;
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2 + (ring.rot || 0);
      const a1 = ((i + 1) / segs) * Math.PI * 2 + (ring.rot || 0);
      const p0 = project([ring.x + Math.cos(a0) * ring.r, ring.y, ring.z + Math.sin(a0) * ring.r]);
      const p1 = project([ring.x + Math.cos(a1) * ring.r, ring.y, ring.z + Math.sin(a1) * ring.r]);
      const front = (p0[2] + p1[2]) / 2 > ring.z;
      if (part === 'front' && !front) continue;
      if (part === 'back' && front) continue;
      ctx.globalAlpha = ring.alpha * (front ? 1 : 0.45);
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = ring.width * (front ? 1 : 0.75);
      if (!lowEnd && ring.glow) { ctx.shadowColor = ring.color; ctx.shadowBlur = ring.glow; }
      ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  };
  const groundC = project([0, groundY, 0]);
  const discR = scale * 1.02;
  const disc = ctx.createRadialGradient(groundC[0], groundC[1], 4, groundC[0], groundC[1], discR);
  disc.addColorStop(0, rgbaOf(heroPal.rarity, 0.16));
  disc.addColorStop(0.7, 'rgba(20,28,54,.55)');
  disc.addColorStop(1, 'rgba(4,6,15,0)');
  ctx.fillStyle = disc;
  ctx.beginPath(); ctx.ellipse(groundC[0], groundC[1], discR, discR * 0.30, 0, 0, Math.PI * 2); ctx.fill();
  const shadowR = scale * (0.52 - bob * 0.35);
  const sh = ctx.createRadialGradient(cx, groundC[1], 2, cx, groundC[1], shadowR);
  sh.addColorStop(0, 'rgba(0,0,0,.55)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sh;
  ctx.beginPath(); ctx.ellipse(cx, groundC[1], shadowR, shadowR * 0.26, 0, 0, Math.PI * 2); ctx.fill();
  drawRing({ x: 0, y: groundY, z: 0, r: 0.98, color: heroPal.rarity, width: 2.2, alpha: 0.75, glow: 12 * heroPal.glow }, null);
  drawRing({ x: 0, y: groundY + 0.001, z: 0, r: 0.78, color: heroPal.c0, width: 1.2, alpha: 0.4, rot: tt * 0.25 }, null);

  /* Personaje con la skin real */
  const swingAmp = types.has('emote') ? 0.5 : 0.09;
  const swing = Math.sin(tt * 2.1) * swingAmp;
  const rotXPivot = (pivotY, angle) => (p) => {
    const dy = p[1] - pivotY, c = Math.cos(angle), s = Math.sin(angle);
    return [p[0], pivotY + dy * c - p[2] * s + bob, dy * s + p[2] * c];
  };
  const still = (p) => [p[0], p[1] + bob, p[2]];
  const headTilt = Math.sin(tt * 0.9) * 0.045, headYaw = Math.sin(tt * 0.6) * 0.10;
  const headTf = (p) => {
    const dy = p[1] - 0.5;
    const y1 = 0.5 + dy * Math.cos(headTilt) - p[2] * Math.sin(headTilt);
    const z1 = dy * Math.sin(headTilt) + p[2] * Math.cos(headTilt);
    return [p[0] * Math.cos(headYaw) + z1 * Math.sin(headYaw), y1 + bob,
      -p[0] * Math.sin(headYaw) + z1 * Math.cos(headYaw)];
  };
  const armAngle = (side) => types.has('emote')
    ? 2.75 + Math.sin(tt * 3.6 + (side > 0 ? 0 : Math.PI)) * 0.35
    : swing * side;
  const P = 1 / 16;
  /* [centro, tamaño, UV, píxeles UV, transform] — modelo clásico 64×64 */
  const parts = [
    [[-0.125, -0.625, 0], [4 * P, 12 * P, 4 * P], [0, 16], [4, 12, 4], rotXPivot(-0.25, -swing)],   /* pierna der */
    [[-0.125, -0.625, 0], [4.5 * P, 12.5 * P, 4.5 * P], [0, 32], [4, 12, 4], rotXPivot(-0.25, -swing)],
    [[0.125, -0.625, 0], [4 * P, 12 * P, 4 * P], [16, 48], [4, 12, 4], rotXPivot(-0.25, swing)],    /* pierna izq */
    [[0.125, -0.625, 0], [4.5 * P, 12.5 * P, 4.5 * P], [0, 48], [4, 12, 4], rotXPivot(-0.25, swing)],
    [[0, 0.125, 0], [8 * P, 12 * P, 4 * P], [16, 16], [8, 12, 4], still],                            /* torso */
    [[0, 0.125, 0], [8.5 * P, 12.5 * P, 4.5 * P], [16, 32], [8, 12, 4], still],                      /* chaqueta */
    [[-0.375, 0.125, 0], [4 * P, 12 * P, 4 * P], [40, 16], [4, 12, 4], rotXPivot(0.42, armAngle(-1))], /* brazo der */
    [[-0.375, 0.125, 0], [4.5 * P, 12.5 * P, 4.5 * P], [40, 32], [4, 12, 4], rotXPivot(0.42, armAngle(-1))],
    [[0.375, 0.125, 0], [4 * P, 12 * P, 4 * P], [32, 48], [4, 12, 4], rotXPivot(0.42, armAngle(1))],   /* brazo izq */
    [[0.375, 0.125, 0], [4.5 * P, 12.5 * P, 4.5 * P], [48, 48], [4, 12, 4], rotXPivot(0.42, armAngle(1))],
    [[0, 0.75, 0], [8 * P, 8 * P, 8 * P], [0, 0], [8, 8, 8], headTf],                                /* cabeza */
    [[0, 0.75, 0], [9 * P, 9 * P, 9 * P], [32, 0], [8, 8, 8], headTf],                               /* overlay: cuernos */
  ];
  parts.forEach(([c, s, uv, px, tf]) => texBox(c, s, uv, px, tf));
  if (!skinVariants) {
    ctx.fillStyle = 'rgba(219,231,255,.75)';
    ctx.font = '600 14px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('Cargando tu skin…', cx, cy);
  }

  /* Cosméticos premium */
  const env = { box, quad, particles, texts, lines, rings, overlay, t: tt, bob, project, ctx, w, h, scale, lowEnd };
  shownItems.forEach((item) => drawCosmetic3D(item, env));

  const drawParticles = (list) => list.forEach((p) => {
    const proj = project(p.pos);
    const r = Math.max(0.8, p.size * scale * 0.016);
    if (p.shape === 'star') sparkle(ctx, proj[0], proj[1], r * 2.1, p.color, p.alpha, p.rot || 0, lowEnd);
    else if (p.shape === 'note') {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
      ctx.font = `700 ${Math.max(13, r * 5)}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if (!lowEnd) { ctx.shadowColor = p.color; ctx.shadowBlur = 12; }
      ctx.fillStyle = mixColor(p.color, '#ffffff', 0.3);
      ctx.fillText(p.glyph || '♪', proj[0], proj[1]);
      ctx.restore(); ctx.globalAlpha = 1;
    } else glowDot(ctx, proj[0], proj[1], r, p.color, p.alpha, lowEnd);
  });
  const drawLines = (list) => list.forEach((ln) => {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, ln.alpha));
    ctx.strokeStyle = ln.color; ctx.lineWidth = ln.width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (!lowEnd && ln.glow) { ctx.shadowColor = ln.color; ctx.shadowBlur = ln.glow; }
    ctx.beginPath();
    ln.pts.forEach((p, i) => { const q = project(p); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); });
    ctx.stroke();
    ctx.restore(); ctx.globalAlpha = 1;
  });
  particles.forEach((p) => { p.depth = project(p.pos)[2]; });
  lines.forEach((ln) => { ln.depth = ln.pts.reduce((a, p) => a + project(p)[2], 0) / ln.pts.length; });
  rings.forEach((r) => drawRing(r, 'back'));
  drawParticles(particles.filter((p) => p.depth < -0.06));
  drawLines(lines.filter((ln) => ln.depth < -0.06));
  overlay.filter((o) => o.depth < -0.18).forEach((o) => o.draw());
  faces.sort((a, b) => a.depth - b.depth); /* lejos primero */
  faces.forEach((f) => drawFace(ctx, f));
  rings.forEach((r) => drawRing(r, 'front'));
  drawLines(lines.filter((ln) => ln.depth >= -0.06));
  drawParticles(particles.filter((p) => p.depth >= -0.06));
  overlay.filter((o) => o.depth >= -0.18).sort((a, b) => a.depth - b.depth).forEach((o) => o.draw());
  texts.forEach((tx) => drawBanner(ctx, w, tx.text, tx.color, lowEnd));
  /* Viñeta */
  const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.75);
  vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(0,0,0,.42)');
  ctx.fillStyle = vig; ctx.fillRect(0, 0, w, h);
}

function drawFace(ctx, f) {
  if (f.kind === 'tex') {
    const img = skinVariants[f.shadeIdx];
    const [u, v, uw, uh] = f.uv;
    const inset = 0.05;
    const src = [[u + inset, v + inset], [u + uw - inset, v + inset],
      [u + uw - inset, v + uh - inset], [u + inset, v + uh - inset]];
    drawTexturedTri(ctx, img, [src[0], src[1], src[2]], [f.proj[0], f.proj[1], f.proj[2]]);
    drawTexturedTri(ctx, img, [src[0], src[2], src[3]], [f.proj[0], f.proj[2], f.proj[3]]);
    return;
  }
  ctx.beginPath();
  f.proj.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
  ctx.closePath();
  if (f.grad) {
    const top = [(f.proj[0][0] + f.proj[1][0]) / 2, (f.proj[0][1] + f.proj[1][1]) / 2];
    const bot = [(f.proj[3][0] + f.proj[2][0]) / 2, (f.proj[3][1] + f.proj[2][1]) / 2];
    const g = ctx.createLinearGradient(top[0], top[1], bot[0], bot[1]);
    g.addColorStop(0, rgbaOf(f.grad[0], f.alpha));
    g.addColorStop(1, rgbaOf(f.grad[1], f.alpha));
    ctx.fillStyle = g;
  } else ctx.fillStyle = f.color;
  ctx.fill();
  ctx.strokeStyle = f.edge || 'rgba(3,5,12,.28)';
  ctx.lineWidth = 1;
  ctx.stroke();
}
/* Triángulo texturizado: clip + transform afín fuente→destino.
   El destino se expande 0,6px para que no queden costuras entre caras. */
function drawTexturedTri(ctx, img, src, dst) {
  const cx = (dst[0][0] + dst[1][0] + dst[2][0]) / 3;
  const cy = (dst[0][1] + dst[1][1] + dst[2][1]) / 3;
  const exp = dst.map((p) => {
    const dx = p[0] - cx, dy = p[1] - cy, len = Math.hypot(dx, dy) || 1;
    return [p[0] + dx / len * 0.6, p[1] + dy / len * 0.6];
  });
  const [s0, s1, s2] = src, [d0, d1, d2] = exp;
  const den = (s1[0] - s0[0]) * (s2[1] - s0[1]) - (s2[0] - s0[0]) * (s1[1] - s0[1]);
  if (!den) return;
  const a = ((d1[0] - d0[0]) * (s2[1] - s0[1]) - (d2[0] - d0[0]) * (s1[1] - s0[1])) / den;
  const c = ((d2[0] - d0[0]) * (s1[0] - s0[0]) - (d1[0] - d0[0]) * (s2[0] - s0[0])) / den;
  const b = ((d1[1] - d0[1]) * (s2[1] - s0[1]) - (d2[1] - d0[1]) * (s1[1] - s0[1])) / den;
  const d = ((d2[1] - d0[1]) * (s1[0] - s0[0]) - (d1[1] - d0[1]) * (s2[0] - s0[0])) / den;
  const e = d0[0] - a * s0[0] - c * s0[1];
  const f = d0[1] - b * s0[0] - d * s0[1];
  ctx.save();
  ctx.beginPath();
  exp.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
  ctx.closePath(); ctx.clip();
  ctx.transform(a, b, c, d, e, f);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

/* ---------- Cosméticos premium por tipo ---------- */
function drawCosmetic3D(item, env) {
  const { box, quad, particles, lines, rings, overlay, ctx, w, scale, lowEnd, t, bob, project } = env;
  const editing = cos.editingId === item.id || cos.previewId === item.id;
  const o = editing ? cos.options
    : { color: itemColor(item), intensity: 70, scale: 1, rotation: 0, positionX: 0, positionY: 0, opacity: 100 };
  const pal = itemPalette(item, t);
  const alpha = Math.max(0.08, o.opacity / 100);
  const s = o.scale, ox = o.positionX / 120, oy = o.positionY / 120;
  const rot = (o.rotation || 0) * Math.PI / 180;
  const type = cosType(item);
  const name = normTxt(item.name);
  const inten = Math.max(0.15, o.intensity / 70);
  const count = (base) => Math.max(3, Math.round(base * pal.mul * inten * (lowEnd ? 0.45 : 1)));
  const glow = (pos, size, a, color, shape) => particles.push({
    pos, size, alpha: Math.max(0, Math.min(1, a)) * alpha, color: color || pal.c0, shape: shape || 'dot', rot: t * 2 + pos[0] * 5 });
  const sparklesAround = (cx0, cy0, cz0, radius, n, color) => {
    for (let i = 0; i < n; i++) {
      const a = rot + t * 1.6 + i / n * Math.PI * 2;
      glow([cx0 + Math.cos(a) * radius, cy0 + Math.sin(t * 2.4 + i * 1.9) * radius * 0.55, cz0 + Math.sin(a) * radius],
        2.6, 0.45 + 0.55 * Math.abs(Math.sin(t * 3.4 + i * 2.1)), color || (i % 3 ? pal.c1 : pal.rarity), i % 3 ? 'dot' : 'star');
    }
  };

  if (type === 'capa') {
    const segs = 8, hem = [], edgeL = [], edgeR = [];
    for (let i = 0; i < segs; i++) {
      const f0 = i / segs, f1 = (i + 1) / segs;
      const yT = 0.46 + bob - f0 * 1.28 * s + oy, yB = 0.46 + bob - f1 * 1.28 * s + oy;
      const zT = -0.17 - Math.sin(t * 3 + f0 * 4.2) * 0.055 - f0 * 0.30 * s;
      const zB = -0.17 - Math.sin(t * 3 + f1 * 4.2) * 0.055 - f1 * 0.30 * s;
      const wT = (0.34 + f0 * 0.18) * s, wB = (0.34 + f1 * 0.18) * s;
      const grad = [mixColor(pal.c0, pal.c1, f0 * 0.75), mixColor(pal.c0, pal.c1, f1 * 0.75)];
      quad([[ox - wT, yT, zT], [ox + wT, yT, zT], [ox + wB, yB, zB], [ox - wB, yB, zB]],
        pal.c0, alpha, { grad, doubleSided: true, edge: rgbaOf(pal.rarity, 0.25) });
      edgeL.push([ox - wT, yT, zT]); edgeR.push([ox + wT, yT, zT]);
      if (i === segs - 1) {
        edgeL.push([ox - wB, yB, zB]); edgeR.push([ox + wB, yB, zB]);
        for (let k = 0; k <= 8; k++) hem.push([ox - wB + (2 * wB * k) / 8, yB, zB]);
      }
    }
    lines.push({ pts: edgeL, color: pal.rarity, width: 2.2, alpha: 0.85 * alpha, glow: 10 * pal.glow });
    lines.push({ pts: edgeR, color: pal.rarity, width: 2.2, alpha: 0.85 * alpha, glow: 10 * pal.glow });
    lines.push({ pts: hem, color: pal.rarity, width: 2.6, alpha: 0.95 * alpha, glow: 14 * pal.glow });
    /* Emblema brillante en la espalda de la capa */
    const ey = -0.05 + bob + oy, ez = -0.42;
    glow([ox, ey, ez], 4.2, 0.9, pal.rarity, 'star');
    sparklesAround(ox, ey, ez - 0.05, 0.2 * s, count(5), pal.c1);
    box(ox - 0.24, 0.44 + bob + oy, 0.14, 0.09, 0.09, 0.05, pal.rarity, alpha);
    box(ox + 0.24, 0.44 + bob + oy, 0.14, 0.09, 0.09, 0.05, pal.rarity, alpha);
    for (let i = 0; i < count(9); i++) {
      const f = hash01(i * 7 + 2);
      glow([ox + (hash01(i * 7 + 3) - 0.5) * 0.62 * s, 0.3 + bob - f * 1.05 + oy, -0.34 - f * 0.24],
        2.2, 0.35 + 0.5 * Math.abs(Math.sin(t * 4 + i * 1.7)), i % 2 ? pal.c1 : pal.rarity, i % 4 ? 'dot' : 'star');
    }
  } else if (type === 'alas') {
    [-1, 1].forEach((side) => {
      const flap = Math.sin(t * 2.7) * 0.14;
      const feathers = 5;
      for (let i = 0; i < feathers; i++) {
        const f = i / (feathers - 1);
        const len = (0.95 - Math.abs(f - 0.35) * 0.55) * s;
        const rootY = 0.34 + bob - f * 0.34 + oy;
        const tipX = ox + side * (0.16 + len);
        const tipY = rootY + (0.62 - f * 0.95) * s + flap * (1 - f * 0.4);
        const tipZ = -0.30 - f * 0.10;
        const grad = [mixColor(pal.c1, '#ffffff', 0.25), pal.c0];
        quad([[ox + side * 0.14, rootY + 0.10, -0.16], [tipX, tipY + 0.09, tipZ],
          [tipX - side * 0.10, tipY - 0.16, tipZ - 0.03], [ox + side * 0.16, rootY - 0.14, -0.18]],
          pal.c0, alpha * (0.92 - f * 0.12), { grad, doubleSided: true, edge: rgbaOf(pal.rarity, 0.35) });
        quad([[ox + side * 0.15, rootY + 0.05, -0.13], [ox + side * (0.16 + len * 0.62), rootY + (0.40 - f * 0.58) * s + flap * 0.7, -0.24],
          [ox + side * (0.16 + len * 0.55), rootY + (0.16 - f * 0.66) * s + flap * 0.7, -0.25], [ox + side * 0.16, rootY - 0.08, -0.15]],
          pal.c1, alpha * 0.75, { grad: [mixColor(pal.c1, '#ffffff', 0.5), pal.c1], doubleSided: true });
        glow([tipX, tipY, tipZ], 2.8, 0.55 + 0.45 * Math.sin(t * 4 + i + side), pal.rarity, i % 2 ? 'dot' : 'star');
      }
      sparklesAround(ox + side * 0.62 * s, 0.25 + bob + oy, -0.3, 0.34 * s, count(6), pal.c1);
    });
  } else if (type === 'sombrero') {
    const hy = 1.0 + bob + oy;
    if (/aureola|halo/.test(name)) {
      rings.push({ x: ox, y: hy + 0.24 * s, z: 0, r: 0.30 * s, color: pal.rarity, width: 3.4, alpha: 0.95 * alpha, glow: 18 * pal.glow, segs: 44 });
      rings.push({ x: ox, y: hy + 0.24 * s, z: 0, r: 0.24 * s, color: pal.c1, width: 1.6, alpha: 0.8 * alpha, glow: 10 * pal.glow, segs: 40 });
      sparklesAround(ox, hy + 0.24 * s, 0, 0.34 * s, count(10), pal.rarity);
    } else if (/corona|crown/.test(name)) {
      box(ox, hy + 0.07, 0, 0.56 * s, 0.16 * s, 0.56 * s, pal.c0, alpha, { grad: [mixColor(pal.c0, '#ffffff', 0.4), pal.c0] });
      for (let i = 0; i < 5; i++) {
        const a = rot + i / 5 * Math.PI * 2;
        const px = ox + Math.cos(a) * 0.25 * s, pz = Math.sin(a) * 0.25 * s;
        box(px, hy + 0.24 * s, pz, 0.11, 0.24 * s, 0.11, pal.c0, alpha, { grad: [mixColor(pal.c0, '#ffffff', 0.5), pal.c0] });
        glow([px, hy + 0.38 * s, pz], 2.6, 0.8, i % 2 ? pal.rarity : pal.c1, 'star');
      }
      glow([ox, hy + 0.08, 0.30 * s], 4.2, 0.95, pal.rarity, 'star');
      sparklesAround(ox, hy + 0.2 * s, 0, 0.42 * s, count(8));
    } else if (/gorra|cap/.test(name)) {
      box(ox, hy + 0.06, -0.02, 0.58 * s, 0.2 * s, 0.58 * s, pal.c0, alpha, { grad: [mixColor(pal.c0, '#ffffff', 0.3), pal.c0] });
      box(ox, hy + 0.01, 0.42 * s, 0.5 * s, 0.05, 0.3 * s, pal.c1, alpha);
      glow([ox, hy + 0.18 * s, 0.1], 3, 0.9, pal.rarity, 'star');
      sparklesAround(ox, hy + 0.12 * s, 0, 0.4 * s, count(6));
    } else {
      /* Sombrero de mago / clásico: ala + copa cónica por capas + estrella */
      box(ox, hy + 0.02, 0, 0.84 * s, 0.07, 0.84 * s, pal.c0, alpha, { grad: [mixColor(pal.c0, '#ffffff', 0.35), pal.c0], edge: rgbaOf(pal.rarity, 0.5) });
      box(ox, hy + 0.17 * s, 0, 0.52 * s, 0.24 * s, 0.52 * s, pal.c0, alpha, { grad: [mixColor(pal.c0, pal.c1, 0.35), pal.c0] });
      box(ox + 0.03, hy + 0.36 * s, 0, 0.38 * s, 0.2 * s, 0.38 * s, pal.c0, alpha, { grad: [mixColor(pal.c0, pal.c1, 0.55), mixColor(pal.c0, pal.c1, 0.2)] });
      box(ox + 0.09, hy + 0.53 * s, 0, 0.22 * s, 0.18 * s, 0.22 * s, pal.c1, alpha);
      box(ox, hy + 0.09 * s, 0, 0.56 * s, 0.09, 0.56 * s, pal.rarity, alpha);
      glow([ox + 0.13, hy + 0.66 * s, 0], 4.4, 0.95, pal.rarity, 'star');
      sparklesAround(ox, hy + 0.3 * s, 0, 0.48 * s, count(9));
    }
  } else if (type === 'aura') {
    rings.push({ x: ox, y: -1.03 + oy, z: 0, r: 0.86 * s, color: pal.rarity, width: 3, alpha: 0.95 * alpha, glow: 16 * pal.glow, rot: t * 0.7 });
    rings.push({ x: ox, y: -1.02 + oy, z: 0, r: 0.66 * s, color: pal.c0, width: 1.8, alpha: 0.8 * alpha, glow: 10 * pal.glow, rot: -t * 1.1 });
    const n = count(30);
    for (let i = 0; i < n; i++) {
      const a = rot + t * 1.35 + i / n * Math.PI * 2;
      const r = (0.74 + Math.sin(t * 2 + i * 1.3) * 0.09) * s;
      const rise = ((hash01(i * 5 + 1) + t * 0.14) % 1);
      glow([ox + Math.cos(a) * r, -0.95 + rise * 2.05 + oy, Math.sin(a) * r],
        2.4 + hash01(i * 5 + 2) * 1.8, (0.3 + 0.7 * Math.abs(Math.sin(t * 3 + i))) * (1 - rise * 0.35),
        i % 4 === 0 ? pal.rarity : (i % 2 ? pal.c0 : pal.c1), i % 5 === 0 ? 'star' : 'dot');
    }
    sparklesAround(ox, 0.15 + bob + oy, 0, 0.62 * s, count(8), pal.rarity);
  } else if (type === 'mascara') {
    const my = 0.75 + bob + oy;
    [-1, 0, 1].forEach((k) => {
      const wSeg = k === 0 ? 0.34 : 0.17;
      const x0 = ox + k * 0.255 * s;
      const z0 = (k === 0 ? 0.30 : 0.26) * s;
      quad([[x0 - wSeg * s / 2, my + 0.27 * s, z0 - Math.abs(k) * 0.05], [x0 + wSeg * s / 2, my + 0.27 * s, z0 - Math.abs(k) * 0.05],
        [x0 + wSeg * s / 2, my - 0.27 * s, z0 - Math.abs(k) * 0.05], [x0 - wSeg * s / 2, my - 0.27 * s, z0 - Math.abs(k) * 0.05]],
        pal.c0, alpha, { grad: [mixColor(pal.c0, '#ffffff', 0.38), mixColor(pal.c0, '#000000', 0.25)], doubleSided: true, edge: rgbaOf(pal.rarity, 0.65) });
    });
    box(ox - 0.13 * s, my + 0.05, 0.325 * s, 0.13, 0.07, 0.02, '#05070f', alpha);
    box(ox + 0.13 * s, my + 0.05, 0.325 * s, 0.13, 0.07, 0.02, '#05070f', alpha);
    glow([ox - 0.13 * s, my + 0.05, 0.35 * s], 2.6, 0.95, pal.rarity);
    glow([ox + 0.13 * s, my + 0.05, 0.35 * s], 2.6, 0.95, pal.rarity);
    box(ox, my - 0.16 * s, 0.325 * s, 0.2 * s, 0.035, 0.02, pal.rarity, alpha);
    glow([ox, my + 0.3 * s, 0.3 * s], 3.6, 0.9, pal.rarity, 'star');
    sparklesAround(ox, my + 0.1, 0.15, 0.44 * s, count(8));
  } else if (type === 'mochila') {
    const by = 0.08 + bob + oy;
    box(ox, by, -0.34, 0.58 * s, 0.78 * s, 0.32, pal.c0, alpha, { grad: [mixColor(pal.c0, '#ffffff', 0.3), mixColor(pal.c0, '#000000', 0.2)], edge: rgbaOf(pal.rarity, 0.4) });
    box(ox, by + 0.3 * s, -0.36, 0.62 * s, 0.18 * s, 0.36, pal.c1, alpha);
    box(ox, by - 0.12 * s, -0.53, 0.36 * s, 0.42 * s, 0.07, pal.c1, alpha, { grad: [mixColor(pal.c1, '#ffffff', 0.4), pal.c1] });
    box(ox - 0.38 * s, by, -0.34, 0.15, 0.56 * s, 0.26, pal.c0, alpha);
    box(ox + 0.38 * s, by, -0.34, 0.15, 0.56 * s, 0.26, pal.c0, alpha);
    box(ox - 0.2, by + 0.05, 0.16, 0.09, 0.62 * s, 0.04, pal.c1, alpha);   /* correas */
    box(ox + 0.2, by + 0.05, 0.16, 0.09, 0.62 * s, 0.04, pal.c1, alpha);
    glow([ox, by - 0.12 * s, -0.6], 5, 0.95, pal.rarity, 'star');
    const rocket = /cohete|rocket|jet/.test(name);
    for (let i = 0; i < count(rocket ? 18 : 9); i++) {
      const ph = (hash01(i * 9 + 1) + t * (rocket ? 0.9 : 0.35)) % 1;
      glow([ox + (hash01(i * 9 + 2) - 0.5) * 0.5 * s, by - 0.45 * s - ph * (rocket ? 0.65 : 0.35), -0.42],
        3.2 * (1 - ph * 0.6), (1 - ph) * 0.9, rocket && i % 3 ? '#ffb84d' : pal.rarity, i % 5 ? 'dot' : 'star');
    }
  } else if (type === 'accesorio') {
    const a = rot + t * 1.7;
    const px = ox + Math.cos(a) * 0.88 * s, pz = Math.sin(a) * 0.88 * s;
    const py = 0.42 + bob + Math.sin(t * 2.6) * 0.13 + oy;
    for (let i = 1; i <= count(11); i++) {
      const aa = a - i * 0.17;
      glow([ox + Math.cos(aa) * 0.88 * s, py - i * 0.018, Math.sin(aa) * 0.88 * s],
        3.1 - i * 0.2, 0.85 - i * 0.07, i % 3 ? pal.c0 : pal.rarity, i % 4 ? 'dot' : 'star');
    }
    const depth = project([px, py, pz])[2];
    overlay.push({ depth, draw: () => {
      const q = project([px, py, pz]);
      const r = scale * 0.105 * s;
      glowDot(ctx, q[0], q[1], r * 0.62, pal.c0, alpha, lowEnd);
      const g = ctx.createRadialGradient(q[0] - r * 0.35, q[1] - r * 0.4, r * 0.1, q[0], q[1], r);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, mixColor(pal.c1, '#ffffff', 0.3));
      g.addColorStop(0.75, pal.c0); g.addColorStop(1, mixColor(pal.c0, '#000000', 0.35));
      ctx.save();
      ctx.globalAlpha = alpha;
      if (!lowEnd) { ctx.shadowColor = pal.rarity; ctx.shadowBlur = 20 * pal.glow; }
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = pal.rarity; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(q[0], q[1], r * 1.55, r * 0.5, -0.45 + Math.sin(t * 2) * 0.12, 0, Math.PI * 2); ctx.stroke();
      ctx.restore(); ctx.globalAlpha = 1;
      sparkle(ctx, q[0] + r * 0.9, q[1] - r * 0.9, r * 0.42, pal.rarity, 0.6 + 0.4 * Math.sin(t * 6), t, lowEnd);
    } });
  } else if (type === 'mascota') {
    const px = ox + 0.88 * s + Math.sin(t * 1.3) * 0.05;
    const py = -0.42 + bob + Math.sin(t * 2.5) * 0.09 + oy;
    const pz = 0.28;
    for (let i = 1; i <= count(9); i++) {
      glow([px - i * 0.07, py - 0.16 - i * 0.035 + Math.sin(t * 3 + i) * 0.03, pz - i * 0.02],
        2.8 - i * 0.22, 0.8 - i * 0.08, i % 3 ? pal.c1 : pal.rarity, i % 4 ? 'dot' : 'star');
    }
    box(px, py, pz, 0.36 * s, 0.34 * s, 0.34 * s, pal.c0, alpha, { grad: [mixColor(pal.c0, '#ffffff', 0.32), pal.c0], edge: rgbaOf(pal.rarity, 0.35) });
    box(px, py - 0.06 * s, pz + 0.16 * s, 0.22 * s, 0.2 * s, 0.05, pal.c1, alpha);
    box(px - 0.12 * s, py + 0.25 * s, pz, 0.1, 0.17 * s, 0.1, pal.c0, alpha);
    box(px + 0.12 * s, py + 0.25 * s, pz, 0.1, 0.17 * s, 0.1, pal.c0, alpha);
    glow([px - 0.12 * s, py + 0.36 * s, pz], 2.2, 0.85, pal.rarity, 'star');
    glow([px + 0.12 * s, py + 0.36 * s, pz], 2.2, 0.85, pal.rarity, 'star');
    box(px - 0.09 * s, py + 0.05, pz + 0.18 * s, 0.07, 0.1, 0.02, '#101426', alpha);
    box(px + 0.09 * s, py + 0.05, pz + 0.18 * s, 0.07, 0.1, 0.02, '#101426', alpha);
    glow([px - 0.075 * s, py + 0.085, pz + 0.2 * s], 1.1, 0.95, '#ffffff');
    glow([px + 0.105 * s, py + 0.085, pz + 0.2 * s], 1.1, 0.95, '#ffffff');
    box(px - 0.13 * s, py - 0.24 * s, pz + 0.05, 0.11, 0.09, 0.16, pal.c1, alpha);
    box(px + 0.13 * s, py - 0.24 * s, pz + 0.05, 0.11, 0.09, 0.16, pal.c1, alpha);
    const wag = Math.sin(t * 7) * 0.08;
    quad([[px - 0.18 * s, py, pz - 0.16], [px - 0.42 * s, py + 0.16 + wag, pz - 0.3],
      [px - 0.36 * s, py - 0.02 + wag, pz - 0.32], [px - 0.18 * s, py - 0.12, pz - 0.16]],
      pal.c1, alpha, { doubleSided: true });
    sparklesAround(px, py + 0.12, pz, 0.34 * s, count(6), pal.rarity);
  } else if (type === 'efecto') {
    const cycle = (t * 0.55) % 1;
    rings.push({ x: ox, y: -1.02 + oy, z: 0, r: (0.35 + cycle * 0.75) * s, color: pal.rarity, width: 3.2, alpha: (1 - cycle) * 0.95 * alpha, glow: 16 * pal.glow });
    rings.push({ x: ox, y: -1.01 + oy, z: 0, r: 0.62 * s, color: pal.c0, width: 1.8, alpha: 0.75 * alpha, glow: 10 * pal.glow, rot: -t * 1.4 });
    const n = count(34);
    for (let i = 0; i < n; i++) {
      const ph = (hash01(i * 11 + 1) + t * 0.5) % 1;
      const a = i * 2.399 + t * 1.8;
      const r = (0.18 + ph * 0.62) * s;
      glow([ox + Math.cos(a) * r, -1.0 + ph * 1.7 + oy, Math.sin(a) * r],
        3.6 * (1 - ph * 0.55), (1 - ph) * 0.95, i % 4 === 0 ? pal.rarity : (i % 2 ? pal.c0 : pal.c1), i % 5 ? 'dot' : 'star');
    }
    glow([ox, -0.85 + oy, 0.2], 6, 0.5 + 0.4 * Math.sin(t * 7), pal.rarity, 'star');
  } else if (type === 'emote') {
    rings.push({ x: ox, y: -1.02 + oy, z: 0, r: (0.55 + Math.abs(Math.sin(t * 3.6)) * 0.3) * s, color: pal.rarity, width: 2.6, alpha: 0.85 * alpha, glow: 14 * pal.glow });
    const glyphs = ['♪', '♫', '♪', '♬'];
    const n = count(11);
    for (let i = 0; i < n; i++) {
      const a = rot + t * 2.1 + i / n * Math.PI * 2;
      particles.push({ pos: [ox + Math.cos(a) * 0.68 * s, 0.85 + bob + Math.sin(t * 3.2 + i * 1.4) * 0.3 + oy, Math.sin(a) * 0.68 * s],
        size: 3.4, alpha: 0.95 * alpha, color: i % 3 ? pal.c0 : pal.rarity, shape: 'note', glyph: glyphs[i % glyphs.length] });
    }
    sparklesAround(ox, 0.35 + bob + oy, 0, 0.72 * s, count(10), pal.c1);
  } else if (type === 'badge') {
    const px = ox - 0.92 * s, py = 0.62 + bob + Math.sin(t * 2) * 0.06 + oy, pz = 0.25;
    sparklesAround(px, py, pz, 0.34 * s, count(8), pal.rarity);
    overlay.push({ depth: project([px, py, pz])[2], draw: () => {
      const q = project([px, py, pz]);
      glowDot(ctx, q[0], q[1], scale * 0.09 * s, pal.rarity, 0.5 * alpha, lowEnd);
      ctx.save(); ctx.globalAlpha = alpha;
      drawShield(ctx, q[0], q[1], scale * 0.17 * s, pal, t, lowEnd);
      ctx.restore(); ctx.globalAlpha = 1;
    } });
  } else if (type === 'muerte') {
    const cycle = (t % 2.8) / 2.8;
    const n = count(42);
    for (let i = 0; i < n; i++) {
      const a = i * 2.399 + hash01(i * 3) * 0.6;
      const speedR = 0.3 + hash01(i * 3 + 1) * 0.85;
      const r = cycle * speedR * s;
      glow([ox + Math.cos(a) * r, -0.15 + bob + cycle * (0.35 + hash01(i * 3 + 2) * 0.95) + oy, Math.sin(a) * r],
        4.4 * (1 - cycle * 0.55), (1 - cycle) * 0.98, i % 4 === 0 ? pal.rarity : (i % 2 ? pal.c0 : pal.c1), i % 6 ? 'dot' : 'star');
    }
    rings.push({ x: ox, y: -1.02 + oy, z: 0, r: (0.3 + cycle * 0.85) * s, color: pal.rarity, width: 3, alpha: (1 - cycle) * 0.9 * alpha, glow: 16 * pal.glow });
    overlay.push({ depth: 0.6, draw: () => {
      const q = project([ox + 0.55 * s, 0.35 + bob + cycle * 0.85 + oy, 0.3]);
      drawGhost(ctx, q[0], q[1], scale * 0.21 * s, pal.c0, alpha * (cycle < 0.12 ? cycle / 0.12 : 1 - Math.max(0, cycle - 0.75) * 3.2), t, lowEnd);
    } });
    const msg = (item.definition && item.definition.message) || item.name;
    env.texts.push({ text: '☠ ' + msg, color: pal.rarity });
  } else if (type === 'kill') {
    const vx = ox + 1.12 * s, vz = 0.15;
    const cycle = ((t + 1.15) % 2.3) / 2.3;
    rings.push({ x: vx, y: -1.02 + oy, z: vz, r: (0.24 + cycle * 0.55) * s, color: pal.rarity, width: 3, alpha: (1 - cycle) * 0.95 * alpha, glow: 16 * pal.glow });
    rings.push({ x: vx, y: -1.01 + oy, z: vz, r: 0.34 * s, color: pal.c0, width: 1.8, alpha: 0.8 * alpha, glow: 10 * pal.glow, rot: t * 2 });
    const n = count(38);
    for (let i = 0; i < n; i++) {
      const a = i * 2.399;
      const r = cycle * (0.25 + hash01(i * 7 + 1) * 0.75) * s;
      glow([vx + Math.cos(a) * r, -0.75 + cycle * (0.5 + hash01(i * 7 + 2) * 1.1) + oy, vz + Math.sin(a) * r],
        4.2 * (1 - cycle * 0.55), (1 - cycle) * 0.98, i % 4 === 0 ? pal.rarity : (i % 2 ? pal.c0 : pal.c1), i % 6 ? 'dot' : 'star');
    }
    overlay.push({ depth: 0.6, draw: () => {
      const top = project([vx, 1.65 + oy, vz]);
      const bot = project([vx, -0.95 + oy, vz]);
      if (cycle < 0.4) drawLightning(ctx, bot[0], top[1], bot[1], pal.rarity, t, lowEnd);
      /* Marcador giratorio */
      const c = project([vx, 0.25 + bob + oy, vz + 0.25]);
      const r = scale * 0.16 * s * (1 + Math.sin(t * 6) * 0.07);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = pal.rarity; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
      if (!lowEnd) { ctx.shadowColor = pal.rarity; ctx.shadowBlur = 14 * pal.glow; }
      ctx.beginPath(); ctx.arc(c[0], c[1], r, t * 2.4, t * 2.4 + Math.PI * 1.45); ctx.stroke();
      ctx.beginPath(); ctx.arc(c[0], c[1], r, t * 2.4 + Math.PI, t * 2.4 + Math.PI * 2.45); ctx.stroke();
      [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([dx, dy]) => {
        ctx.beginPath();
        ctx.moveTo(c[0] + dx * r * 0.55, c[1] + dy * r * 0.55);
        ctx.lineTo(c[0] + dx * r * 1.25, c[1] + dy * r * 1.25);
        ctx.stroke();
      });
      ctx.restore(); ctx.globalAlpha = 1;
      sparkle(ctx, c[0], c[1], r * 0.4, pal.rarity, 0.7 + 0.3 * Math.sin(t * 8), t, lowEnd);
    } });
    const msg = (item.definition && item.definition.message) || item.name;
    env.texts.push({ text: '⚔ ' + msg, color: pal.rarity });
  } else if (type === 'meme') {
    const msg = (item.definition && item.definition.text) || item.name;
    const n = count(22);
    for (let i = 0; i < n; i++) {
      const ph = (hash01(i * 13 + 1) + t * 0.32) % 1;
      glow([ox + (hash01(i * 13 + 2) - 0.5) * 1.7 * s, 1.15 - ph * 1.9 + oy, (hash01(i * 13 + 3) - 0.5) * 0.7],
        2.8, (1 - ph) * 0.95, i % 3 === 0 ? pal.rarity : (i % 2 ? pal.c0 : pal.c1), i % 3 ? 'dot' : 'star');
    }
    overlay.push({ depth: 0.7, draw: () => {
      const q = project([ox, 1.28 + bob + Math.abs(Math.sin(t * 3.2)) * 0.08 + oy, 0.2]);
      ctx.save(); ctx.globalAlpha = alpha;
      drawBubble(ctx, Math.max(90, Math.min(w - 90, q[0])), Math.max(8, q[1] - 58), msg, pal, t, lowEnd, Math.min(280, w - 32));
      ctx.restore(); ctx.globalAlpha = 1;
    } });
  } else if (type === 'estela') {
    const n = count(34);
    for (let i = 0; i < n; i++) {
      const ph = (i / n + t * 0.3) % 1;
      glow([ox + Math.sin(i * 2.7) * 0.36 * s, -1.15 + ph * 0.55 + oy, -0.3 - ph * 1.2 * s],
        3.6 * (1 - ph * 0.6), (1 - ph) * 0.95, i % 3 ? pal.c0 : pal.rarity, i % 5 ? 'dot' : 'star');
    }
  } else if (type === 'bufanda') {
    box(ox, 0.42 + bob + oy, 0, 0.58 * s, 0.18, 0.52 * s, pal.c0, alpha, { grad: [mixColor(pal.c0, '#ffffff', 0.3), pal.c0] });
    const sway = Math.sin(t * 2.8) * 0.08;
    quad([[ox + 0.12, 0.36 + bob + oy, 0.24], [ox + 0.36 * s, 0.36 + bob + oy, 0.24],
      [ox + 0.36 * s + sway, -0.4 * s + bob + oy, 0.32], [ox + 0.12 + sway, -0.4 * s + bob + oy, 0.32]],
      pal.c0, alpha, { grad: [pal.c0, pal.c1], doubleSided: true, edge: rgbaOf(pal.rarity, 0.5) });
    for (let i = 0; i < 4; i++) glow([ox + 0.15 + i * 0.07 + sway, -0.46 * s + bob + oy, 0.32], 1.8, 0.8, pal.rarity);
    sparklesAround(ox, 0.45 + bob + oy, 0, 0.45 * s, count(6));
  } else if (type === 'gafas') {
    box(ox - 0.15 * s, 0.78 + bob + oy, 0.29, 0.23 * s, 0.16, 0.05, pal.c0, alpha, { grad: [mixColor(pal.c1, '#ffffff', 0.4), pal.c0], edge: rgbaOf(pal.rarity, 0.7) });
    box(ox + 0.15 * s, 0.78 + bob + oy, 0.29, 0.23 * s, 0.16, 0.05, pal.c0, alpha, { grad: [mixColor(pal.c1, '#ffffff', 0.4), pal.c0], edge: rgbaOf(pal.rarity, 0.7) });
    box(ox, 0.82 + bob + oy, 0.29, 0.12, 0.045, 0.05, pal.rarity, alpha);
    glow([ox - 0.2 * s, 0.84 + bob + oy, 0.33], 2.4, 0.9, '#ffffff', 'star');
    sparklesAround(ox, 0.82 + bob + oy, 0.15, 0.42 * s, count(6));
  } else {
    /* Genérico: gema lunar flotando sobre la cabeza con estela */
    const gy = 1.34 + bob + Math.sin(t * 2.2) * 0.07 + oy, r = 0.17 * s;
    const top = [ox, gy + r * 1.55, 0], bot = [ox, gy - r * 1.55, 0];
    for (let i = 0; i < 4; i++) {
      const a1 = rot + t * 1.7 + i * Math.PI / 2, a2 = rot + t * 1.7 + (i + 1) * Math.PI / 2;
      const p1 = [ox + Math.cos(a1) * r, gy, Math.sin(a1) * r];
      const p2 = [ox + Math.cos(a2) * r, gy, Math.sin(a2) * r];
      quad([top, p2, p1, p1], mixColor(pal.c1, '#ffffff', 0.3), alpha, { grad: [mixColor(pal.c1, '#ffffff', 0.55), pal.c0], doubleSided: true });
      quad([bot, p1, p2, p2], pal.c0, alpha, { grad: [pal.c0, mixColor(pal.c0, '#000000', 0.3)], doubleSided: true });
    }
    glow([ox, gy, 0.1], 5, 0.8, pal.rarity, 'star');
    sparklesAround(ox, gy - 0.15, 0, 0.4 * s, count(9));
  }
}

/* ---------- Miniatura por tarjeta: skin real de frente + cosmético ---------- */
function drawCosThumb(canvas, item) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const lowEnd = document.body.classList.contains('low-end');
  const t = 1.4;
  const pal = itemPalette(item, t);
  const type = cosType(item);
  const name = normTxt(item.name);
  ctx.clearRect(0, 0, W, H);
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#080d20'); bg.addColorStop(1, '#05030f');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const cx = W / 2, ground = H - 16;
  const halo = ctx.createRadialGradient(cx, H * 0.48, 6, cx, H * 0.48, W * 0.52);
  halo.addColorStop(0, rgbaOf(pal.rarity, 0.22 + pal.glow * 0.12));
  halo.addColorStop(0.6, rgbaOf(pal.c0, 0.08));
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 26; i++) {
    ctx.globalAlpha = 0.25 + hash01(i * 3 + 1) * 0.6;
    ctx.fillStyle = i % 6 === 0 ? pal.rarity : '#dbe7ff';
    ctx.beginPath(); ctx.arc(hash01(i * 3 + 2) * W, hash01(i * 3 + 3) * H * 0.75, 1.1, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const u = 3.25;                       /* px de pantalla por píxel de skin */
  const top = ground - 32 * u;
  const headTop = top, shoulderY = top + 8 * u;
  const rect = (x, y, w, h, fill) => { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); };
  const gradRect = (x, y, w, h, cTop, cBot, radius) => {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, cTop); g.addColorStop(1, cBot);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, radius || 4); ctx.fill();
  };
  const ringGround = (r, color, width, alpha) => {
    ctx.save();
    ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = width;
    if (!lowEnd) { ctx.shadowColor = color; ctx.shadowBlur = 10 * pal.glow; }
    ctx.beginPath(); ctx.ellipse(cx, ground + 3, r, r * 0.22, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore(); ctx.globalAlpha = 1;
  };
  const burst = (bx, by, n, spread) => {
    for (let i = 0; i < n; i++) {
      const a = i * 2.399, r = (0.3 + hash01(i * 7 + 1) * 0.7) * spread;
      const x = bx + Math.cos(a) * r, y = by + Math.sin(a) * r * 0.8;
      if (i % 5 === 0) sparkle(ctx, x, y, 6, pal.rarity, 0.9, i, lowEnd);
      else glowDot(ctx, x, y, 2.4, i % 2 ? pal.c0 : pal.c1, 0.9 - hash01(i * 7 + 2) * 0.35, lowEnd);
    }
  };

  /* Detrás del personaje */
  if (type === 'capa') {
    ctx.save();
    if (!lowEnd) { ctx.shadowColor = pal.rarity; ctx.shadowBlur = 14 * pal.glow; }
    const g = ctx.createLinearGradient(0, shoulderY, 0, ground);
    g.addColorStop(0, mixColor(pal.c0, '#ffffff', 0.18)); g.addColorStop(1, pal.c1);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx - 22, shoulderY + 2);
    ctx.quadraticCurveTo(cx - 34, ground - 34, cx - 30, ground - 4);
    ctx.quadraticCurveTo(cx - 15, ground - 12, cx, ground - 5);
    ctx.quadraticCurveTo(cx + 15, ground - 12, cx + 30, ground - 4);
    ctx.quadraticCurveTo(cx + 34, ground - 34, cx + 22, shoulderY + 2);
    ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = pal.rarity; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
    sparkle(ctx, cx, shoulderY + 34, 8, pal.rarity, 0.95, 0.4, lowEnd);
  }
  if (type === 'alas') {
    [-1, 1].forEach((side) => {
      for (let i = 0; i < 4; i++) {
        const f = i / 3;
        const g = ctx.createLinearGradient(cx, shoulderY, cx + side * 86, ground);
        g.addColorStop(0, mixColor(pal.c1, '#ffffff', 0.35)); g.addColorStop(1, pal.c0);
        ctx.save();
        if (!lowEnd) { ctx.shadowColor = pal.rarity; ctx.shadowBlur = 10 * pal.glow; }
        ctx.fillStyle = g; ctx.globalAlpha = 0.95 - f * 0.15;
        ctx.beginPath();
        ctx.moveTo(cx + side * 12, shoulderY + 8 + f * 26);
        ctx.quadraticCurveTo(cx + side * (58 + f * 18), shoulderY - 26 + f * 34, cx + side * (84 - f * 10), shoulderY + 6 + f * 44);
        ctx.quadraticCurveTo(cx + side * 52, shoulderY + 30 + f * 30, cx + side * 14, shoulderY + 34 + f * 22);
        ctx.closePath(); ctx.fill();
        ctx.restore();
        glowDot(ctx, cx + side * (84 - f * 10), shoulderY + 6 + f * 44, 2.4, pal.rarity, 0.9, lowEnd);
      }
    });
    ctx.globalAlpha = 1;
  }
  if (type === 'mochila') {
    gradRect(cx - 34, shoulderY + 2, 68, 66, mixColor(pal.c0, '#ffffff', 0.25), pal.c0, 10);
    gradRect(cx - 18, shoulderY + 22, 36, 34, mixColor(pal.c1, '#ffffff', 0.35), pal.c1, 7);
    ctx.strokeStyle = rgbaOf(pal.rarity, 0.8); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(cx - 34, shoulderY + 2, 68, 66, 10); ctx.stroke();
  }
  if (type === 'aura' || type === 'efecto' || type === 'emote') {
    ringGround(66, pal.rarity, 2.6, 0.95);
    ringGround(50, pal.c0, 1.6, 0.7);
    for (let i = 0; i < Math.round(22 * pal.mul); i++) {
      const a = i / 22 * Math.PI * 2;
      const x = cx + Math.cos(a) * 60, y = H * 0.52 + Math.sin(a) * 52;
      if (i % 5 === 0) sparkle(ctx, x, y, 6, pal.rarity, 0.9, a, lowEnd);
      else glowDot(ctx, x, y, 2.3, i % 2 ? pal.c0 : pal.c1, 0.55 + (i % 5) * 0.1, lowEnd);
    }
  }
  if (type === 'muerte') burst(cx, H * 0.52, Math.round(30 * pal.mul), 62);
  if (type === 'kill') burst(cx + 68, H * 0.55, Math.round(24 * pal.mul), 42);

  /* Sombra + personaje con su skin real */
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  ctx.beginPath(); ctx.ellipse(cx, ground + 3, 34, 7, 0, 0, Math.PI * 2); ctx.fill();
  if (!drawFrontSkin(ctx, cx, top, u)) {
    if (!pendingThumbs.some((p) => p.canvas === canvas)) pendingThumbs.push({ canvas, item });
  }
  ringGround(58, pal.rarity, 1.6, 0.55);

  /* Encima / al lado según tipo */
  if (type === 'sombrero') {
    if (/aureola|halo/.test(name)) {
      ctx.save();
      ctx.strokeStyle = pal.rarity; ctx.lineWidth = 3.4;
      if (!lowEnd) { ctx.shadowColor = pal.rarity; ctx.shadowBlur = 14 * pal.glow; }
      ctx.beginPath(); ctx.ellipse(cx, headTop - 9, 24, 7, -0.08, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      sparkle(ctx, cx + 24, headTop - 12, 6, pal.rarity, 0.95, 0.5, lowEnd);
    } else if (/corona|crown/.test(name)) {
      gradRect(cx - 19, headTop - 12, 38, 13, mixColor(pal.c0, '#ffffff', 0.45), pal.c0, 3);
      for (let i = 0; i < 5; i++) {
        const x = cx - 16 + i * 8;
        ctx.fillStyle = pal.c0;
        ctx.beginPath(); ctx.moveTo(x - 3.4, headTop - 11); ctx.lineTo(x, headTop - 24); ctx.lineTo(x + 3.4, headTop - 11); ctx.closePath(); ctx.fill();
        glowDot(ctx, x, headTop - 25, 2, i % 2 ? pal.rarity : pal.c1, 0.95, lowEnd);
      }
      sparkle(ctx, cx, headTop - 6, 6, pal.rarity, 0.95, 0.3, lowEnd);
    } else if (/gorra|cap/.test(name)) {
      gradRect(cx - 18, headTop - 8, 36, 12, mixColor(pal.c0, '#ffffff', 0.3), pal.c0, 6);
      gradRect(cx - 14, headTop + 2, 34, 5, pal.c1, mixColor(pal.c1, '#000000', 0.2), 3);
      sparkle(ctx, cx + 12, headTop - 10, 5.5, pal.rarity, 0.9, 0.4, lowEnd);
    } else {
      gradRect(cx - 27, headTop - 3, 54, 7, mixColor(pal.c0, '#ffffff', 0.3), pal.c0, 4);
      ctx.save();
      const g = ctx.createLinearGradient(0, headTop - 34, 0, headTop);
      g.addColorStop(0, pal.c1); g.addColorStop(1, pal.c0);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(cx - 16, headTop - 2); ctx.lineTo(cx + 7, headTop - 36); ctx.lineTo(cx + 17, headTop - 2);
      ctx.closePath(); ctx.fill();
      ctx.restore();
      rect(cx - 17, headTop - 9, 35, 6, pal.rarity);
      sparkle(ctx, cx + 9, headTop - 38, 7, pal.rarity, 0.95, 0.4, lowEnd);
    }
  }
  if (type === 'mascara') {
    gradRect(cx - 15, headTop + 3, 30, 23, mixColor(pal.c0, '#ffffff', 0.35), mixColor(pal.c0, '#000000', 0.2), 7);
    ctx.strokeStyle = rgbaOf(pal.rarity, 0.85); ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.roundRect(cx - 15, headTop + 3, 30, 23, 7); ctx.stroke();
    rect(cx - 10, headTop + 11, 7, 4.5, '#05070f'); rect(cx + 3, headTop + 11, 7, 4.5, '#05070f');
    glowDot(ctx, cx - 6.5, headTop + 13, 1.8, pal.rarity, 0.95, lowEnd);
    glowDot(ctx, cx + 6.5, headTop + 13, 1.8, pal.rarity, 0.95, lowEnd);
    rect(cx - 6, headTop + 21, 12, 2.6, pal.rarity);
    sparkle(ctx, cx, headTop + 1, 5.5, pal.rarity, 0.9, 0.3, lowEnd);
  }
  if (type === 'mascota') {
    const px = cx + 52, py = ground - 30;
    for (let i = 1; i <= 6; i++) glowDot(ctx, px - i * 7, py + 14 + i * 2.4, 2.4 - i * 0.25, i % 2 ? pal.c1 : pal.rarity, 0.8 - i * 0.1, lowEnd);
    gradRect(px - 16, py - 14, 32, 28, mixColor(pal.c0, '#ffffff', 0.3), pal.c0, 8);
    gradRect(px - 9, py + 1, 18, 12, mixColor(pal.c1, '#ffffff', 0.3), pal.c1, 5);
    rect(px - 13, py - 24, 7, 11, pal.c0); rect(px + 6, py - 24, 7, 11, pal.c0);
    glowDot(ctx, px - 9.5, py - 26, 2, pal.rarity, 0.95, lowEnd);
    glowDot(ctx, px + 9.5, py - 26, 2, pal.rarity, 0.95, lowEnd);
    glowDot(ctx, px - 6, py - 5, 2.6, '#101426', 1, true);
    glowDot(ctx, px + 6, py - 5, 2.6, '#101426', 1, true);
    glowDot(ctx, px - 5, py - 6.4, 1, '#ffffff', 0.95, true);
    glowDot(ctx, px + 7, py - 6.4, 1, '#ffffff', 0.95, true);
    sparkle(ctx, px + 18, py - 18, 5.5, pal.rarity, 0.9, 0.5, lowEnd);
  }
  if (type === 'accesorio') {
    const px = cx + 62, py = 42;
    for (let i = 1; i <= 7; i++) glowDot(ctx, px - i * 8, py + i * 4.4, 2.6 - i * 0.24, i % 2 ? pal.c0 : pal.rarity, 0.85 - i * 0.1, lowEnd);
    glowDot(ctx, px, py, 8, pal.c0, 0.75, lowEnd);
    const g = ctx.createRadialGradient(px - 4, py - 5, 2, px, py, 13);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, mixColor(pal.c1, '#ffffff', 0.3)); g.addColorStop(1, pal.c0);
    ctx.save();
    if (!lowEnd) { ctx.shadowColor = pal.rarity; ctx.shadowBlur = 16 * pal.glow; }
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(px, py, 12, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = pal.rarity; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.ellipse(px, py, 19, 6.4, -0.45, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    sparkle(ctx, px + 13, py - 12, 6, pal.rarity, 0.95, 0.4, lowEnd);
  }
  if (type === 'badge') {
    glowDot(ctx, cx - 62, 46, 10, pal.rarity, 0.5, lowEnd);
    drawShield(ctx, cx - 62, 46, 20, pal, t, lowEnd);
    sparkle(ctx, cx - 38, 30, 5.5, pal.c1, 0.85, 0.3, lowEnd);
  }
  if (type === 'muerte') {
    drawGhost(ctx, cx + 52, 44, 21, pal.c0, 0.96, t, lowEnd);
    ringGround(64, pal.rarity, 2.2, 0.8);
  }
  if (type === 'kill') {
    drawLightning(ctx, cx + 68, 8, ground - 6, pal.rarity, t, lowEnd);
    ctx.save();
    ctx.strokeStyle = pal.rarity; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    if (!lowEnd) { ctx.shadowColor = pal.rarity; ctx.shadowBlur = 12 * pal.glow; }
    ctx.beginPath(); ctx.arc(cx + 68, H * 0.52, 17, 0.4, 0.4 + Math.PI * 1.45); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx + 68, H * 0.52, 17, 0.4 + Math.PI, 0.4 + Math.PI * 2.45); ctx.stroke();
    [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([dx, dy]) => {
      ctx.beginPath();
      ctx.moveTo(cx + 68 + dx * 10, H * 0.52 + dy * 10);
      ctx.lineTo(cx + 68 + dx * 22, H * 0.52 + dy * 22);
      ctx.stroke();
    });
    ctx.restore();
    ringGround(64, pal.rarity, 2, 0.7);
  }
  if (type === 'emote') {
    ctx.save();
    ctx.font = '700 19px system-ui, sans-serif'; ctx.textAlign = 'center';
    [['♪', cx - 52, 40], ['♫', cx + 54, 34], ['♪', cx + 66, 66], ['♬', cx - 66, 72]].forEach(([glyph, x, y], i) => {
      if (!lowEnd) { ctx.shadowColor = pal.rarity; ctx.shadowBlur = 12 * pal.glow; }
      ctx.fillStyle = i % 2 ? pal.c0 : pal.rarity;
      ctx.fillText(glyph, x, y);
    });
    ctx.restore();
    sparkle(ctx, cx - 40, 22, 6, pal.rarity, 0.9, 0.4, lowEnd);
    sparkle(ctx, cx + 42, 58, 5, pal.c1, 0.85, -0.3, lowEnd);
  }
  if (type === 'meme') {
    const msg = (item.definition && item.definition.text) || item.name;
    drawBubble(ctx, cx, 6, msg, pal, t, lowEnd, W - 36);
    for (let i = 0; i < Math.round(14 * pal.mul); i++) {
      const x = 18 + hash01(i * 7 + 1) * (W - 36), y = 52 + hash01(i * 7 + 2) * (H - 66);
      if (i % 3 === 0) sparkle(ctx, x, y, 5, pal.rarity, 0.85, i, lowEnd);
      else glowDot(ctx, x, y, 2, i % 2 ? pal.c0 : pal.c1, 0.8, lowEnd);
    }
  }
  if (type === 'efecto') burst(cx, ground - 8, Math.round(18 * pal.mul), 58);
  if (type === 'aura') {
    sparkle(ctx, cx - 58, 34, 6.5, pal.rarity, 0.9, 0.4, lowEnd);
    sparkle(ctx, cx + 60, 52, 5.5, pal.c1, 0.85, -0.3, lowEnd);
  }
  /* Marco de rareza */
  ctx.save();
  ctx.strokeStyle = rgbaOf(pal.rarity, 0.35 + pal.glow * 0.3);
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(1.5, 1.5, W - 3, H - 3, 10); ctx.stroke();
  ctx.restore();
}
