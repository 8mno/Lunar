/* ═══════════════════════════════════════════════════════════
   MEMBERS PAGE
   Reads members.json (discord_id, role, customColor, links),
   connects to the Lanyard WebSocket for live presence + avatar
   for each member, and renders a card per member. Card accent
   color is either the member's customColor override or an
   auto-extracted average color pulled from their Discord avatar.
   ═══════════════════════════════════════════════════════════ */

const LANYARD_REST = 'https://api.lanyard.rest/v1/users/';
const LANYARD_WS = 'wss://api.lanyard.rest/socket';
const DEFAULT_ACCENT = '#a78bfa';

const STATUS_LABEL = { online: 'Online', idle: 'Idle', dnd: 'Do Not Disturb', offline: 'Offline' };
const STATUS_RANK  = { online: 0, idle: 1, dnd: 1, offline: 2 };

let membersData = [];          // raw members.json entries
let presenceById = new Map();  // discord_id -> lanyard presence data
let accentById = new Map();    // discord_id -> resolved accent color
let currentSort = 'status';
let currentQuery = '';

/* ── AVATAR AVERAGE-COLOR EXTRACTION ──
   Draws the avatar to an offscreen canvas and averages pixel
   colors to get a representative accent. Falls back silently
   to DEFAULT_ACCENT on any cross-origin or decode failure. */
function extractAvatarColor(imgUrl) {
    return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
            try {
                const size = 32;
                const canvas = document.createElement('canvas');
                canvas.width = size; canvas.height = size;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, size, size);
                const { data } = ctx.getImageData(0, 0, size, size);

                let r = 0, g = 0, b = 0, count = 0;
                for (let i = 0; i < data.length; i += 4) {
                    if (data[i + 3] < 20) continue;
                    r += data[i]; g += data[i + 1]; b += data[i + 2];
                    count++;
                }
                if (!count) return resolve(DEFAULT_ACCENT);

                r = Math.round(r / count); g = Math.round(g / count); b = Math.round(b / count);
                const [h, s, l] = rgbToHsl(r, g, b);
                const [ar, ag, ab] = hslToRgb(h, Math.min(1, s * 1.15 + 0.1), Math.max(0.45, Math.min(0.72, l)));
                resolve(rgbToHex(ar, ag, ab));
            } catch {
                resolve(DEFAULT_ACCENT);
            }
        };
        img.onerror = () => resolve(DEFAULT_ACCENT);
        img.src = imgUrl;
    });
}

function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0; const l = (max + min) / 2;
    if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        switch (max) {
            case r: h = (g - b) / d + (g < b ? 6 : 0); break;
            case g: h = (b - r) / d + 2; break;
            case b: h = (r - g) / d + 4; break;
        }
        h /= 6;
    }
    return [h, s, l];
}
function hslToRgb(h, s, l) {
    let r, g, b;
    if (s === 0) { r = g = b = l; }
    else {
        const hue2rgb = (p, q, t) => {
            if (t < 0) t += 1;
            if (t > 1) t -= 1;
            if (t < 1 / 6) return p + (q - p) * 6 * t;
            if (t < 1 / 2) return q;
            if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
            return p;
        };
        const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
        const p = 2 * l - q;
        r = hue2rgb(p, q, h + 1 / 3);
        g = hue2rgb(p, q, h);
        b = hue2rgb(p, q, h - 1 / 3);
    }
    return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}
