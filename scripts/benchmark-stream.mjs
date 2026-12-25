import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { RxStreamBuffer } from '../src/protocol/stream.js';

// Reproduz a remontagem do cloner em 06fb74c, sem parsers nem acesso ao jogo.
function legacy() {
    let buffer = new Uint8Array(0);
    let copied = 0;
    let packets = 0;
    return {
        push(chunk) {
            if (!buffer.length) buffer = chunk;
            else {
                const next = new Uint8Array(buffer.length + chunk.length);
                next.set(buffer);
                next.set(chunk, buffer.length);
                copied += buffer.length + chunk.length;
                buffer = next;
            }
            const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
            let offset = 0;
            while (offset + 4 <= buffer.length) {
                const size = view.getInt32(offset, false);
                if (offset + 4 + size > buffer.length) break;
                const body = buffer.slice(offset + 6, offset + 4 + size);
                copied += body.length;
                packets++;
                offset += 4 + size;
            }
            if (offset === buffer.length) buffer = new Uint8Array(0);
            else if (offset > 0) { copied += buffer.length - offset; buffer = buffer.slice(offset); }
        },
        result: () => ({ packets, copiedBytes: copied })
    };
}

function reusable() {
    const stream = new RxStreamBuffer();
    let copied = 0;
    let packets = 0;
    return {
        push(chunk) {
            const previousBuffer = stream.buf;
            const previousLength = stream.length;
            stream.push(chunk);
            copied += chunk.length;
            if (stream.buf !== previousBuffer) copied += previousLength;
            stream.drainPackets(null, (_header, body) => {
                // O parser do cloner ainda recebe uma copia independente do corpo.
                const independentBody = body.slice();
                copied += independentBody.length;
                packets++;
            });
        },
        result: () => ({ packets, copiedBytes: copied })
    };
}

function measure(factory, size, chunkSize) {
    const packet = new Uint8Array(size);
    const view = new DataView(packet.buffer);
    view.setInt32(0, size - 4, false);
    view.setInt16(4, 42, false);
    const receiver = factory();
    const start = performance.now();
    for (let offset = 0; offset < packet.length; offset += chunkSize) receiver.push(packet.subarray(offset, offset + chunkSize));
    const elapsedMs = performance.now() - start;
    const result = receiver.result();
    assert.equal(result.packets, 1);
    return { elapsedMs, ...result };
}

function median(factory, size, chunkSize) {
    const results = Array.from({ length: 3 }, () => measure(factory, size, chunkSize));
    return results.sort((a, b) => a.elapsedMs - b.elapsedMs)[1];
}

const scenarios = [
    { name: 'pacote completo de 64 KiB', bytes: 64 * 1024, chunkBytes: 64 * 1024 },
    { name: 'pacote de 2 MiB em fragmentos de 4 KiB', bytes: 2 * 1024 * 1024, chunkBytes: 4096 }
];
const output = scenarios.map(scenario => {
    const before = median(legacy, scenario.bytes, scenario.chunkBytes);
    const after = median(reusable, scenario.bytes, scenario.chunkBytes);
    return {
        ...scenario, before, after,
        timeRatio: before.elapsedMs / after.elapsedMs,
        copyRatio: before.copiedBytes / after.copiedBytes
    };
});
console.log(JSON.stringify({ kind: 'synthetic', node: process.version, iterations: 3, scenarios: output }, null, 2));
