import assert from 'node:assert/strict';
import test from 'node:test';
import { ConfigStore } from '../src/config.js';
import { TargetManager } from '../src/engines/targets.js';
import { NitroHeaderManager } from '../src/protocol/headers.js';
import { UIController } from '../src/ui/controller.js';

test('aplicar config importada restaura alvos presentes, limpa tarefas antigas e reseta headers', () => {
    const store = new ConfigStore({ getItem: () => '{}', setItem() {} });
    const targets = new TargetManager(store);
    targets.onUsersBatch([{ id: 12, name: 'Novo', roomIndex: 2, figure: 'hd-1', gender: 'M' }]);
    targets.adicionarOuAtualizarAlvo({ nick: 'Antigo', userId: 99 });
    const headers = new NitroHeaderManager();
    headers.applyNitroMaps({ UNIT_CHAT: 1500 }, { UNIT_CHAT: 1300 });
    headers.applyOverrides({ IN_TALK: 1600 });
    const calls = [];
    const mimic = { selecionandoAlvo: true, limparTudo: () => calls.push('fila') };
    const ui = new UIController({
        configStore: store, targetManager: targets, headerManager: headers, mimicEngine: mimic,
        disparador: { parar: () => calls.push('disp') }, hopper: { parar: () => calls.push('hop') },
        logger: { subscribe() {} }
    });
    store.importJson('{"alvosSalvos":[{"nick":"Novo","userId":12}]}');
    ui.applyConfigToRuntime();
    assert.deepEqual(calls, ['disp', 'hop', 'fila']);
    assert.equal(mimic.selecionandoAlvo, false);
    assert.equal(targets.alvosMap.has('nick:antigo'), false);
    assert.equal(targets.alvosMap.get('nick:novo').inRoom, true);
    assert.equal(targets.alvosMap.get('nick:novo').roomIndex, 2);
    assert.equal(headers.headers.IN_TALK, 1500);
    assert.deepEqual(JSON.parse(store.exportJson()).alvosSalvos, [{ nick: 'Novo', userId: 12 }]);
    store.reset();
    ui.applyConfigToRuntime();
    assert.equal(targets.alvosMap.size, 0);
    assert.equal(targets.mimicAtivo, false);
});
