/* La-Bail maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
import { hkdf } from './index.js';

/**
 * LT Hash - summation based hash algorithm that maintains integrity over a series of mutations.
 * (Ori Baileys logic, sync local impl)
 */
const o = 128;

class d {
    constructor(e) {
        this.salt = e;
    }
    add(e, t) {
        for (const item of t) {
            e = this._addSingle(e, item);
        }
        return e;
    }
    subtract(e, t) {
        for (const item of t) {
            e = this._subtractSingle(e, item);
        }
        return e;
    }
    subtractThenAdd(base, toSubtract, toAdd) {
        return this.add(this.subtract(base, toSubtract), toAdd);
    }
    _addSingle(e, t) {
        const n = new Uint8Array(hkdf(Buffer.from(t), o, { info: this.salt })).buffer;
        return this.performPointwiseWithOverflow(e, n, (a, b) => a + b);
    }
    _subtractSingle(e, t) {
        const n = new Uint8Array(hkdf(Buffer.from(t), o, { info: this.salt })).buffer;
        return this.performPointwiseWithOverflow(e, n, (a, b) => a - b);
    }
    performPointwiseWithOverflow(e, t, r) {
        const n = new DataView(e instanceof ArrayBuffer ? e : e.buffer.slice(e.byteOffset, e.byteOffset + e.byteLength));
        const i = new DataView(t instanceof ArrayBuffer ? t : t.buffer.slice(t.byteOffset, t.byteOffset + t.byteLength));
        const a = new ArrayBuffer(n.byteLength);
        const s = new DataView(a);
        for (let idx = 0; idx < n.byteLength; idx += 2) {
            s.setUint16(idx, r(n.getUint16(idx, true), i.getUint16(idx, true)), true);
        }
        return a;
    }
}

// compat: bridge-style named class + ori export
export class LTHashAntiTampering extends d {
    constructor() {
        super('WhatsApp Patch Integrity');
    }
}

export const LT_HASH_ANTI_TAMPERING = new LTHashAntiTampering();
