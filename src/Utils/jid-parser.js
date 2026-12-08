import { jidDecode, jidEncode, jidNormalizedUser, isJidGroup, isJidNewsletter, isLidUser, isJidBroadcast, S_WHATSAPP_NET } from '../WABinary/index.js';

const digitsOnly = (value) => String(value || '').replace(/\D/g, '');

const stripWaPrefix = (value) => String(value || '').trim().replace(/^(whatsapp:)?/i, '').trim();

const normalizePhone = (value) => {
    let digits = digitsOnly(value);
    if (!digits) return '';
    if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
    if (digits.startsWith('8')) digits = `62${digits}`;
    return digits;
};

export const parseJid = (input) => {
    const raw = stripWaPrefix(input);
    if (!raw) return null;

    if (raw.includes('@')) {
        const decoded = jidDecode(raw);
        if (!decoded) return null;
        const normalized = jidNormalizedUser(raw) || raw;
        return {
            input,
            raw,
            jid: raw,
            normalized,
            user: decoded.user,
            server: decoded.server,
            device: decoded.device,
            domainType: decoded.domainType,
            isGroup: isJidGroup(raw),
            isNewsletter: isJidNewsletter(raw),
            isLid: isLidUser(raw),
            isBroadcast: isJidBroadcast(raw),
            isUser: decoded.server === 's.whatsapp.net' || decoded.server === 'c.us'
        };
    }

    const digits = normalizePhone(raw);
    if (!digits) return null;
    const jid = jidEncode(digits, S_WHATSAPP_NET.replace('@', ''));
    return {
        input,
        raw,
        jid,
        normalized: jid,
        user: digits,
        server: 's.whatsapp.net',
        device: undefined,
        domainType: 0,
        isGroup: false,
        isNewsletter: false,
        isLid: false,
        isBroadcast: false,
        isUser: true
    };
};

export const normalizeJid = (input) => parseJid(input)?.jid || null;

export const parseLid = (input) => {
    const raw = stripWaPrefix(input);
    if (!raw) return null;
    if (raw.includes('@')) {
        if (!isLidUser(raw)) return null;
        const decoded = jidDecode(raw);
        return decoded ? { input, jid: raw, user: decoded.user, server: 'lid', device: decoded.device } : null;
    }
    const digits = digitsOnly(raw);
    if (!digits) return null;
    const jid = jidEncode(digits, 'lid');
    return { input, jid, user: digits, server: 'lid', device: undefined };
};

export const parseGroupId = (input) => {
    const raw = stripWaPrefix(input);
    if (!raw) return null;

    const inviteMatch = raw.match(/chat\.whatsapp\.com\/(?:invite\/)?([A-Za-z0-9_-]+)/i);
    if (inviteMatch?.[1]) {
        return {
            input,
            type: 'group_invite',
            inviteCode: inviteMatch[1],
            jid: null,
            url: `https://chat.whatsapp.com/${inviteMatch[1]}`
        };
    }

    if (raw.includes('@')) {
        if (!isJidGroup(raw)) return null;
        const decoded = jidDecode(raw);
        return { input, type: 'group_jid', jid: raw, user: decoded?.user || null, server: 'g.us' };
    }

    const digits = digitsOnly(raw);
    if (!digits) return null;
    const jid = jidEncode(digits, 'g.us');
    return { input, type: 'group_jid', jid, user: digits, server: 'g.us' };
};

export const parseChannelId = (input) => {
    const raw = stripWaPrefix(input);
    if (!raw) return null;

    const channelMatch = raw.match(/(?:https?:\/\/)?(?:www\.)?whatsapp\.com\/channel\/([A-Za-z0-9_-]+)/i);
    if (channelMatch?.[1]) {
        return {
            input,
            type: 'channel_invite',
            inviteCode: channelMatch[1],
            jid: null,
            url: `https://whatsapp.com/channel/${channelMatch[1]}`
        };
    }

    if (raw.includes('@')) {
        if (!isJidNewsletter(raw)) return null;
        const decoded = jidDecode(raw);
        return { input, type: 'channel_jid', jid: raw, user: decoded?.user || null, server: 'newsletter' };
    }

    const digits = digitsOnly(raw);
    if (!digits) return null;
    const jid = jidEncode(digits, 'newsletter');
    return { input, type: 'channel_jid', jid, user: digits, server: 'newsletter' };
};

export const parseWaTarget = (input) => {
    const raw = stripWaPrefix(input);
    if (!raw) return null;

    const channel = parseChannelId(raw);
    if (channel && (channel.type === 'channel_invite' || channel.jid)) {
        if (raw.includes('whatsapp.com/channel/') || isJidNewsletter(raw)) return { kind: 'channel', ...channel };
    }

    const group = parseGroupId(raw);
    if (group && (group.type === 'group_invite' || (group.jid && isJidGroup(group.jid)))) {
        if (raw.includes('chat.whatsapp.com/') || isJidGroup(raw)) return { kind: 'group', ...group };
    }

    const lid = parseLid(raw);
    if (lid && isLidUser(raw)) return { kind: 'lid', ...lid };

    const jid = parseJid(raw);
    if (!jid) return null;
    if (jid.isGroup) return { kind: 'group', type: 'group_jid', jid: jid.jid, user: jid.user, server: 'g.us', input };
    if (jid.isNewsletter) return { kind: 'channel', type: 'channel_jid', jid: jid.jid, user: jid.user, server: 'newsletter', input };
    if (jid.isLid) return { kind: 'lid', jid: jid.jid, user: jid.user, server: 'lid', device: jid.device, input };
    return { kind: 'user', ...jid };
};
