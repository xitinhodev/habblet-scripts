import { RxStreamBuffer } from './protocol/stream.js';
import { createSocketMessageReceiver } from './protocol/socket-messages.js';
import { toUint8Array } from './utils.js';

export function installWebSocketHook({ configStore, headerManager, logger, onOutgoingBytes, onPacket, onSocketOpen, onSocketClose }) {
    const NativeWebSocket = window.WebSocket;
    let jogoSocket = null;
    let rawSend = null;

    const report = (label, error) => {
        try { logger?.log('err', `${label}: ${error.message}`, 'err'); } catch {}
    };
    function observe(callback, ...args) {
        try { if (callback) callback(...args); } catch (error) { report('Erro no observador WebSocket', error); }
    }

    function vincularSocket(ws, originalSend) {
        if (ws.readyState !== NativeWebSocket.OPEN) return;
        if (jogoSocket === ws) return;
        jogoSocket = ws;
        rawSend = originalSend.bind(ws);
        logger?.log('proto', `WebSocket de jogo vinculado (${ws.url || 'ws'})`);
        observe(onSocketOpen, ws);
    }

    function podeEscrever() {
        return Boolean(jogoSocket && jogoSocket.readyState === NativeWebSocket.OPEN && jogoSocket.bufferedAmount <= 8192);
    }

    function sendRaw(buffer) {
        if (!podeEscrever() || !rawSend) return false;
        try {
            rawSend(buffer);
            return true;
        } catch (error) {
            report('Falha ao enviar pacote', error);
            return false;
        }
    }

    const HookedWebSocket = new Proxy(NativeWebSocket, {
        construct(target, args, newTarget) {
            const ws = Reflect.construct(target, args, newTarget);
            const url = args[0] ? String(args[0]) : '';
            const filterKey = (configStore.cfg.wsUrlFilter ?? 'game').trim().toLowerCase();
            const matchesFilter = !filterKey || url.toLowerCase().includes(filterKey);

            if (matchesFilter) {
                const originalSend = ws.send;
                const rxStream = new RxStreamBuffer(65536, (badLen) => {
                    logger?.log('err', `Frame RX invalido (len=${badLen}), buffer resetado`, 'err');
                });

                const processChunkBytes = (chunk) => {
                    if (!chunk || chunk.byteLength === 0) return;
                    rxStream.push(chunk);
                    rxStream.drainPackets(headerManager.interestingInSet, (headerId, bodyView) => {
                        const h = headerManager.headers;
                        if (
                            headerId === h.IN_ROOM_READY ||
                            headerId === h.IN_USERS ||
                            headerId === h.IN_TALK ||
                            headerId === h.IN_USER_INFO
                        ) {
                            if (jogoSocket !== ws) vincularSocket(ws, originalSend);
                        }
                        observe(onPacket, headerId, bodyView);
                    });
                };

                const receiver = createSocketMessageReceiver(processChunkBytes, error => {
                    rxStream.reset();
                    report('Erro ao receber mensagem WebSocket', error);
                });

                ws.send = function (data) {
                    const u8 = toUint8Array(data);
                    if (u8 && u8.byteLength >= 6 && onOutgoingBytes) {
                        observe(onOutgoingBytes, u8);
                    }
                    return originalSend.apply(this, arguments);
                };

                ws.addEventListener('open', () => {
                    if (matchesFilter) vincularSocket(ws, originalSend);
                });

                ws.addEventListener('close', () => {
                    receiver.close();
                    rxStream.reset();
                    if (jogoSocket === ws) {
                        jogoSocket = null;
                        rawSend = null;
                        logger?.log('proto', 'WebSocket desconectado', 'warn');
                        observe(onSocketClose);
                    }
                });

                ws.addEventListener('message', (event) => {
                    receiver.receive(event.data);
                });
            }

            return ws;
        }
    });

    try {
        window.WebSocket = HookedWebSocket;
    } catch {}

    return {
        getSocket: () => jogoSocket,
        podeEscrever,
        sendRaw
    };
}
