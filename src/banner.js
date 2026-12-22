/* La-Bail maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
import { existsSync, readFileSync } from 'fs';
import { sep } from 'path';
import { fileURLToPath } from 'url';
import { DEFAULT_CONNECTION_CONFIG } from './Defaults/index.js';

const RESET = '\x1b[0m';
const STYLES = {
    purple: '38;2;139;92;246',
    blue: '38;2;96;165;250',
    cyan: '38;2;34;211;238',
    green: '38;2;34;197;94',
    yellow: '38;2;251;191;36',
    red: '38;2;239;68;68',
    white: '38;2;226;232;240',
    dim: '38;2;148;163;184',
};

const readPackage = () => {
    try {
        return JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    }
    catch {
        return { name: 'la-bail', version: 'unknown', engines: {} };
    }
};

const detectSource = () => {
    const location = fileURLToPath(import.meta.url);
    if (location.includes(`${sep}node_modules${sep}`)) return 'npm';
    try {
        if (existsSync(new URL('../.git', import.meta.url))) return 'local/git';
    }
    catch {}
    return 'local';
};

const minimumNode = (engines = {}) => {
    const match = /(\d+)/.exec(engines.node || '');
    return match ? Number(match[1]) : null;
};

const paintFor = (enabled) => (style, text) => enabled ? `\x1b[${STYLES[style] || STYLES.white}m${text}${RESET}` : text;

export const buildStartupBanner = (options = {}) => {
    const pkg = options.packageJson || readPackage();
    const env = options.env || process.env;
    const source = options.source || detectSource();
    const clientVersion = options.clientVersion || DEFAULT_CONNECTION_CONFIG.version;
    const nodeVersion = options.nodeVersion || process.version;
    const enabled = options.color ?? (env.NO_COLOR == null && Boolean(process.stdout.isTTY));
    const p = paintFor(enabled);
    const minimum = minimumNode(pkg.engines);
    const nodeMajor = Number(nodeVersion.replace(/^v/, '').split('.')[0]);
    const nodeOk = minimum === null || nodeMajor >= minimum;
    const name = pkg.name || 'la-bail';
    const version = pkg.version || 'unknown';
    const nodeStatus = nodeOk ? p('green', 'ok') : p('red', `need >=${minimum}`);
    const tz = env.TZ || Intl.DateTimeFormat().resolvedOptions().timeZone || 'system';
    const line = p('purple', '  ─────────────────────────────────────────────');

    return [
        '',
        line,
        `  ${p('purple', '⚡')} ${p('white', 'La-Bail')} ${p('dim', 'socket engine')}`,
        line,
        `  ${p('blue', '◈')} ${p('dim', 'Package')}   ${p('white', `${name}@${version}`)} ${p('dim', `(${source})`)}`,
        `  ${p('blue', '◈')} ${p('dim', 'Node')}      ${p('white', nodeVersion)} ${p('dim', '·')} ${p('white', `${process.platform} ${process.arch}`)} ${p('dim', '·')} ${nodeStatus}`,
        `  ${p('blue', '◈')} ${p('dim', 'WA Web')}    ${p('white', clientVersion.join('.'))}`,
        `  ${p('blue', '◈')} ${p('dim', 'Env')}       ${p('white', `NODE_ENV=${env.NODE_ENV || 'development'}`)} ${p('dim', '·')} ${p('white', tz)}`,
        line,
        ''
    ].join('\n');
};

let printed = false;

export const printStartupBanner = (options = {}) => {
    const env = options.env || process.env;
    const disabled = env.LA_BAIL_BANNER === '0' || env.LA_BAIL_BANNER === 'false';
    if (printed || disabled) {
        return false;
    }
    printed = true;
    console.log(buildStartupBanner({ ...options, env }));
    return true;
};
