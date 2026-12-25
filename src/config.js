import { ANTI_MUTE_PERFIS, DEFAULT_CONFIG, DEFAULT_HEADERS, STORAGE_KEY } from './constants.js';
import { parseList } from './utils.js';

function isConfigObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function normalizeConfig(input = {}) {
    if (!isConfigObject(input)) throw new TypeError('JSON invalido de configuracao');
    const cfg = {};
    for (const [key, fallback] of Object.entries(DEFAULT_CONFIG)) {
        const value = input[key];
        if (typeof fallback === 'boolean' || typeof fallback === 'string') {
            cfg[key] = typeof value === typeof fallback ? value : fallback;
        } else if (typeof fallback === 'number') {
            cfg[key] = typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 2147483647
                ? value : fallback;
        }
    }
    cfg.dispPacks = {};
    if (isConfigObject(input.dispPacks)) {
        for (const [key, value] of Object.entries(input.dispPacks)) {
            if (!['__proto__', 'prototype', 'constructor'].includes(key) && typeof value === 'string') {
                cfg.dispPacks[key] = value;
            }
        }
    }
    cfg.headerOverrides = {};
    if (isConfigObject(input.headerOverrides)) {
        for (const [key, value] of Object.entries(input.headerOverrides)) {
            const num = typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN;
            if (Object.hasOwn(DEFAULT_HEADERS, key) && Number.isInteger(num) && num > 0 && num <= 32767) {
                cfg.headerOverrides[key] = num;
            }
        }
    }
    cfg.alvosSalvos = [];
    for (const item of Array.isArray(input.alvosSalvos) ? input.alvosSalvos : []) {
        if (!isConfigObject(item)) continue;
        const nick = typeof item.nick === 'string' ? item.nick.trim() : null;
        const userId = Number.isSafeInteger(item.userId) && item.userId > 0 ? item.userId : null;
        if (nick || userId) cfg.alvosSalvos.push({ nick: nick || null, userId });
    }
    for (const key of ['ballPos', 'panelPos']) {
        const pos = input[key];
        cfg[key] = isConfigObject(pos) && ['left', 'top'].every(axis =>
            typeof pos[axis] === 'string' && /^-?\d+(?:\.\d+)?px$/.test(pos[axis]))
            ? { left: pos.left, top: pos.top } : null;
    }
    if (!Object.hasOwn(ANTI_MUTE_PERFIS, cfg.perfilAntiMute)) cfg.perfilAntiMute = 'turbo';
    return cfg;
}

export class ConfigStore {
    constructor(storage = null) {
        this.storage = storage;
        if (!this.storage) {
            try { this.storage = typeof localStorage !== 'undefined' ? localStorage : null; } catch {}
        }
        this.cfg = this.load();
        this._saveTimer = null;
        this._lastAlvosRef = null;
        this._cachedWhitelistRaw = null;
        this._cachedWhitelistSet = new Set();
    }

    load() {
        try {
            const raw = this.storage ? this.storage.getItem(STORAGE_KEY) : null;
            const salvo = JSON.parse(raw || '{}');
            const merged = normalizeConfig(salvo);
            if (!salvo._v140Migrated) {
                merged.hopAntiMute = true;
                merged.hopAntiRep = true;
                merged.hopIntervaloFalaMs = merged.hopIntervaloFalaMs || 1600;
                merged._v140Migrated = true;
            }
            if (!salvo._v150Migrated) {
                merged._v150Migrated = true;
                merged.hopModoEspera = merged.hopModoEspera || 'continuo';
                merged.dispApenasNaSala = merged.dispApenasNaSala !== undefined ? merged.dispApenasNaSala : true;
                this._writeRaw(merged);
            }
            return merged;
        } catch {
            return normalizeConfig();
        }
    }

    _writeRaw(obj) {
        if (!this.storage) return;
        try {
            this.storage.setItem(STORAGE_KEY, JSON.stringify(obj));
        } catch {}
    }

    _syncAlvos(alvosMap) {
        if (!alvosMap) return;
        if (this.cfg.persistirAlvos) {
            this.cfg.alvosSalvos = [...alvosMap.values()]
                .filter(a => a.isPrimary && ((a.nick && !a.nick.startsWith('Boneco #')) || a.userId))
                .map(a => ({
                    nick: a.nick && !a.nick.startsWith('Boneco #') ? a.nick : null,
                    userId: a.userId || null
                }));
        } else {
            this.cfg.alvosSalvos = [];
        }
    }

    save(alvosMap = this._lastAlvosRef, immediate = false) {
        if (alvosMap) this._lastAlvosRef = alvosMap;
        if (immediate) {
            if (this._saveTimer) {
                clearTimeout(this._saveTimer);
                this._saveTimer = null;
            }
            this._syncAlvos(this._lastAlvosRef);
            this._writeRaw(this.cfg);
            return;
        }
        if (this._saveTimer) clearTimeout(this._saveTimer);
        this._saveTimer = setTimeout(() => {
            this._saveTimer = null;
            this._syncAlvos(this._lastAlvosRef);
            this._writeRaw(this.cfg);
        }, 150);
    }

    exportJson(alvosMap = this._lastAlvosRef) {
        this.save(alvosMap, true);
        return JSON.stringify(this.cfg, null, 2);
    }

    importJson(jsonText) {
        const parsed = JSON.parse(jsonText);
        return this._replaceConfig(normalizeConfig(parsed));
    }

    _replaceConfig(next) {
        if (this._saveTimer) clearTimeout(this._saveTimer);
        this._saveTimer = null;
        this._lastAlvosRef = null;
        // bindEvents captura cfg: manter a identidade evita controles apontando para um objeto antigo.
        for (const key of Object.keys(this.cfg)) delete this.cfg[key];
        Object.assign(this.cfg, next, { _v140Migrated: true, _v150Migrated: true });
        this._cachedWhitelistRaw = null;
        this._writeRaw(this.cfg);
        return this.cfg;
    }

    reset() {
        return this._replaceConfig(normalizeConfig());
    }

    getWhitelistSet() {
        const raw = this.cfg.whitelist || '';
        if (raw !== this._cachedWhitelistRaw) {
            this._cachedWhitelistRaw = raw;
            const next = new Set();
            for (const entry of parseList(raw)) {
                next.add(entry.toLowerCase());
            }
            this._cachedWhitelistSet = next;
        }
        return this._cachedWhitelistSet;
    }

    estaNaWhitelist(nick) {
        if (!nick) return false;
        return this.getWhitelistSet().has(String(nick).trim().toLowerCase());
    }
}