function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
}
function escapeHtml(str = '') {
    return str.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ── COLOR VALIDATION ──
   Guards against a malformed customColor value (missing #,
   wrong length, non-hex characters) silently breaking the
   card's styling. Falls back to null so the auto-extracted
   or default accent takes over instead. */
function sanitizeHex(value) {
    if (typeof value !== 'string') return null;
    const v = value.trim();
    return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(v) ? v : null;
}

/* ── DISCORD HELPERS ── */
function avatarUrl(discordUser) {
    if (!discordUser) return null;
    const { id, avatar, discriminator } = discordUser;
    if (avatar) {
        const ext = avatar.startsWith('a_') ? 'gif' : 'png';
        return `https://cdn.discordapp.com/avatars/${id}/${avatar}.${ext}?size=128`;
    }
    const idx = discriminator && discriminator !== '0'
        ? Number(discriminator) % 5
        : Number(BigInt(id) >> 22n) % 6;
    return `https://cdn.discordapp.com/embed/avatars/${idx}.png`;
}

function initialRestFetch(discordId) {
    return fetch(LANYARD_REST + discordId)
        .then(res => res.ok ? res.json() : null)
        .then(json => (json && json.success) ? json.data : null)
        .catch(() => null);
}

/* ── LIVE INDICATOR ── */
function setLiveState(state) {
    const el = document.getElementById('live-indicator');
    const text = document.getElementById('live-indicator-text');
    if (!el || !text) return;
    el.classList.toggle('connected', state === 'connected');
    text.textContent = state === 'connected' ? 'Live · updates in real time'
        : state === 'connecting' ? 'Connecting…'
        : state === 'offline' ? 'No live members to track'
        : 'Reconnecting…';
}

/* ── WEBSOCKET (real-time presence) ── */
let socket, heartbeatTimer, reconnectTimer;

function connectLanyardSocket(ids) {
    if (!ids.length) return;
    setLiveState('connecting');
    socket = new WebSocket(LANYARD_WS);

    socket.addEventListener('open', () => {
        socket.send(JSON.stringify({ op: 2, d: { subscribe_to_ids: ids } }));
    });

    socket.addEventListener('message', (event) => {
        let msg;
        try { msg = JSON.parse(event.data); } catch { return; }

        if (msg.op === 1) {
            const interval = msg.d?.heartbeat_interval || 30000;
            clearInterval(heartbeatTimer);
            heartbeatTimer = setInterval(() => {
                if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ op: 3 }));
            }, interval);
            return;
        }

        if (msg.t === 'INIT_STATE') {
            setLiveState('connected');
            const state = msg.d || {};
            Object.keys(state).forEach(id => presenceById.set(id, state[id]));
            renderGrid();
        } else if (msg.t === 'PRESENCE_UPDATE') {
            const presence = msg.d;
            if (presence?.discord_user?.id) {
                presenceById.set(presence.discord_user.id, presence);
                renderGrid();
            }
        }
    });

    socket.addEventListener('close', () => {
        setLiveState('reconnecting');
        clearInterval(heartbeatTimer);
        clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(() => connectLanyardSocket(ids), 3000);
    });

    socket.addEventListener('error', () => socket.close());
}

/* ── ACTIVITY / SPOTIFY HELPERS ── */
function getSpotify(presence) {
    return presence?.spotify || null;
}
function getPresenceLine(presence) {
    if (!presence) return { icon: 'fas fa-moon', text: 'Offline' };
    const status = presence.discord_status || 'offline';
    const customStatus = presence.activities?.find(a => a.type === 4);
    const game = presence.activities?.find(a => a.type === 0);

    if (customStatus?.state) return { icon: 'fas fa-comment', text: customStatus.state };
    if (getSpotify(presence)) return null; // Spotify gets its own rich strip
    if (game?.name) {
        const detail = game.details ? ` — ${game.details}` : '';
        return { icon: 'fas fa-gamepad', text: `Playing ${game.name}${detail}` };
    }
    return { icon: 'fas fa-circle', text: STATUS_LABEL[status] || 'Offline' };
}

/* ── CARD RENDERING ── */
function renderLinks(links = []) {
    return links.map(l => `
        <a href="${escapeHtml(l.url || '#')}" target="_blank" rel="noopener" class="member-link-btn ${escapeHtml(l.class || '')}" title="${escapeHtml(l.title || '')}">
            <i class="${escapeHtml(l.icon || 'fas fa-link')}"></i>
        </a>`).join('');
}

