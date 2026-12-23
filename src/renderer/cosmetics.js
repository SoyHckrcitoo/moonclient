'use strict';
/* Moon Cosmetics + Moon AI Studio — TODO gratis, cero pagos.
   Sin precios, sin monedas, sin comprar: catálogo gratuito, equipar, favoritos,
   presets, badges, generación/edición con IA y galería local.
   Visor 3D propio en canvas: personaje voxel dibujado por código. */

const COS_TYPES = [
  ['capa', 'Capa'], ['alas', 'Alas'], ['sombrero', 'Sombrero / corona'],
  ['aura', 'Aura'], ['mascota', 'Mascota'], ['estela', 'Estela'],
  ['bufanda', 'Bufanda'], ['gafas', 'Gafas'], ['emote', 'Emote'], ['otro', 'Otro'],
];
const cos = {
  tab: 'catalog', loaded: false, loading: false, error: null,
  catalog: [], inventory: { unlocked: [], equipped: {}, favorites: [], presets: [], history: [] },
  badges: null, gallery: null,
  filters: { query: '', category: '', rarity: '', favorites: false },
  previewId: null, aiResult: null, aiError: null, aiBusy: false, editingId: null,
  ai: { prompt: '', type: 'capa' },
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
    || (cos.aiResult && cos.aiResult.id === id ? cos.aiResult : null);
}
function itemColor(item) {
  if (cos.editingId && item && item.id === cos.editingId) return cos.options.color;
  const c = item && (item.color || (Array.isArray(item.colors) && item.colors[0]));
  return /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#7cc4ff';
}

