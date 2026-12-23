'use strict';
/**
 * Autenticación oficial Microsoft -> Xbox Live -> XSTS -> Minecraft Services.
 * Client ID propio (settings.msClientId o env MOONCLIENT_MS_CLIENT_ID), aprobado por Mojang.
 * Nunca se usa el Client ID de otro launcher ni se salta la licencia.
 */
const path = require('path');
const { readJson, writeJsonAtomic, newId } = require('./util.cjs');
const { fetchWithRetry } = require('./download.cjs');

const SCOPE = 'XboxLive.signin offline_access';
const NO_CLIENT_ID = 'Falta el Client ID de Microsoft de MoonClient. Crea una app en Azure (portal.azure.com → Microsoft Entra ID → Registros de aplicaciones → cuentas personales, flujos de cliente público activados), pega su Application (client) ID en Ajustes → Cuenta y pide la aprobación de Mojang en https://aka.ms/mce-reviewappid. Sin esa aprobación Minecraft rechaza el login (403).';

async function postForm(url, params) {
  const res = await fetchWithRetry(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString(),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}
async function postJson(url, body, headers = {}) {
  const res = await fetchWithRetry(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}
async function getJson(url, token) {
  const res = await fetchWithRetry(url, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}
const XERR = {
  2148916233: 'Esta cuenta Microsoft no tiene perfil de Xbox. Entra una vez en minecraft.net o xbox.com y vuelve a intentarlo.',
  2148916235: 'Xbox Live no está disponible en el país de esta cuenta.',
  2148916236: 'Esta cuenta necesita verificación de edad en Xbox.',
  2148916237: 'Esta cuenta necesita verificación de edad en Xbox.',
  2148916238: 'Cuenta de menor sin familia configurada en Xbox: un adulto debe añadirla a su familia.',
};

class Auth {
  /** cipher: {encrypt,decrypt,isAvailable} de safeStorage; emit(event,payload) */
  constructor(store, emit, cipher = null) {
    this.store = store; this.emit = emit || (() => {}); this.cipher = cipher;
    this.file = path.join(store.dataDir, 'accounts.json');
    this.data = this._load();
    this.pending = null; // {cancelled:boolean}
  }
  clientId() {
    return (this.store.getSettingsInternal().msClientId || process.env.MOONCLIENT_MS_CLIENT_ID || '').trim();
  }
  _load() {
    const raw = readJson(this.file, null);
    if (!raw) return { accounts: [], activeId: '' };
    if (raw.encrypted && this.cipher && this.cipher.isAvailable()) {
      try { return JSON.parse(this.cipher.decrypt(raw.payload)); } catch { return { accounts: [], activeId: '' }; }
    }
    if (Array.isArray(raw.accounts)) return raw;
    return { accounts: [], activeId: '' };
  }
  _save() {
    const plain = JSON.stringify(this.data);
    if (this.cipher && this.cipher.isAvailable()) {
      writeJsonAtomic(this.file, { encrypted: true, payload: this.cipher.encrypt(plain) });
    } else {
      // Sin safeStorage (p. ej. Linux sin llavero) se guarda en claro y se avisa en README/UI.
      writeJsonAtomic(this.file, { encrypted: false, ...this.data });
    }
  }
  list() {
    return this.data.accounts.map((a) => ({ id: a.id, name: a.name, uuid: a.uuid, active: a.id === this.data.activeId }));
  }
  setActive(id) {
    if (!this.data.accounts.find((a) => a.id === id)) throw new Error('Cuenta no encontrada');
    this.data.activeId = id; this._save();
    return this.list();
  }
  remove(id) {
    this.data.accounts = this.data.accounts.filter((a) => a.id !== id);
    if (this.data.activeId === id) this.data.activeId = this.data.accounts[0]?.id || '';
    this._save();
    return this.list();
  }
  cancelLogin() { if (this.pending) this.pending.cancelled = true; return { cancelled: true }; }

  async loginStart() {
    const clientId = this.clientId();
    if (!clientId) { const e = new Error(NO_CLIENT_ID); e.code = 'NO_CLIENT_ID'; throw e; }
    const { status, json } = await postForm('https://login.microsoftonline.com/consumers/oauth2/v2.0/devicecode', {
      client_id: clientId, scope: SCOPE,
    });
    if (status !== 200 || !json.device_code) {
      throw new Error(`Microsoft rechazó el inicio de sesión (${json.error || status}): ${json.error_description || 'revisa el Client ID y que los flujos de cliente público estén activados en Azure'}`);
    }
    const pending = { cancelled: false };
    this.pending = pending;
    // Polling en segundo plano; el resultado llega por auth:done / auth:error.
    this._pollDeviceCode(clientId, json, pending).catch((e) => {
      if (!pending.cancelled) this.emit('auth:error', { error: e.message, code: e.code || '' });
    });
    return { userCode: json.user_code, verificationUri: json.verification_uri, expiresIn: json.expires_in };
  }
  async _pollDeviceCode(clientId, device, pending) {
    const intervalMs = Math.max(1000, (device.interval || 5) * 1000);
    const deadline = Date.now() + (device.expires_in || 900) * 1000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, intervalMs));
      if (pending.cancelled) return;
      const { status, json } = await postForm('https://login.microsoftonline.com/consumers/oauth2/v2.0/token', {
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
        client_id: clientId, device_code: device.device_code,
      });
      if (status === 200 && json.access_token) {
        const account = await this._completeChain(json.access_token, json.refresh_token);
        this.emit('auth:done', { id: account.id, name: account.name, uuid: account.uuid });
        return;
      }
      if (json.error === 'authorization_pending' || json.error === 'slow_down') continue;
      if (json.error === 'expired_token') throw new Error('El código caducó. Pulsa iniciar sesión otra vez.');
      if (json.error === 'authorization_declined') throw new Error('Inicio de sesión cancelado en la web de Microsoft.');
      throw new Error(`Microsoft: ${json.error_description || json.error || status}`);
    }
    throw new Error('El código caducó. Pulsa iniciar sesión otra vez.');
  }
  /** MS access token -> Xbox Live -> XSTS -> Minecraft -> entitlements + perfil. Guarda la cuenta. */
  async _completeChain(msAccessToken, refreshToken) {
    const xbl = await postJson('https://user.auth.xboxlive.com/user/authenticate', {
      Properties: { AuthMethod: 'RPS', SiteName: 'user.auth.xboxlive.com', RpsTicket: `d=${msAccessToken}` },
      RelyingParty: 'http://auth.xboxlive.com', TokenType: 'JWT',
    });
    if (xbl.status !== 200 || !xbl.json.Token) throw new Error('Xbox Live rechazó la autenticación. Comprueba que la cuenta tiene perfil de Xbox.');
    const uhs = xbl.json.DisplayClaims?.xui?.[0]?.uhs;
    const xsts = await postJson('https://xsts.auth.xboxlive.com/xsts/authorize', {
      Properties: { SandboxId: 'RETAIL', UserTokens: [xbl.json.Token] },
      RelyingParty: 'rp://api.minecraftservices.com/', TokenType: 'JWT',
    });
    if (xsts.status !== 200 || !xsts.json.Token) {
      const xerr = xsts.json.XErr;
      throw new Error(XERR[xerr] || `XSTS rechazó la autenticación (XErr ${xerr || xsts.status}).`);
    }
    const xuid = xsts.json.DisplayClaims?.xui?.[0]?.xid || '';
    const mc = await postJson('https://api.minecraftservices.com/authentication/login_with_xbox', {
      identityToken: `XBL3.0 x=${uhs};${xsts.json.Token}`,
    });
    if (mc.status === 403) {
      const e = new Error('Minecraft rechazó la app (403 Invalid app registration): el Client ID de MoonClient aún no está aprobado por Mojang. Solicítalo en https://aka.ms/mce-reviewappid y espera su correo; no hay forma legítima de saltárselo.');
      e.code = 'APP_NOT_APPROVED'; throw e;
    }
    if (mc.status !== 200 || !mc.json.access_token) throw new Error(`Minecraft Services rechazó el login (HTTP ${mc.status}).`);
    const mcToken = mc.json.access_token;
    const ent = await getJson('https://api.minecraftservices.com/entitlements/mcstore', mcToken);
    const owns = Array.isArray(ent.json.items) && ent.json.items.some((i) => ['product_minecraft', 'game_minecraft'].includes(i.name));
    if (!owns) throw new Error('Esta cuenta Microsoft no tiene Minecraft: Java Edition comprado (o Game Pass activo con perfil creado). MoonClient no salta licencias.');
    const profile = await getJson('https://api.minecraftservices.com/minecraft/profile', mcToken);
    if (profile.status === 404) throw new Error('La cuenta tiene el juego pero aún no ha creado perfil de Java. Abre una vez el launcher oficial para crearlo.');
    if (profile.status !== 200 || !profile.json.id) throw new Error(`No se pudo leer el perfil de Minecraft (HTTP ${profile.status}).`);
    const existing = this.data.accounts.find((a) => a.uuid === profile.json.id);
    const account = {
      id: existing?.id || newId('acc'), name: profile.json.name, uuid: profile.json.id, xuid,
      mcAccessToken: mcToken, mcExpiresAt: Date.now() + (mc.json.expires_in || 86400) * 1000,
      refreshToken: refreshToken || existing?.refreshToken || '',
    };
    if (existing) Object.assign(existing, account); else this.data.accounts.push(account);
    this.data.activeId = account.id;
    this._save();
    return account;
  }
  async refresh(id) {
    const account = this.data.accounts.find((a) => a.id === id) || this.data.accounts.find((a) => a.id === this.data.activeId);
    if (!account) throw new Error('No hay ninguna cuenta iniciada. Inicia sesión con Microsoft primero.');
    if (!account.refreshToken) throw new Error('La sesión caducó y no hay token de refresco. Inicia sesión otra vez.');
    const clientId = this.clientId();
    if (!clientId) { const e = new Error(NO_CLIENT_ID); e.code = 'NO_CLIENT_ID'; throw e; }
    const { status, json } = await postForm('https://login.microsoftonline.com/consumers/oauth2/v2.0/token', {
      grant_type: 'refresh_token', client_id: clientId, refresh_token: account.refreshToken, scope: SCOPE,
    });
    if (status !== 200 || !json.access_token) throw new Error('La sesión de Microsoft caducó. Inicia sesión otra vez.');
    const updated = await this._completeChain(json.access_token, json.refresh_token || account.refreshToken);
    return { id: updated.id, name: updated.name, uuid: updated.uuid };
  }
  /** Cuenta activa lista para lanzar (refresca si el token MC caduca pronto). Nunca modo offline. */
  async accountForLaunch() {
    const account = this.data.accounts.find((a) => a.id === this.data.activeId);
    if (!account) {
      const e = new Error('No hay ninguna cuenta Microsoft activa. Inicia sesión en Perfil antes de jugar; MoonClient no tiene modo offline ni salta la licencia.');
      e.code = 'NO_ACCOUNT'; throw e;
    }
    if (account.mcExpiresAt - Date.now() < 5 * 60 * 1000) await this.refresh(account.id);
    const fresh = this.data.accounts.find((a) => a.id === this.data.activeId);
    return { name: fresh.name, uuid: fresh.uuid, accessToken: fresh.mcAccessToken, xuid: fresh.xuid || '', clientId: this.clientId() };
  }
}
module.exports = { Auth, NO_CLIENT_ID };
