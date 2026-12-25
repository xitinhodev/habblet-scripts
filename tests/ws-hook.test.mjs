import assert from 'node:assert/strict';
import test from 'node:test';
import { installWebSocketHook } from '../src/ws-hook.js';
import { DEFAULT_HEADERS } from '../src/constants.js';
import { PacketWriter } from '../src/protocol/codec.js';

class MockWebSocket {
    static OPEN = 1;
    constructor(url) {
        this.url = url;
        this.readyState = 1;
        this.bufferedAmount = 0;
        this.events = new Map();
        this.sent = [];
    }
    addEventListener(name, fn) {
        if (!this.events.has(name)) this.events.set(name, []);
        this.events.get(name).push(fn);
    }
    emit(name, event = {}) {
        for (const fn of this.events.get(name) || []) fn(event);
    }
    send(data) {
        if (this.failSend) throw new Error('socket fechou durante o envio');
        this.sent.push(data);
    }
}

function setup(t, overrides = {}) {
    const previous = globalThis.window;
    globalThis.window = { WebSocket: MockWebSocket };
    t.after(() => { globalThis.window = previous; });
    const received = [];
    const errors = [];
    const hook = installWebSocketHook({
        configStore: { cfg: { wsUrlFilter: 'game' } },
        headerManager: { headers: DEFAULT_HEADERS, interestingInSet: new Set([DEFAULT_HEADERS.IN_ROOM_READY]) },
        logger: { log: (...args) => errors.push(args) },
        onPacket: header => received.push(header),
        ...overrides
    });
    return { hook, received, errors, createSocket: () => new window.WebSocket('wss://game.habblet.city/game') };
}

function deferredBlob(bytes) {
    let resolve;
    const promise = new Promise(done => { resolve = done; });
    const blob = new Blob([bytes]);
    blob.arrayBuffer = () => promise;
    return { blob, resolve: () => resolve(bytes.slice().buffer) };
}

const flush = () => new Promise(resolve => setImmediate(resolve));

test('Blob seguido de ArrayBuffer preserva a ordem dos fragmentos', async t => {
    const { received, createSocket } = setup(t);
    const ws = createSocket();
    const packet = new Uint8Array(new PacketWriter().writeInt(7).toArrayBuffer(DEFAULT_HEADERS.IN_ROOM_READY));
    const pending = deferredBlob(packet.subarray(0, 5));
    ws.emit('message', { data: pending.blob });
    ws.emit('message', { data: packet.slice(5).buffer });
    pending.resolve();
    await flush();
    assert.deepEqual(received, [DEFAULT_HEADERS.IN_ROOM_READY]);
});

test('Blob antigo nao reativa socket fechado nem entrega pacote apos reconectar', async t => {
    const { received, hook, createSocket } = setup(t);
    const oldSocket = createSocket();
    oldSocket.emit('open');
    const packet = new Uint8Array(new PacketWriter().toArrayBuffer(DEFAULT_HEADERS.IN_ROOM_READY));
    const pending = deferredBlob(packet);
    oldSocket.emit('message', { data: pending.blob });
    await flush();
    oldSocket.readyState = 3;
    oldSocket.emit('close');
    const current = createSocket();
    current.emit('open');
    pending.resolve();
    await flush();
    assert.equal(hook.getSocket(), current);
    assert.deepEqual(received, []);
});

test('falha no observador de TX nao impede envio nativo do jogo', t => {
    const { createSocket } = setup(t, { onOutgoingBytes() { throw new Error('observador'); } });
    const ws = createSocket();
    const data = new PacketWriter().toArrayBuffer(10);
    assert.doesNotThrow(() => ws.send(data));
    assert.deepEqual(ws.sent, [data]);
});

test('falha em um consumidor RX nao impede o proximo pacote no mesmo frame', t => {
    let count = 0;
    const { createSocket } = setup(t, { onPacket() { count++; if (count === 1) throw new Error('consumidor'); } });
    const ws = createSocket();
    const packet = new Uint8Array(new PacketWriter().toArrayBuffer(DEFAULT_HEADERS.IN_ROOM_READY));
    const both = new Uint8Array(packet.length * 2);
    both.set(packet);
    both.set(packet, packet.length);
    assert.doesNotThrow(() => ws.emit('message', { data: both }));
    assert.equal(count, 2);
});

test('fila recupera de Blob ilegivel e processa a proxima mensagem', async t => {
    const { received, createSocket } = setup(t);
    const ws = createSocket();
    const broken = new Blob(['invalido']);
    broken.arrayBuffer = async () => { throw new Error('falha de leitura'); };
    ws.emit('message', { data: broken });
    ws.emit('message', { data: new PacketWriter().toArrayBuffer(DEFAULT_HEADERS.IN_ROOM_READY) });
    await flush();
    assert.deepEqual(received, [DEFAULT_HEADERS.IN_ROOM_READY]);
});

test('sendRaw retorna false se o socket fecha durante o envio e respeita backpressure', t => {
    const { hook, createSocket } = setup(t);
    const ws = createSocket();
    ws.emit('open');
    ws.bufferedAmount = 8193;
    assert.equal(hook.sendRaw(new ArrayBuffer(0)), false);
    assert.equal(ws.sent.length, 0);
    ws.bufferedAmount = 0;
    assert.equal(hook.sendRaw(new ArrayBuffer(0)), true);
    ws.failSend = true;
    assert.equal(hook.sendRaw(new ArrayBuffer(0)), false);
    assert.equal(ws.sent.length, 1);
    ws.readyState = 3;
    assert.equal(hook.sendRaw(new ArrayBuffer(0)), false);
});
