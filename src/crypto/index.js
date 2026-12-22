/* La-Bail maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'crypto';
import * as curve from 'libsignal/src/curve.js';
import { KEY_BUNDLE_TYPE } from '../Defaults/index.js';

export function md5(buffer) {
    return createHash('md5').update(buffer).digest();
}

// HKDF-SHA256 (sync, ori Baileys compatible)
export function hkdf(buffer, expandedLength, info) {
    const salt = info?.salt ? Buffer.from(info.salt) : Buffer.alloc(32);
    const infoBytes = info?.info ? Buffer.from(typeof info.info === 'string' ? info.info : info.info) : Buffer.alloc(0);

    // Extract
    const prk = createHmac('sha256', salt).update(Buffer.from(buffer)).digest();

    // Expand
    const hashLen = 32;
    const n = Math.ceil(expandedLength / hashLen);
    const out = Buffer.allocUnsafe(n * hashLen);
    let t = Buffer.alloc(0);
    const counter = Buffer.alloc(1);
    for (let i = 1; i <= n; i++) {
        counter[0] = i;
        const h = createHmac('sha256', prk);
        if (t.length) h.update(t);
        if (infoBytes.length) h.update(infoBytes);
        h.update(counter);
        t = h.digest();
        t.copy(out, (i - 1) * hashLen);
    }
    return out.subarray(0, expandedLength);
}

const { subtle } = globalThis.crypto;

export const generateSignalPubKey = (pubKey) => pubKey.length === 33 ? pubKey : Buffer.concat([KEY_BUNDLE_TYPE, pubKey]);
export const Curve = {
    generateKeyPair: () => {
        const { pubKey, privKey } = curve.generateKeyPair();
        return {
            private: Buffer.from(privKey),

            public: Buffer.from(pubKey.slice(1))
        };
    },
    sharedKey: (privateKey, publicKey) => {
        const shared = curve.calculateAgreement(generateSignalPubKey(publicKey), privateKey);
        return Buffer.from(shared);
    },
    sign: (privateKey, buf) => curve.calculateSignature(privateKey, buf),
    verify: (pubKey, message, signature) => {
        try {
            curve.verifySignature(generateSignalPubKey(pubKey), message, signature);
            return true;
        }
        catch (error) {
            return false;
        }
    }
};
export const signedKeyPair = (identityKeyPair, keyId) => {
    const preKey = Curve.generateKeyPair();
    const pubKey = generateSignalPubKey(preKey.public);
    const signature = Curve.sign(identityKeyPair.private, pubKey);
    return { keyPair: preKey, signature, keyId };
};
const GCM_TAG_LENGTH = 128 >> 3;

export function aesEncryptGCM(plaintext, key, iv, additionalData) {
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(additionalData);
    return Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]);
}

export function aesDecryptGCM(ciphertext, key, iv, additionalData) {
    const decipher = createDecipheriv('aes-256-gcm', key, iv);

    const enc = ciphertext.slice(0, ciphertext.length - GCM_TAG_LENGTH);
    const tag = ciphertext.slice(ciphertext.length - GCM_TAG_LENGTH);

    decipher.setAAD(additionalData);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]);
}
export function aesEncryptCTR(plaintext, key, iv) {
    const cipher = createCipheriv('aes-256-ctr', key, iv);
    return Buffer.concat([cipher.update(plaintext), cipher.final()]);
}
export function aesDecryptCTR(ciphertext, key, iv) {
    const decipher = createDecipheriv('aes-256-ctr', key, iv);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

export function aesDecrypt(buffer, key) {
    return aesDecryptWithIV(buffer.subarray(16), key, buffer.subarray(0, 16));
}

export function aesDecryptWithIV(buffer, key, IV) {
    const aes = createDecipheriv('aes-256-cbc', key, IV);
    return Buffer.concat([aes.update(buffer), aes.final()]);
}

export function aesEncrypt(buffer, key) {
    const IV = randomBytes(16);
    const aes = createCipheriv('aes-256-cbc', key, IV);
    return Buffer.concat([IV, aes.update(buffer), aes.final()]);
}

export function aesEncrypWithIV(buffer, key, IV) {
    const aes = createCipheriv('aes-256-cbc', key, IV);
    return Buffer.concat([aes.update(buffer), aes.final()]);
}

export function hmacSign(buffer, key, variant = 'sha256') {
    return createHmac(variant, key).update(buffer).digest();
}
export function sha256(buffer) {
    return createHash('sha256').update(buffer).digest();
}
export async function derivePairingCodeKey(pairingCode, salt) {

    const encoder = new TextEncoder();
    const pairingCodeBuffer = encoder.encode(pairingCode);
    const saltBuffer = new Uint8Array(salt instanceof Uint8Array ? salt : new Uint8Array(salt));

    const keyMaterial = await subtle.importKey('raw', pairingCodeBuffer, { name: 'PBKDF2' }, false, [
        'deriveBits'
    ]);

    const derivedBits = await subtle.deriveBits({
        name: 'PBKDF2',
        salt: saltBuffer,
        iterations: 2 << 16,
        hash: 'SHA-256'
    }, keyMaterial, 32 * 8
    );
    return Buffer.from(derivedBits);
}
