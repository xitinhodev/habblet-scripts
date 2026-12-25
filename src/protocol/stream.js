export const MAX_RX_BUFFER_BYTES = 32 * 1024 * 1024;

export class RxStreamBuffer {
    constructor(initialCap = 65536, onError = null) {
        if (!Number.isSafeInteger(initialCap) || initialCap < 6 || initialCap > MAX_RX_BUFFER_BYTES) {
            throw new RangeError('Capacidade RX deve estar entre 6 bytes e 32 MiB');
        }
        this.buf = new Uint8Array(initialCap);
        this.view = new DataView(this.buf.buffer);
        this.head = 0;
        this.tail = 0;
        this.onError = onError;
    }

    get length() {
        return this.tail - this.head;
    }

    reset() {
        this.head = 0;
        this.tail = 0;
    }

    push(chunk) {
        if (!chunk || chunk.byteLength === 0) return;
        // Limita memoria retida por um frame incompleto ou corrompido.
        if (this.length + chunk.byteLength > MAX_RX_BUFFER_BYTES) {
            this.reset();
            if (this.onError) this.onError(chunk.byteLength);
            return;
        }
        const needed = this.tail + chunk.byteLength;
        if (needed > this.buf.byteLength) {
            if (this.head > 0 && (this.length + chunk.byteLength) <= this.buf.byteLength) {
                this.buf.copyWithin(0, this.head, this.tail);
                this.tail -= this.head;
                this.head = 0;
            } else {
                let newCap = Math.min(MAX_RX_BUFFER_BYTES, this.buf.byteLength * 2);
                while (newCap < this.length + chunk.byteLength) newCap = Math.min(MAX_RX_BUFFER_BYTES, newCap * 2);
                const next = new Uint8Array(newCap);
                next.set(this.buf.subarray(this.head, this.tail), 0);
                this.buf = next;
                this.view = new DataView(this.buf.buffer);
                this.tail -= this.head;
                this.head = 0;
            }
        }
        this.buf.set(chunk, this.tail);
        this.tail += chunk.byteLength;
    }

    drainPackets(interestingSet, onPacket) {
        try {
            while (this.length >= 4) {
                const len = this.view.getInt32(this.head, false);
                if (len < 2 || len > 15 * 1024 * 1024) {
                    this.reset();
                    if (this.onError) this.onError(len);
                    return;
                }
                if (this.length < 4 + len) break;

                const headerId = this.view.getInt16(this.head + 4, false);
                const bodyStart = this.head + 6;
                this.head += 4 + len;
                if (!interestingSet || interestingSet.has(headerId)) {
                    const bodyView = this.buf.subarray(bodyStart, this.head);
                    onPacket(headerId, bodyView);
                }
            }
        } finally {
            if (this.head === this.tail) {
                this.reset();
            } else if (this.head > 8192) {
                this.buf.copyWithin(0, this.head, this.tail);
                this.tail -= this.head;
                this.head = 0;
            }
        }
    }
}
