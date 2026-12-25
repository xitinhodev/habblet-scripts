import assert from 'node:assert/strict';
import test from 'node:test';
import { ConfigStore } from '../src/config.js';
import { DEFAULT_CONFIG, STORAGE_KEY } from '../src/constants.js';

function storage(initial = '{}') {
    const values = new Map([[STORAGE_KEY, initial]]);
    return {
        getItem: key => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, value)
    };
}

test('importar e resetar preservam a referencia usada pelos controles da UI', () => {
    const store = new ConfigStore(storage());
    const boundConfig = store.cfg;
    store.importJson('{"prefixo":"novo"}');
    assert.equal(store.cfg, boundConfig);
    boundConfig.prefixo = 'editado pela UI';
    assert.equal(JSON.parse(store.exportJson()).prefixo, 'editado pela UI');
    store.reset();
    assert.equal(store.cfg, boundConfig);
    assert.equal(boundConfig.prefixo, DEFAULT_CONFIG.prefixo);
});

test('configs independentes nao compartilham alvos, packs ou overrides com os defaults', () => {
    const first = new ConfigStore(storage());
    const second = new ConfigStore(storage());
    first.cfg.dispPacks.exemplo = 'teste';
    first.cfg.headerOverrides.IN_TALK = 123;
    first.cfg.alvosSalvos.push({ nick: 'Teste' });
    assert.deepEqual(second.cfg.dispPacks, {});
    assert.deepEqual(second.cfg.headerOverrides, {});
    assert.deepEqual(second.cfg.alvosSalvos, []);
    assert.deepEqual(DEFAULT_CONFIG.dispPacks, {});
    assert.deepEqual(DEFAULT_CONFIG.headerOverrides, {});
    assert.deepEqual(DEFAULT_CONFIG.alvosSalvos, []);
});

test('JSON com tipos invalidos nao derruba engines nem aceita propriedades desconhecidas', () => {
    const store = new ConfigStore(storage());
    store.importJson(JSON.stringify({
        wsUrlFilter: 7, prefixo: {}, copiarVisual: 'false', delayMs: -1,
        perfilAntiMute: 'toString', whitelist: [], dispPacks: ['invalido'],
        headerOverrides: { IN_TALK: 70000, OUT_TALK: '1314', estranho: 50 },
        alvosSalvos: [{ nick: 123 }, null, { nick: 'Teste', userId: 55 }],
        desconhecido: true
    }));
    assert.equal(store.cfg.wsUrlFilter, DEFAULT_CONFIG.wsUrlFilter);
    assert.equal(store.cfg.prefixo, '');
    assert.equal(store.cfg.copiarVisual, false);
    assert.equal(store.cfg.delayMs, DEFAULT_CONFIG.delayMs);
    assert.equal(store.cfg.perfilAntiMute, 'turbo');
    assert.equal(store.cfg.whitelist, '');
    assert.deepEqual(store.cfg.dispPacks, {});
    assert.deepEqual(store.cfg.headerOverrides, { OUT_TALK: 1314 });
    assert.deepEqual(store.cfg.alvosSalvos, [{ nick: 'Teste', userId: 55 }]);
    assert.equal(Object.hasOwn(store.cfg, 'desconhecido'), false);
});

test('load usa a mesma validacao do import e aceita storage bloqueado', () => {
    const store = new ConfigStore(storage('{"wsUrlFilter":42,"dispPacks":null}'));
    assert.equal(store.cfg.wsUrlFilter, 'game');
    assert.deepEqual(store.cfg.dispPacks, {});
    const blocked = new ConfigStore({ getItem() { throw new Error('bloqueado'); } });
    assert.equal(blocked.cfg.prefixo, '');
    assert.notEqual(blocked.cfg.alvosSalvos, DEFAULT_CONFIG.alvosSalvos);
});

test('importacao cancela save pendente que sobrescreveria os alvos importados', async () => {
    const saved = storage();
    const store = new ConfigStore(saved);
    store.save(new Map([['antigo', { nick: 'Antigo', isPrimary: true }]]));
    store.importJson('{"alvosSalvos":[{"nick":"Novo","userId":88}]}');
    await new Promise(resolve => setTimeout(resolve, 180));
    assert.deepEqual(JSON.parse(saved.getItem(STORAGE_KEY)).alvosSalvos, [{ nick: 'Novo', userId: 88 }]);
});

test('importacao invalida preserva configuracao e storage atuais', () => {
    const saved = storage();
    const store = new ConfigStore(saved);
    const before = store.exportJson();
    for (const raw of ['null', '[]', '1', '"texto"', '{']) {
        assert.throws(() => store.importJson(raw));
        assert.equal(store.exportJson(), before);
    }
});