function buildCard(member, presence, accentColor) {
    const discordUser = presence?.discord_user;
    const displayName = escapeHtml(discordUser?.global_name || discordUser?.username || member.role || 'Team Member');
    const username = discordUser?.username ? `@${discordUser.username}` : '';
    const avatar = avatarUrl(discordUser) || 'lunar.png';
    const status = presence?.discord_status || 'offline';
    const statusLabel = STATUS_LABEL[status] || 'Offline';
    const spotify = getSpotify(presence);
    const presenceLine = getPresenceLine(presence);

    const card = document.createElement('div');
    card.className = 'member-card' + (status === 'offline' ? ' is-offline' : '');
    card.style.setProperty('--member-accent', accentColor);
    card.dataset.name = (displayName + ' ' + username).toLowerCase();
    card.dataset.role = (member.role || '').toLowerCase();

    card.innerHTML = `
        <div class="member-banner"></div>
        <div class="member-body">
            <div class="member-top">
                <div class="member-avatar-wrap">
                    <img class="member-avatar" src="${avatar}" alt="${displayName}" loading="lazy">
                    <span class="member-status-dot status-${status}" title="${statusLabel}"></span>
                </div>
                <div class="member-id">
                    <div class="member-name">${displayName}</div>
                    ${username ? `
                        <button class="member-username member-copy-btn" data-copy="${escapeHtml(username.slice(1))}" title="Copy username">
                            <span>${escapeHtml(username)}</span><i class="fas fa-copy"></i>
                        </button>
                    ` : ''}
                </div>
            </div>
            ${member.role ? `<span class="member-role">${escapeHtml(member.role)}</span>` : ''}
            ${spotify ? `
                <div class="member-spotify">
                    <img src="${spotify.album_art_url}" alt="${escapeHtml(spotify.album || '')}">
                    <div class="member-spotify-info">
                        <div class="member-spotify-track">${escapeHtml(spotify.song || '')}</div>
                        <div class="member-spotify-artist">${escapeHtml(spotify.artist || '')}</div>
                    </div>
                    <i class="fab fa-spotify member-spotify-icon"></i>
                </div>
            ` : presenceLine ? `
                <div class="member-presence"><i class="${presenceLine.icon}"></i><span>${escapeHtml(presenceLine.text)}</span></div>
            ` : ''}
            <div class="member-links">${renderLinks(member.links)}</div>
        </div>
    `;

    const copyBtn = card.querySelector('.member-copy-btn');
    if (copyBtn) {
        copyBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            navigator.clipboard.writeText(copyBtn.dataset.copy).then(() => {
                showToast('Username copied to clipboard');
            });
        });
    }

    return card;
}

function buildUnreachableCard(member) {
    const card = document.createElement('div');
    card.className = 'member-card is-offline';
    card.style.setProperty('--member-accent', sanitizeHex(member.customColor) || DEFAULT_ACCENT);
    card.dataset.name = (member.role || '').toLowerCase();
    card.dataset.role = (member.role || '').toLowerCase();
    card.innerHTML = `
        <div class="member-banner"></div>
        <div class="member-body">
            <div class="member-top">
                <div class="member-avatar-wrap">
                    <img class="member-avatar" src="lunar.png" alt="Member avatar unavailable">
                    <span class="member-status-dot status-offline"></span>
                </div>
                <div class="member-id">
                    <div class="member-name">${escapeHtml(member.role || 'Team Member')}</div>
                </div>
            </div>
            <div class="member-presence"><i class="fas fa-triangle-exclamation" style="color:var(--danger)"></i><span>Presence unavailable</span></div>
            <div class="member-links">${renderLinks(member.links)}</div>
        </div>
    `;
    return card;
}

/* ── SORT + FILTER + RENDER ── */
function sortedMembers() {
    const list = membersData.map(member => {
        const presence = presenceById.get(member.discord_id) || null;
        return { member, presence };
    });

    list.sort((a, b) => {
        if (currentSort === 'name') {
            const an = a.presence?.discord_user?.global_name || a.presence?.discord_user?.username || a.member.role || '';
            const bn = b.presence?.discord_user?.global_name || b.presence?.discord_user?.username || b.member.role || '';
            return an.localeCompare(bn);
        }
        if (currentSort === 'role') {
            return (a.member.role || '').localeCompare(b.member.role || '');
        }
        const ar = STATUS_RANK[a.presence?.discord_status] ?? 3;
        const br = STATUS_RANK[b.presence?.discord_status] ?? 3;
        return ar - br;
    });

    return list;
}

