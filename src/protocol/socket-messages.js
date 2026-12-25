import { toUint8Array } from '../utils.js';

// Mantem o caminho ArrayBuffer sincrono, mas nunca ultrapassa um Blob pendente.
export function createSocketMessageReceiver(onBytes, onError = null) {
    let closed = false;
    let pending = 0;
    let queue = Promise.resolve();

    const report = error => {
        try { if (onError) onError(error); } catch {}
    };

    return {
        receive(data) {
            if (closed) return;
            const direct = toUint8Array(data);
            const isBlob = typeof Blob !== 'undefined' && data instanceof Blob;
            if (!direct && !isBlob) return;
            if (direct && pending === 0) {
                try { onBytes(direct); } catch (error) { report(error); }
                return;
            }

            pending++;
            queue = queue.then(async () => {
                if (closed) return;
                const bytes = direct || new Uint8Array(await data.arrayBuffer());
                if (!closed) onBytes(bytes);
            }).catch(report).finally(() => { pending--; });
            return queue;
        },
        close() { closed = true; }
    };
}
