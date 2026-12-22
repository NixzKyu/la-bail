export interface ParsedJid {
    input: unknown;
    raw: string;
    jid: string;
    normalized: string;
    user: string;
    server: string;
    device?: number;
    domainType: number;
    isGroup: boolean;
    isNewsletter: boolean;
    isLid: boolean;
    isBroadcast: boolean;
    isUser: boolean;
}

export interface ParsedLid {
    input: unknown;
    jid: string;
    user: string;
    server: 'lid';
    device?: number;
}

export interface ParsedGroupId {
    input: unknown;
    type: 'group_jid' | 'group_invite';
    jid: string | null;
    user?: string | null;
    server?: 'g.us';
    inviteCode?: string;
    url?: string;
}

export interface ParsedChannelId {
    input: unknown;
    type: 'channel_jid' | 'channel_invite';
    jid: string | null;
    user?: string | null;
    server?: 'newsletter';
    inviteCode?: string;
    url?: string;
}

export type ParsedWaTarget =
    | ({ kind: 'user' } & ParsedJid)
    | ({ kind: 'lid' } & ParsedLid)
    | ({ kind: 'group' } & ParsedGroupId)
    | ({ kind: 'channel' } & ParsedChannelId);

export declare const parseJid: (input: unknown) => ParsedJid | null;
export declare const normalizeJid: (input: unknown) => string | null;
export declare const parseLid: (input: unknown) => ParsedLid | null;
export declare const parseGroupId: (input: unknown) => ParsedGroupId | null;
export declare const parseChannelId: (input: unknown) => ParsedChannelId | null;
export declare const parseWaTarget: (input: unknown) => ParsedWaTarget | null;
