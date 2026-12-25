import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { buildBundle } from '../scripts/build.mjs';
import { PacketWriter } from '../src/protocol/codec.js';

const sources = buildBundle({ write: false }).files;
const flush = () => new Promise(resolve => setImmediate(resolve));

function createSandbox(filename) {
    class MockSocket {
        static OPEN = 1;
        constructor(url) {
            this.url = url;
            this.readyState = 1;
            this.bufferedAmount = 0;
            this.events = {};
            this.sent = [];
        }
        addEventListener(name, fn) { (this.events[name] ||= []).push(fn); }
        emit(name, event = {}) { for (const fn of this.events[name] || []) fn(event); }
        send(data) { this.sent.push(data); }
    }
    const sandbox = {
        document: { readyState: 'loading', addEventListener() {}, getElementById() { return null; } },
        indexedDB: { open: () => ({}) },
        WebSocket: MockSocket,
        TextEncoder, TextDecoder, Uint8Array, ArrayBuffer, DataView, Blob,
        setInterval: () => 1, clearInterval() {}, setTimeout: () => 1, clearTimeout() {},
        console: { log() {}, warn() {}, error() {} }
    };
    sandbox.window = sandbox;
    const exports = filename === 'room-cloner.user.js'
        ? '{ getSocket: () => activeSocket, getRoom: () => liveRoom, buildString, PacketWriter }'
        : '{ state, uiRefs, PacketWriter }';
    const instrumented = sources[filename].replace(/\}\)\(\);\s*$/, `globalThis.testApi = ${exports};\n})();`);
    vm.runInNewContext(instrumented, sandbox, { filename });
    return sandbox;
}

function deferredBlob(bytes) {
    let resolve;
    const promise = new Promise(done => { resolve = done; });
    const blob = new Blob([bytes]);
    blob.arrayBuffer = () => promise;
    return { blob, resolve: () => resolve(bytes.slice().buffer) };
}

for (const filename of ['room-cloner.user.js', 'camera-imager.user.js']) {
    const packet = filename === 'room-cloner.user.js'
        ? () => new Uint8Array(new PacketWriter().writeString('model_a').writeInt(4321).toArrayBuffer(2031))
        : () => new Uint8Array(new PacketWriter().writeString('foto.png').toArrayBuffer(3696));
    const getValue = api => filename === 'room-cloner.user.js' ? api.getRoom().roomId : api.state.lastPhotoUrl;
    const expected = filename === 'room-cloner.user.js' ? 4321 : 'https://images.habblet.city/habblet-camera/photos/foto.png';

    test(`${filename}: executa pacote real fragmentado entre Blob e DataView sem alterar binaryType`, async () => {
        const ctx = createSandbox(filename);
        const ws = new ctx.WebSocket('wss://game.habblet.city/game');
        ws.emit('open');
        const bytes = packet();
        const pending = deferredBlob(bytes.subarray(0, 5));
        ws.emit('message', { data: pending.blob });
        const padded = new Uint8Array(bytes.length + 8);
        padded.set(bytes.subarray(5), 3);
        ws.emit('message', { data: new DataView(padded.buffer, 3, bytes.length - 5) });
        pending.resolve();
        await flush();
        assert.equal(getValue(ctx.testApi), expected);
        assert.equal(ws.binaryType, undefined);
    });

    test(`${filename}: fecha a fila de Blob do socket antigo antes de reconectar`, async () => {
        const ctx = createSandbox(filename);
        const old = new ctx.WebSocket('wss://game.habblet.city/game');
        old.emit('open');
        const pending = deferredBlob(packet());
        old.emit('message', { data: pending.blob });
        await flush();
        old.readyState = 3;
        old.emit('close');
        const current = new ctx.WebSocket('wss://game.habblet.city/game');
        current.emit('open');
        pending.resolve();
        await flush();
        assert.equal(filename === 'room-cloner.user.js' ? ctx.testApi.getSocket() : ctx.testApi.state.ws, current);
        assert.equal(getValue(ctx.testApi), filename === 'room-cloner.user.js' ? 0 : '');
    });

    test(`${filename}: string longa e rejeitada antes de enviar um pacote corrompido`, () => {
        const ctx = createSandbox(filename);
        const long = '🔥'.repeat(16384);
        if (filename === 'room-cloner.user.js') {
            assert.throws(() => ctx.testApi.buildString(long), { name: 'RangeError' });
            assert.throws(() => new ctx.testApi.PacketWriter(1).str(long), { name: 'RangeError' });
        } else {
            assert.throws(() => new ctx.testApi.PacketWriter().writeString(long), { name: 'RangeError' });
        }
    });
}

test('camera: falha no canvas preserva envio original; frame com dois pacotes nao perde o segundo', () => {
    const ctx = createSandbox('camera-imager.user.js');
    const ws = new ctx.WebSocket('wss://game.habblet.city/game');
    ctx.testApi.state.interceptEnabled = true;
    ctx.testApi.state.loadedImage = {};
    ctx.testApi.uiRefs.canvas = {};
    const render = new PacketWriter().writeInt(0).toArrayBuffer(3226);
    assert.doesNotThrow(() => ws.send(render));
    assert.equal(ws.sent[0], render);
    const both = new Uint8Array(render.byteLength * 2);
    both.set(new Uint8Array(render));
    both.set(new Uint8Array(render), render.byteLength);
    ws.send(both);
    assert.equal(ws.sent[1], both);
});