function renderGrid() {
    const grid = document.getElementById('members-grid');
    if (!grid) return;

    const list = sortedMembers();
    grid.innerHTML = '';
    const fragment = document.createDocumentFragment();
    let visibleCount = 0;

    list.forEach(({ member, presence }) => {
        let card;
        try {
            const isPlaceholder = !member.discord_id || /^0+$/.test(member.discord_id);
            const accentColor = sanitizeHex(member.customColor) || accentById.get(member.discord_id) || DEFAULT_ACCENT;
            card = isPlaceholder
                ? buildUnreachableCard(member)
                : buildCard(member, presence, accentColor);
        } catch (err) {
            console.error('Failed to render member card:', member, err);
            card = document.createElement('div');
            card.className = 'member-card is-offline';
            card.dataset.name = ''; card.dataset.role = '';
            card.innerHTML = `<div class="member-body" style="padding-top:22px;">
                <div class="member-presence"><i class="fas fa-triangle-exclamation" style="color:var(--danger)"></i><span>This member entry couldn't be rendered — check its fields in members.json.</span></div>
            </div>`;
        }

        const query = currentQuery.trim().toLowerCase();
        const matches = !query || card.dataset.name.includes(query) || card.dataset.role.includes(query);
        card.style.display = matches ? '' : 'none';
        if (matches) { card.style.animationDelay = (visibleCount * 60) + 'ms'; visibleCount++; }

        fragment.appendChild(card);
    });

    grid.appendChild(fragment);

    const total = membersData.length;
    const onlineCount = membersData.filter(m => {
        const p = presenceById.get(m.discord_id);
        return p && p.discord_status && p.discord_status !== 'offline';
    }).length;
    const countEl = document.getElementById('members-count');
    if (countEl) {
        countEl.textContent = `${total} member${total === 1 ? '' : 's'} · ${onlineCount} online`;
    }

    if (visibleCount === 0) {
        const notice = document.createElement('div');
        notice.className = 'members-empty';
        notice.innerHTML = `<i class="fas fa-satellite"></i><span>No members match "${currentQuery}".</span>`;
        grid.appendChild(notice);
    }
}

/* ── CONTROLS ── */
function setupControls() {
    const searchInput = document.getElementById('search-input');
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            currentQuery = e.target.value;
            renderGrid();
        });
    }

    const sortTabs = document.querySelectorAll('#member-sort .filter-tab');
    sortTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            sortTabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            currentSort = tab.dataset.sort;
            renderGrid();
        });
    });
}

/* ── INITIAL LOAD ── */
async function loadMembers() {
    progressSet(40);
    const grid = document.getElementById('members-grid');

    let rawText = '';
    try {
        const res = await fetch('/members.json');
        rawText = await res.text();
        membersData = JSON.parse(rawText);
    } catch (err) {
        grid.innerHTML = `<div class="members-empty">
            <i class="fas fa-triangle-exclamation" style="color:var(--danger)"></i>
            <span>members.json has a syntax error and can't be read.</span>
            <span>${escapeHtml(err.message || String(err))}</span>
            <span>Check for a missing comma, an unquoted value (colors need quotes, e.g. <code>"#7c4ddd"</code>), or a trailing comma after the last item.</span>
        </div>`;
        progressDone();
        return;
    }

    if (!Array.isArray(membersData)) {
        grid.innerHTML = `<div class="members-empty">
            <i class="fas fa-triangle-exclamation" style="color:var(--danger)"></i>
            <span>members.json must be a list ([ ... ]) of member objects.</span>
        </div>`;
        progressDone();
        return;
    }
    progressSet(60);

    if (!membersData.length) {
        grid.innerHTML = `<div class="members-empty">
            <i class="fas fa-user-astronaut"></i>
            <span>No team members added yet.</span>
            <span>Add entries to <code>members.json</code> to populate this page.</span>
        </div>`;
        progressDone();
        return;
    }

    const validIds = membersData
        .map(m => m.discord_id)
        .filter(id => id && !/^0+$/.test(id));

    // Seed with a REST fetch first so avatars/colors are ready
    // immediately, then hand off to the socket for live updates.
    // Each member is wrapped so one bad entry/network hiccup
    // can't stop the rest of the team from loading.
    await Promise.all(validIds.map(async (id) => {
        try {
            const data = await initialRestFetch(id);
            if (data) presenceById.set(id, data);

            const member = membersData.find(m => m.discord_id === id);
            const customHex = sanitizeHex(member?.customColor);
            if (customHex) { accentById.set(id, customHex); return; }

            const url = avatarUrl(data?.discord_user);
            accentById.set(id, url ? await extractAvatarColor(url) : DEFAULT_ACCENT);
        } catch (err) {
            console.error('Failed to load presence/color for', id, err);
            accentById.set(id, DEFAULT_ACCENT);
        }
    }));

    progressSet(90);
    renderGrid();
    setupControls();
    progressDone();

    if (validIds.length) connectLanyardSocket(validIds);
    else setLiveState('offline');
}

window.addEventListener('DOMContentLoaded', loadMembers);
window.addEventListener('beforeunload', () => {
    clearInterval(heartbeatTimer);
    clearTimeout(reconnectTimer);
    if (socket) socket.close();
});
