/* La-Bail maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
import * as constants from './constants.js';
import { jidDecode } from './jid-utils.js';
const createEncodeBuffer = (initial = 2048) => {
    let buf = Buffer.allocUnsafe(initial);
    let len = 0;
    const ensure = (n) => {
        const need = len + n;
        if (need <= buf.length) return;
        let next = buf.length;
        while (next < need) next *= 2;
        const grown = Buffer.allocUnsafe(next);
        buf.copy(grown, 0, 0, len);
        buf = grown;
    };
    return {
        pushByte(value) {
            ensure(1);
            buf[len++] = value & 0xff;
        },
        pushInt(value, n, littleEndian = false) {
            ensure(n);
            for (let i = 0; i < n; i++) {
                const curShift = littleEndian ? i : n - 1 - i;
                buf[len++] = (value >> (curShift * 8)) & 0xff;
            }
        },
        pushBytes(bytes) {
            if (Buffer.isBuffer(bytes) || bytes instanceof Uint8Array) {
                ensure(bytes.length);
                buf.set(bytes, len);
                len += bytes.length;
                return;
            }
            if (Array.isArray(bytes)) {
                ensure(bytes.length);
                for (let i = 0; i < bytes.length; i++) buf[len++] = bytes[i] & 0xff;
                return;
            }
            const b = Buffer.from(bytes);
            ensure(b.length);
            buf.set(b, len);
            len += b.length;
        },
        finish() {
            return buf.subarray(0, len);
        }
    };
};

export const encodeBinaryNode = (node, opts = constants, buffer = null) => {
    const state = buffer && typeof buffer.pushByte === 'function'
        ? buffer
        : createEncodeBuffer(2048);
    if (!buffer || typeof buffer.pushByte !== 'function') {
        state.pushByte(0);
    }
    encodeBinaryNodeInner(node, opts, state);
    return Buffer.from(state.finish());
};
const encodeBinaryNodeInner = ({ tag, attrs, content }, opts, buffer) => {
    const { TAGS, TOKEN_MAP } = opts;
    const pushByte = (value) => buffer.pushByte(value);
    const pushInt = (value, n, littleEndian = false) => buffer.pushInt(value, n, littleEndian);
    const pushBytes = (bytes) => buffer.pushBytes(bytes);
    const pushInt16 = (value) => {
        pushByte((value >> 8) & 0xff);
        pushByte(value & 0xff);
    };
    const pushInt20 = (value) => {
        pushByte((value >> 16) & 0x0f);
        pushByte((value >> 8) & 0xff);
        pushByte(value & 0xff);
    };
    const writeByteLength = (length) => {
        if (length >= 4294967296) {
            throw new Error('string too large to encode: ' + length);
        }
        if (length >= 1 << 20) {
            pushByte(TAGS.BINARY_32);
            pushInt(length, 4);
        }
        else if (length >= 256) {
            pushByte(TAGS.BINARY_20);
            pushInt20(length);
        }
        else {
            pushByte(TAGS.BINARY_8);
            pushByte(length);
        }
    };
    const writeStringRaw = (str) => {
        const byteLen = Buffer.byteLength(str, 'utf-8');
        writeByteLength(byteLen);
        if (byteLen === 0) return;
        // write directly into target buffer when possible
        const b = Buffer.allocUnsafe(byteLen);
        b.write(str, 0, byteLen, 'utf-8');
        pushBytes(b);
    };
    const writeJid = ({ domainType, device, user, server }) => {
        if (typeof device !== 'undefined') {
            pushByte(TAGS.AD_JID);
            pushByte(domainType || 0);
            pushByte(device || 0);
            writeString(user);
        }
        else {
            pushByte(TAGS.JID_PAIR);
            if (user.length) {
                writeString(user);
            }
            else {
                pushByte(TAGS.LIST_EMPTY);
            }
            writeString(server);
        }
    };
    const packNibble = (char) => {
        switch (char) {
            case '-':
                return 10;
            case '.':
                return 11;
            case '\0':
                return 15;
            default:
                if (char >= '0' && char <= '9') {
                    return char.charCodeAt(0) - '0'.charCodeAt(0);
                }
                throw new Error(`invalid byte for nibble "${char}"`);
        }
    };
    const packHex = (char) => {
        if (char >= '0' && char <= '9') {
            return char.charCodeAt(0) - '0'.charCodeAt(0);
        }
        if (char >= 'A' && char <= 'F') {
            return 10 + char.charCodeAt(0) - 'A'.charCodeAt(0);
        }
        if (char >= 'a' && char <= 'f') {
            return 10 + char.charCodeAt(0) - 'a'.charCodeAt(0);
        }
        if (char === '\0') {
            return 15;
        }
        throw new Error(`Invalid hex char "${char}"`);
    };
    const writePackedBytes = (str, type) => {
        if (str.length > TAGS.PACKED_MAX) {
            throw new Error('Too many bytes to pack');
        }
        pushByte(type === 'nibble' ? TAGS.NIBBLE_8 : TAGS.HEX_8);
        let roundedLength = Math.ceil(str.length / 2.0);
        if (str.length % 2 !== 0) {
            roundedLength |= 128;
        }
        pushByte(roundedLength);
        const packFunction = type === 'nibble' ? packNibble : packHex;
        const packBytePair = (v1, v2) => {
            const result = (packFunction(v1) << 4) | packFunction(v2);
            return result;
        };
        const strLengthHalf = Math.floor(str.length / 2);
        for (let i = 0; i < strLengthHalf; i++) {
            pushByte(packBytePair(str[2 * i], str[2 * i + 1]));
        }
        if (str.length % 2 !== 0) {
            pushByte(packBytePair(str[str.length - 1], '\x00'));
        }
    };
    const isNibble = (str) => {
        if (!str || str.length > TAGS.PACKED_MAX) {
            return false;
        }
        for (const char of str) {
            const isInNibbleRange = char >= '0' && char <= '9';
            if (!isInNibbleRange && char !== '-' && char !== '.') {
                return false;
            }
        }
        return true;
    };
    const isHex = (str) => {
        if (!str || str.length > TAGS.PACKED_MAX) {
            return false;
        }
        for (const char of str) {
            const isInNibbleRange = char >= '0' && char <= '9';
            if (!isInNibbleRange && !(char >= 'A' && char <= 'F')) {
                return false;
            }
        }
        return true;
    };
    const writeString = (str) => {
        if (str === undefined || str === null) {
            pushByte(TAGS.LIST_EMPTY);
            return;
        }
        if (str === '') {
            writeStringRaw(str);
            return;
        }
        const tokenIndex = TOKEN_MAP[str];
        if (tokenIndex) {
            if (typeof tokenIndex.dict === 'number') {
                pushByte(TAGS.DICTIONARY_0 + tokenIndex.dict);
            }
            pushByte(tokenIndex.index);
        }
        else if (isNibble(str)) {
            writePackedBytes(str, 'nibble');
        }
        else if (isHex(str)) {
            writePackedBytes(str, 'hex');
        }
        else {
            const decodedJid = jidDecode(str);
            if (decodedJid) {
                writeJid(decodedJid);
            }
            else {
                writeStringRaw(str);
            }
        }
    };
    const writeListStart = (listSize) => {
        if (listSize === 0) {
            pushByte(TAGS.LIST_EMPTY);
        }
        else if (listSize < 256) {
            pushBytes([TAGS.LIST_8, listSize]);
        }
        else {
            pushByte(TAGS.LIST_16);
            pushInt16(listSize);
        }
    };
    if (!tag) {
        throw new Error('Invalid node: tag cannot be undefined');
    }
    const validAttributes = Object.keys(attrs || {}).filter(k => typeof attrs[k] !== 'undefined' && attrs[k] !== null);
    writeListStart(2 * validAttributes.length + 1 + (typeof content !== 'undefined' ? 1 : 0));
    writeString(tag);
    for (const key of validAttributes) {
        if (typeof attrs[key] === 'string') {
            writeString(key);
            writeString(attrs[key]);
        }
    }
    if (typeof content === 'string') {
        writeString(content);
    }
    else if (Buffer.isBuffer(content) || content instanceof Uint8Array) {
        writeByteLength(content.length);
        pushBytes(content);
    }
    else if (Array.isArray(content)) {
        const validContent = content.filter(item => item && (item.tag || Buffer.isBuffer(item) || item instanceof Uint8Array || typeof item === 'string'));
        writeListStart(validContent.length);
        for (const item of validContent) {
            encodeBinaryNodeInner(item, opts, buffer);
        }
    }
    else if (typeof content === 'undefined') {

    }
    else {
        throw new Error(`invalid children for header "${tag}": ${content} (${typeof content})`);
    }
    return buffer;
};