async function loadCosmetics(force) {
  if (cos.loading || (cos.loaded && !force)) return;
  cos.loading = true; cos.error = null;
  try {
    const [catalog, inventory] = await Promise.all([
      invoke('cosmetics:catalog', {}),
      invoke('cosmetics:inventory'),
    ]);
    cos.catalog = asArray(catalog, 'items');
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

function renderCosmetics() {
  const root = $('#section-cosmetics');
  root.innerHTML = `
    <div class="section-head"><div><h1>Moon Cosmetics</h1>
      <p class="subtitle">Capas, alas, auras, mascotas y más. <strong>Todo gratis, para siempre:</strong>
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
          Vista previa orientativa dibujada por código en el launcher; en juego la renderiza el mod de MoonClient.</p>
      </div>
      <div>
        <div class="cos-tabs" role="tablist">
          ${[['catalog', 'sparkles', 'Catálogo'], ['equipped', 'check', 'Equipados y presets'],
             ['badges', 'eye', 'Badges'], ['studio', 'wand', 'Moon AI Studio'], ['gallery', 'library', 'Galería']]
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
     studio: drawStudio, gallery: drawGallery }[cos.tab] || drawCatalog)(body);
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
}

/* ---------- Catálogo ---------- */
function drawCatalog(body) {
  const f = cos.filters;
  const categories = Array.from(new Set(cos.catalog.map((i) => i.category).filter(Boolean))).sort();
  const rarities = Array.from(new Set(cos.catalog.map((i) => i.rarity).filter(Boolean)));
  const q = normTxt(f.query);
  const items = cos.catalog.filter((i) =>
    (!f.category || i.category === f.category)
    && (!f.rarity || i.rarity === f.rarity)
    && (!f.favorites || isFavorite(i.id))
    && (!q || normTxt(i.name + ' ' + (i.description || '') + ' ' + (i.category || '')).includes(q)));
  body.innerHTML = `
    <div class="lib-toolbar">
      <div class="search-box">${icon('search')}
        <input class="input" id="cos-query" placeholder="Buscar cosméticos…" value="${esc(f.query)}" aria-label="Buscar cosméticos"></div>
      <button class="btn ${f.favorites ? 'btn-primary' : 'btn-ghost'}" id="cos-fav-filter">${icon('heart')}Favoritos</button>
      <button class="btn btn-ghost" id="cos-refresh" title="Recargar catálogo">${icon('refresh')}</button>
    </div>
    <div class="lib-filters">
      <select class="input" id="cos-category" aria-label="Categoría">
        <option value="">Todas las categorías</option>
        ${categories.map((c) => `<option ${f.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
      <select class="input" id="cos-rarity" aria-label="Rareza">
        <option value="">Toda rareza</option>
        ${rarities.map((r) => `<option ${f.rarity === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select>
      <span class="badge ok" style="align-self:center">${items.length} cosméticos · todos gratis</span>
    </div>
    ${items.length ? `<div class="cos-grid">${items.map((i) => cosCardHtml(i)).join('')}</div>`
      : `<div class="empty"><strong>${cos.catalog.length ? 'Nada con esos filtros' : 'El catálogo está vacío'}</strong>
         ${cos.catalog.length ? 'Prueba con otra búsqueda o quita filtros.' : 'Cuando el catálogo tenga cosméticos aparecerán aquí, gratis. También puedes crear el tuyo en Moon AI Studio.'}</div>`}`;
  const query = $('#cos-query', body);
  query.addEventListener('input', () => {
    cos.filters.query = query.value;
    const pos = query.selectionStart;
    drawCatalog(body);
    const q2 = $('#cos-query', body); q2.focus(); q2.setSelectionRange(pos, pos);
  });
  $('#cos-category', body).addEventListener('change', (e) => { cos.filters.category = e.target.value; drawCatalog(body); });
  $('#cos-rarity', body).addEventListener('change', (e) => { cos.filters.rarity = e.target.value; drawCatalog(body); });
  $('#cos-fav-filter', body).addEventListener('click', () => { cos.filters.favorites = !cos.filters.favorites; drawCatalog(body); });
  $('#cos-refresh', body).addEventListener('click', () => loadCosmetics(true));
  bindCosCards(body);
}
function cosCardHtml(item) {
  const equipped = isEquipped(item.id), locked = isLocked(item);
  const colors = Array.isArray(item.colors) ? item.colors.filter((c) => /^#[0-9a-f]{3,8}$/i.test(c)) : [];
  return `<div class="card cos-card ${equipped ? 'equipped' : ''} ${cos.previewId === item.id ? 'previewing' : ''}"
      data-cos-card="${esc(item.id)}" tabindex="0" role="button" aria-label="Ver ${esc(item.name)} en el visor">
    <div class="cos-icon">${item.icon && /^(data:|https:)/.test(item.icon)
      ? `<img src="${esc(item.icon)}" alt="">` : icon('sparkles')}</div>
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
  $$('[data-cos-card]', body).forEach((card) => {
    const preview = () => { cos.previewId = card.dataset.cosCard; drawCosmetics(); };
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
    <div class="notice info">${icon('library')}<p>Esta es tu galería <strong>local</strong>: tus creaciones y los
      cosméticos que importes de amigos. Una galería pública necesita servidor y aún no existe; no te lo fingimos.</p>
      <button class="btn btn-ghost btn-sm" id="gallery-import">${icon('download')}Importar .mooncosmetic</button></div>
    ${items.length ? `<div class="cos-grid">${items.map((i) => `
      <div class="card cos-card ${isEquipped(i.id) ? 'equipped' : ''} ${cos.previewId === i.id ? 'previewing' : ''}"
          data-cos-card="${esc(i.id)}" tabindex="0" role="button">
        <div class="cos-icon">${i.icon && /^(data:|https:)/.test(i.icon) ? `<img src="${esc(i.icon)}" alt="">` : icon('wand')}</div>
        <div class="cos-name">${esc(i.name || i.id)}</div>
        <div class="cos-desc">${esc(i.description || i.prompt || '')}</div>
        <div class="cos-meta"><span class="badge rarity ${rarityClass(i.rarity)}">${esc(i.rarity || 'Creación propia')}</span>
          <span class="badge">${esc(i.category || i.type || 'Cosmético')}</span><span class="badge ok">Gratis</span></div>
        <div class="cos-actions">
          ${isEquipped(i.id)
            ? `<button class="btn btn-ghost btn-sm" data-cos-unequip="${esc(cosSlot(i))}">${icon('x')}Quitar</button>`
            : `<button class="btn btn-primary btn-sm" data-cos-equip="${esc(i.id)}">${icon('check')}Equipar</button>`}
          <button class="icon-btn" title="Editar en Moon AI Studio" data-gallery-edit="${esc(i.id)}">${icon('sliders')}</button>
          <button class="icon-btn" title="Exportar .mooncosmetic" data-gallery-export="${esc(i.id)}">${icon('download')}</button>
        </div>
      </div>`).join('')}</div>`
    : `<div class="empty"><strong>Tu galería está vacía</strong>Crea tu primer cosmético en Moon AI Studio o importa uno de un amigo.</div>`}`;
  $('#gallery-import', body).addEventListener('click', importCosmetic);
  bindCosCards(body);
  $$('[data-gallery-edit]', body).forEach((b) => b.addEventListener('click', () => {
    cos.editingId = b.dataset.galleryEdit;
    cos.previewId = cos.editingId;
    cos.tab = 'studio';
    renderCosmetics();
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

/* ---------- Moon AI Studio ---------- */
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
function drawStudio(body) {
  const editing = cos.editingId ? findCosItem(cos.editingId) : null;
  const galleryItems = asArray(cos.gallery, 'items');
  body.innerHTML = `
    <div class="card" style="margin-bottom:16px">
      <h3>${icon('wand')} Moon AI Studio</h3>
      <p class="hint" style="margin:6px 0 14px">Describe el cosmético y la IA genera su textura y definición, guardadas en tu galería.
        Gratis, sin límites de pago. Si el contenido no pasa la moderación, verás el motivo exacto.</p>
      <div class="field"><label>Describe tu cosmético</label>
        <textarea class="input" id="ai-prompt" maxlength="400"
          placeholder="Ej. capa negra con luna creciente morada y estrellas pequeñas">${esc(cos.ai.prompt)}</textarea></div>
      <div class="row">
        <div class="field"><label>Tipo</label><select class="input" id="ai-type">
          ${COS_TYPES.map(([v, l]) => `<option value="${v}" ${cos.ai.type === v ? 'selected' : ''}>${l}</option>`).join('')}
        </select></div>
        <button class="btn btn-primary" id="ai-generate" ${cos.aiBusy ? 'disabled' : ''} style="padding:12px 22px">
          ${cos.aiBusy ? '<span class="spinner"></span>Generando…' : icon('sparkles') + 'Generar gratis'}</button>
      </div>
      ${cos.aiError ? `<div class="moderation-box">${esc(cos.aiError)}</div>` : ''}
      ${cos.aiResult ? `<div class="card" style="margin-top:16px;border-color:rgba(74,222,128,.45)">
        <div style="display:flex;gap:15px;align-items:center">
          <div class="cos-icon" style="width:84px;height:84px;margin:0;flex:none">
            ${cos.aiResult.icon && /^(data:|https:)/.test(cos.aiResult.icon)
              ? `<img src="${esc(cos.aiResult.icon)}" alt="">` : icon('sparkles')}</div>
          <div style="flex:1;min-width:0"><strong style="font-size:16px">${esc(cos.aiResult.name || 'Cosmético generado')}</strong>
            <div style="color:var(--muted);font-size:13px">${esc(cos.aiResult.description || cos.ai.prompt)}</div>
            <div class="cos-meta" style="margin-bottom:0">
              <span class="badge rarity ${rarityClass(cos.aiResult.rarity)}">${esc(cos.aiResult.rarity || 'Creación propia')}</span>
              <span class="badge ok">Gratis · en tu galería</span></div></div>
        </div>
        <div class="row" style="margin-top:14px">
          <button class="btn btn-primary btn-sm" id="ai-result-equip">${icon('check')}Equipar</button>
          <button class="btn btn-ghost btn-sm" id="ai-result-edit">${icon('sliders')}Editar</button>
          <button class="btn btn-ghost btn-sm" id="ai-result-export">${icon('download')}Exportar</button>
        </div></div>` : ''}
    </div>
    <div class="card">
      <h3>${icon('sliders')} Editor</h3>
      <p class="hint" style="margin:6px 0 13px">Ajusta color, intensidad, escala, rotación, posición, velocidad y transparencia.
        El visor de la izquierda lo muestra en directo${editing ? ` sobre «${esc(editing.name)}»` : ''}.</p>
      <div class="row" style="margin-bottom:8px">
        <div class="field" style="margin:0"><label>Cosmético a editar</label>
          <select class="input" id="ai-edit-select">
            <option value="">— Elige de tu galería —</option>
            ${galleryItems.map((i) => `<option value="${esc(i.id)}" ${cos.editingId === i.id ? 'selected' : ''}>${esc(i.name || i.id)}</option>`).join('')}
          </select></div>
        <button class="btn btn-ghost" id="ai-edit-load">${icon('refresh')}Cargar galería</button>
      </div>
      ${optionsHtml()}
      <div class="row" style="margin-top:6px">
        <button class="btn btn-primary" id="ai-edit-save" ${editing ? '' : 'disabled'}>
          ${icon('check')}${editing ? 'Guardar cambios en «' + esc(editing.name) + '»' : 'Elige un cosmético para guardar'}</button>
        ${editing ? `<button class="btn btn-ghost" id="ai-edit-cancel">Dejar de editar</button>` : ''}
      </div>
    </div>`;
  $('#ai-prompt', body).addEventListener('input', (e) => { cos.ai.prompt = e.target.value; });
  $('#ai-type', body).addEventListener('change', (e) => { cos.ai.type = e.target.value; });
  bindOptions(body);
  $('#ai-generate', body).addEventListener('click', generateCosmetic);
  const equipBtn = $('#ai-result-equip', body);
  if (equipBtn) equipBtn.addEventListener('click', () => equipCosmetic(cos.aiResult.id, equipBtn));
  const editBtn = $('#ai-result-edit', body);
  if (editBtn) editBtn.addEventListener('click', () => {
    cos.editingId = cos.aiResult.id; cos.previewId = cos.aiResult.id; drawCosmetics();
  });
  const exportBtn = $('#ai-result-export', body);
  if (exportBtn) exportBtn.addEventListener('click', () => exportCosmetic(cos.aiResult.id));
  $('#ai-edit-select', body).addEventListener('change', (e) => {
    cos.editingId = e.target.value || null;
    if (cos.editingId) cos.previewId = cos.editingId;
    drawCosmetics();
  });
  $('#ai-edit-load', body).addEventListener('click', async () => {
    cos.gallery = null;
    const r = await act(() => invoke('cosmetics:gallery'));
    if (r !== undefined) { cos.gallery = r; drawCosmetics(); }
  });
  const saveBtn = $('#ai-edit-save', body);
  if (saveBtn && editing) saveBtn.addEventListener('click', async () => {
    saveBtn.disabled = true; saveBtn.innerHTML = '<span class="spinner"></span>Guardando…';
    const r = await act(() => invoke('cosmetics:aiEdit', {
      itemId: cos.editingId, options: Object.assign({}, cos.options),
    }), 'Cambios guardados');
    if (r !== undefined) {
      if (r && r.id) {
        const idx = asArray(cos.gallery, 'items').findIndex((i) => i.id === r.id);
        if (idx >= 0 && cos.gallery && Array.isArray(cos.gallery.items)) cos.gallery.items[idx] = r;
        if (cos.aiResult && cos.aiResult.id === r.id) cos.aiResult = r;
      }
      drawCosmetics();
    } else { saveBtn.disabled = false; saveBtn.innerHTML = icon('check') + 'Guardar cambios'; }
  });
  const cancelBtn = $('#ai-edit-cancel', body);
  if (cancelBtn) cancelBtn.addEventListener('click', () => { cos.editingId = null; drawCosmetics(); });
}
async function generateCosmetic() {
  const prompt = cos.ai.prompt.trim();
  if (!prompt) { toast('Describe primero el cosmético que quieres', 'err'); return; }
  cos.aiBusy = true; cos.aiError = null; drawCosmetics();
  try {
    const result = await invoke('cosmetics:aiGenerate', {
      prompt, type: cos.ai.type, options: Object.assign({}, cos.options),
    });
    cos.aiResult = result && result.item ? result.item : result;
    if (cos.aiResult && cos.aiResult.id) cos.previewId = cos.aiResult.id;
    cos.gallery = null;
    toast('Cosmético generado y guardado en tu galería', 'ok');
  } catch (e) {
    /* Moderación u otro error: se muestra tal cual viene del IPC. */
    cos.aiError = e.message;
    toast(e.message, 'err');
  }
  cos.aiBusy = false;
  if (state.section === 'cosmetics') drawCosmetics();
}

/* ---------- Visor 3D propio (canvas, personaje voxel por código) ---------- */
const viewer = { rotY: -0.5, rotX: 0.12, zoom: 1, autoSpin: false, raf: null, dragging: false };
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
  const ctx = canvas.getContext('2d');
  const pointers = new Map();
  let lastX = 0, lastY = 0, lastDist = 0;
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
      lastDist = dist; return;
    }
    viewer.rotY += (e.clientX - lastX) * 0.012;
    viewer.rotX = Math.min(1.1, Math.max(-0.7, viewer.rotX + (e.clientY - lastY) * 0.008));
    lastX = e.clientX; lastY = e.clientY;
  };
  const endPointer = (e) => { pointers.delete(e.pointerId); lastDist = 0; viewer.dragging = pointers.size > 0; };
  canvas.onpointerup = endPointer;
  canvas.onpointercancel = endPointer;
  canvas.onwheel = (e) => {
    e.preventDefault();
    viewer.zoom = Math.min(2.4, Math.max(0.55, viewer.zoom * (e.deltaY < 0 ? 1.09 : 0.92)));
  };
  const frame = (now) => {
    if (!document.body.contains(canvas) || state.section !== 'cosmetics') { viewer.raf = null; return; }
    drawViewer(ctx, canvas, now / 1000);
    viewer.raf = requestAnimationFrame(frame);
  };
  viewer.raf = requestAnimationFrame(frame);
}
function stopViewer() {
  if (viewer.raf) cancelAnimationFrame(viewer.raf);
  viewer.raf = null;
}
window.__moonViewerStop = stopViewer;

function drawViewer(ctx, canvas, t) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
    canvas.width = w * dpr; canvas.height = h * dpr;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  /* Fondo: suelo lunar discreto */
  ctx.fillStyle = '#04060b'; ctx.fillRect(0, 0, w, h);
  const lowEnd = document.body.classList.contains('low-end');
  if (!lowEnd) {
    ctx.fillStyle = 'rgba(238,244,255,.5)';
    for (let i = 0; i < 42; i++) {
      const sx = (i * 137.5) % w, sy = (i * 89.3) % (h * 0.72);
      ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(t * 0.7 + i));
      ctx.fillRect(sx, sy, 1.6, 1.6);
    }
    ctx.globalAlpha = 1;
  }
  if (viewer.autoSpin && !viewer.dragging) viewer.rotY += 0.008;
  const speed = Math.max(0, cos.options.speed);
  const tt = t * speed;
  const bob = Math.sin(tt * 2) * 0.03;
  const scale = Math.min(w, h) * 0.30 * viewer.zoom;
  const cx = w / 2, cy = h * 0.54;
  const cosY = Math.cos(viewer.rotY), sinY = Math.sin(viewer.rotY);
  const cosX = Math.cos(viewer.rotX), sinX = Math.sin(viewer.rotX);
  const toView = (p) => {
    const [x, y, z] = p;
    const x1 = x * cosY + z * sinY, z1 = -x * sinY + z * cosY;
    return [x1, y * cosX - z1 * sinX, y * sinX + z1 * cosX]; /* +z hacia el espectador */
  };
  const project = (p) => {
    const [x, y, z] = toView(p);
    const persp = 3.4 / Math.max(1.2, 3.4 - z);
    return [cx + x * scale * persp, cy - y * scale * persp, z];
  };
  /* Sombra/suelo */
  const ground = project([0, -1.28, 0]);
  ctx.fillStyle = 'rgba(124,196,255,.10)';
  ctx.beginPath(); ctx.ellipse(ground[0], ground[1], scale * 0.85, scale * 0.20, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(124,196,255,.28)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.ellipse(ground[0], ground[1], scale * 0.85, scale * 0.20, 0, 0, Math.PI * 2); ctx.stroke();

  const faces = [];
  const quad = (pts, color, alpha) => {
    const proj = pts.map(project);
    faces.push({ proj, depth: proj.reduce((a, p) => a + p[2], 0) / proj.length,
      color, alpha, raw: String(color).startsWith('rgba') });
  };
  const box = (x, y, z, bw, bh, bd, color, alpha) => {
    const x0 = x - bw / 2, x1 = x + bw / 2, y0 = y - bh / 2, y1 = y + bh / 2, z0 = z - bd / 2, z1 = z + bd / 2;
    const F = [
      [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], 1.0,   /* frente */
      [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], 0.55,  /* espalda */
      [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], 1.18,  /* arriba */
      [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], 0.42,  /* abajo */
      [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], 0.78,  /* derecha */
      [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], 0.66,  /* izquierda */
    ];
    for (let i = 0; i < F.length; i += 2) {
      const pts = F[i], proj = pts.map(project);
      /* Culling por orden de giro en pantalla */
      const area = (proj[1][0] - proj[0][0]) * (proj[2][1] - proj[0][1])
                 - (proj[1][1] - proj[0][1]) * (proj[2][0] - proj[0][0]);
      if (area <= 0) continue;
      faces.push({ proj, depth: proj.reduce((a, p) => a + p[2], 0) / 4,
        color: shade(color, F[i + 1], alpha == null ? 1 : alpha), raw: true });
    }
  };

  /* Personaje voxel: pelo negro, cuernos morados, ropa negra con acentos morados */
  const skin = '#d9a066', hair = '#14161c', hoodie = '#1b1e28', accentC = '#9d7bff', pants = '#232733', shoe = '#eef4ff';
  const swing = Math.sin(tt * 2) * 0.05;
  box(-0.14, -0.92 + bob, swing, 0.24, 0.72, 0.26, pants);          /* pierna izq */
  box(0.14, -0.92 + bob, -swing, 0.24, 0.72, 0.26, pants);          /* pierna der */
  box(-0.14, -1.24 + bob, swing + 0.03, 0.26, 0.12, 0.34, shoe);
  box(0.14, -1.24 + bob, -swing + 0.03, 0.26, 0.12, 0.34, shoe);
  box(0, -0.18 + bob, 0, 0.62, 0.78, 0.34, hoodie);                  /* torso */
  box(0, -0.18 + bob, 0.175, 0.16, 0.6, 0.02, accentC);              /* cremallera/acento */
  box(-0.43, -0.22 + bob, -swing, 0.22, 0.7, 0.24, hoodie);          /* brazo izq */
  box(0.43, -0.22 + bob, swing, 0.22, 0.7, 0.24, hoodie);            /* brazo der */
  box(-0.43, -0.62 + bob, -swing, 0.2, 0.14, 0.22, skin);
  box(0.43, -0.62 + bob, swing, 0.2, 0.14, 0.22, skin);
  box(0, 0.52 + bob, 0, 0.56, 0.56, 0.54, skin);                      /* cabeza */
  box(0, 0.86 + bob, -0.02, 0.62, 0.18, 0.6, hair);
  box(0, 0.74 + bob, 0.26, 0.6, 0.16, 0.08, hair); /* flequillo */                   /* pelo arriba */
  box(0, 0.58 + bob, -0.26, 0.6, 0.5, 0.08, hair);                    /* pelo detrás */
  box(-0.2, 0.95 + bob, 0.08, 0.1, 0.24, 0.1, accentC);              /* cuerno izq */
  box(0.2, 0.95 + bob, 0.08, 0.1, 0.24, 0.1, accentC);               /* cuerno der */
  box(-0.14, 0.54 + bob, 0.28, 0.09, 0.13, 0.02, '#14161c');         /* ojos */
  box(0.14, 0.54 + bob, 0.28, 0.09, 0.13, 0.02, '#14161c');
  box(0, 0.36 + bob, 0.28, 0.16, 0.045, 0.02, '#8a5a3b');            /* boca */

  /* Cosméticos: equipados + vista previa (sustituye su hueco) */
  const shown = {};
  Object.entries(equippedMap()).forEach(([slot, id]) => {
    const item = findCosItem(id); if (item) shown[cosType(item)] = item;
  });
  const preview = cos.previewId ? findCosItem(cos.previewId) : null;
  if (preview) shown[cosType(preview)] = preview;
  const particles = [];
  Object.values(shown).forEach((item) =>
    drawCosmetic3D(item, { box, quad, particles, t: tt, bob, project }));
  if (cos.editingId && !shown[cosType(findCosItem(cos.editingId) || {})]) {
    const item = findCosItem(cos.editingId);
    if (item) drawCosmetic3D(item, { box, quad, particles, t: tt, bob, project });
  }

  const drawParticles = (list) => list.forEach((p) => {
    const proj = project(p.pos);
    ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(proj[0], proj[1], Math.max(1, p.size * scale * 0.02), 0, Math.PI * 2); ctx.fill();
  });
  particles.sort((a, b) => a.depth - b.depth);
  drawParticles(particles.filter((p) => p.depth < -0.05)); /* detrás del cuerpo */
  ctx.globalAlpha = 1;
  faces.sort((a, b) => a.depth - b.depth); /* lejos primero */
  faces.forEach((f) => {
    ctx.beginPath();
    f.proj.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
    ctx.closePath();
    ctx.fillStyle = f.raw ? f.color : shade(f.color, 1, f.alpha == null ? 1 : f.alpha);
    ctx.fill();
    ctx.strokeStyle = 'rgba(4,6,11,.35)'; ctx.lineWidth = 1; ctx.stroke();
  });
  drawParticles(particles.filter((p) => p.depth >= -0.05));
  ctx.globalAlpha = 1;
}

function drawCosmetic3D(item, env) {
  const { box, quad, particles, t, bob } = env;
  const editing = cos.editingId === item.id || cos.previewId === item.id;
  const o = editing ? cos.options
    : { color: itemColor(item), intensity: 70, scale: 1, rotation: 0, positionX: 0, positionY: 0, opacity: 100 };
  const color = o.color, alpha = Math.max(0.08, o.opacity / 100);
  const s = o.scale, ox = o.positionX / 120, oy = o.positionY / 120;
  const rot = (o.rotation || 0) * Math.PI / 180;
  const type = cosType(item);
  const glow = (pos, size, a) => particles.push({ pos, size, alpha: a * alpha, color, depth: env.project(pos)[2] });
  if (type === 'capa') {
    const segs = 7;
    for (let i = 0; i < segs; i++) {
      const yTop = 0.22 + bob - i * 0.16 * s + oy, yBot = yTop - 0.16 * s;
      const waveTop = -0.24 - Math.sin(t * 3 + i * 0.7) * 0.05 - i * 0.035;
      const waveBot = -0.24 - Math.sin(t * 3 + (i + 1) * 0.7) * 0.05 - (i + 1) * 0.035;
      const wTop = (0.34 + i * 0.012) * s, wBot = (0.34 + (i + 1) * 0.012) * s;
      quad([[ox - wTop, yTop, waveTop], [ox + wTop, yTop, waveTop],
            [ox + wBot, yBot, waveBot], [ox - wBot, yBot, waveBot]],
        shade(color, 0.72 + i * 0.045), alpha);
      quad([[ox + wTop, yTop, waveTop], [ox - wTop, yTop, waveTop],
            [ox - wBot, yBot, waveBot], [ox + wBot, yBot, waveBot]],
        shade(color, 0.95), alpha);
    }
    for (let i = 0; i < Math.round(o.intensity / 9); i++) {
      glow([ox + Math.sin(i * 2.4) * 0.26 * s, 0.05 + bob - (i % 5) * 0.2 + oy, -0.42 - Math.sin(t * 3 + i) * 0.05],
        2.2, 0.5 + 0.4 * Math.sin(t * 4 + i * 1.7));
    }
  } else if (type === 'alas') {
    [-1, 1].forEach((side) => {
      const flap = Math.sin(t * 2.6) * 0.16;
      for (let i = 0; i < 3; i++) {
        const spread = (0.55 + i * 0.3) * s, drop = (0.12 + i * 0.24) * s;
        quad([[ox + side * 0.2, 0.18 + bob + oy, -0.2],
              [ox + side * (0.2 + spread), 0.55 + bob + flap - i * 0.1 + oy, -0.34],
              [ox + side * (0.28 + spread), 0.1 + bob - drop + flap * 0.5 + oy, -0.36],
              [ox + side * 0.24, -0.12 + bob - i * 0.12 + oy, -0.22]],
          shade(color, 0.95 - i * 0.14), alpha);
      }
    });
  } else if (type === 'sombrero') {
    box(ox, 0.94 + bob + oy, 0, 0.72 * s, 0.09, 0.72 * s, color, alpha);
    box(ox, 1.1 + bob + oy, 0, 0.48 * s, 0.26 * s, 0.48 * s, color, alpha);
    for (let i = 0; i < 5; i++) {
      const a = rot + i / 5 * Math.PI * 2;
      box(ox + Math.cos(a) * 0.24 * s, 1.3 + bob + oy, Math.sin(a) * 0.24 * s, 0.09, 0.16, 0.09, color, alpha);
    }
  } else if (type === 'aura') {
    const count = Math.round(10 + o.intensity / 2.2);
    for (let i = 0; i < count; i++) {
      const a = rot + t * 1.4 + i / count * Math.PI * 2;
      const r = (0.72 + Math.sin(t * 2 + i) * 0.07) * s;
      glow([ox + Math.cos(a) * r, -0.25 + bob + Math.sin(t * 1.7 + i * 1.3) * 0.75 + oy, Math.sin(a) * r],
        3, 0.35 + 0.55 * Math.abs(Math.sin(t * 3 + i)));
    }
    for (let i = 0; i < 26; i++) {
      const a = i / 26 * Math.PI * 2;
      glow([ox + Math.cos(a) * 0.8 * s, -1.24 + oy, Math.sin(a) * 0.8 * s], 2, 0.75);
    }
  } else if (type === 'mascota') {
    const px = ox + 0.85 * s, py = -0.45 + bob + Math.sin(t * 2.4) * 0.09 + oy;
    box(px, py, 0.25, 0.34 * s, 0.3 * s, 0.32 * s, color, alpha);
    box(px - 0.11 * s, py + 0.22 * s, 0.25, 0.09, 0.14, 0.09, color, alpha);
    box(px + 0.11 * s, py + 0.22 * s, 0.25, 0.09, 0.14, 0.09, color, alpha);
    box(px - 0.08 * s, py + 0.03, 0.42, 0.06, 0.09, 0.02, '#14161c', alpha);
    box(px + 0.08 * s, py + 0.03, 0.42, 0.06, 0.09, 0.02, '#14161c', alpha);
    for (let i = 0; i < Math.round(o.intensity / 12); i++) {
      glow([px + Math.sin(t * 3 + i * 2) * 0.3, py - 0.25 - (i % 3) * 0.14, 0.25], 2, 0.6);
    }
  } else if (type === 'estela') {
    const count = Math.round(12 + o.intensity / 1.8);
    for (let i = 0; i < count; i++) {
      const ph = (i / count + t * 0.25) % 1;
      glow([ox + Math.sin(i * 2.7) * 0.34 * s, -1.2 + ph * 0.5 + oy, -0.3 - ph * 1.15 * s],
        3.4 * (1 - ph * 0.6), (1 - ph) * 0.9);
    }
  } else if (type === 'bufanda') {
    box(ox, 0.24 + bob + oy, 0, 0.58 * s, 0.17, 0.52 * s, color, alpha);
    const sway = Math.sin(t * 2.6) * 0.07;
    quad([[ox + 0.14, 0.18 + bob + oy, 0.24], [ox + 0.36 * s, 0.18 + bob + oy, 0.24],
          [ox + 0.36 * s + sway, -0.42 * s + bob + oy, 0.3], [ox + 0.14 + sway, -0.42 * s + bob + oy, 0.3]],
      shade(color, 0.9), alpha);
  } else if (type === 'gafas') {
    box(ox - 0.15 * s, 0.55 + bob + oy, 0.3, 0.22 * s, 0.15, 0.05, color, alpha);
    box(ox + 0.15 * s, 0.55 + bob + oy, 0.3, 0.22 * s, 0.15, 0.05, color, alpha);
    box(ox, 0.58 + bob + oy, 0.3, 0.12, 0.045, 0.05, color, alpha);
  } else if (type === 'emote') {
    for (let i = 0; i < Math.round(6 + o.intensity / 6); i++) {
      const a = rot + t * 2 + i * 1.05;
      glow([ox + Math.cos(a) * 0.55 * s, 1.05 + bob + Math.sin(t * 3 + i) * 0.18 + oy, Math.sin(a) * 0.55 * s],
        3.6, 0.85);
    }
    box(ox, 1.32 + bob + Math.sin(t * 3) * 0.06 + oy, 0, 0.2 * s, 0.2 * s, 0.2 * s, color, alpha);
  } else {
    /* Genérico: gema lunar flotando sobre la cabeza */
    const gy = 1.28 + bob + Math.sin(t * 2.2) * 0.07 + oy, r = 0.17 * s;
    const top = [ox, gy + r * 1.5, 0], bot = [ox, gy - r * 1.5, 0];
    for (let i = 0; i < 4; i++) {
      const a1 = rot + t * 1.6 + i * Math.PI / 2, a2 = rot + t * 1.6 + (i + 1) * Math.PI / 2;
      const p1 = [ox + Math.cos(a1) * r, gy, Math.sin(a1) * r];
      const p2 = [ox + Math.cos(a2) * r, gy, Math.sin(a2) * r];
      quad([top, p2, p1, p1], shade(color, 1.1), alpha);
      quad([bot, p1, p2, p2], shade(color, 0.7), alpha);
    }
    for (let i = 0; i < Math.round(o.intensity / 10); i++) {
      glow([ox + Math.sin(t * 2 + i * 2.2) * 0.4, gy - 0.2 - (i % 4) * 0.16, Math.cos(t * 2 + i) * 0.25], 2, 0.7);
    }
  }
}
