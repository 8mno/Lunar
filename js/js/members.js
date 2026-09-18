/* ═══════════════════════════════════════════════════════════
   MEMBERS PAGE
   Reads members.json (discord_id, role, customColor, links),
   connects to the Lanyard WebSocket for live presence + avatar
   for each member, and renders a card per member. Card accent
   color is either the member's customColor override or an
   auto-extracted average color pulled from their Discord avatar.

   Avatar decorations and profile banners are NOT part of Lanyard's
   presence data (Discord doesn't send them over presence updates) —
   those come from /api/profile-cache, which reads a table that
   /api/profiles.js (a daily cron job using a bot token) keeps in
   sync from Discord's REST API. That data is optional and purely
   decorative: its absence never blocks a card from rendering.

   Nameplates are intentionally not shown: Discord's API marks the
   nameplate "label" field as unused, and it returns an internal
   accessibility key rather than a real display name, so there's
   nothing reliable to show for it right now.
   ═══════════════════════════════════════════════════════════ */

const LANYARD_REST = 'https://api.lanyard.rest/v1/users/';
const LANYARD_WS = 'wss://api.lanyard.rest/socket';
const DEFAULT_ACCENT = '#a78bfa';

const STATUS_LABEL = { online: 'Online', idle: 'Idle', dnd: 'Do Not Disturb', offline: 'Offline' };
const STATUS_RANK  = { online: 0, idle: 1, dnd: 1, offline: 2 };

let membersData = [];          // raw members.json entries
let presenceById = new Map();  // discord_id -> lanyard presence data
let accentById = new Map();    // discord_id -> resolved accent color
let profileCacheById = new Map(); // discord_id -> { avatar_decoration_url, banner_url, banner_color }
let currentSort = 'status';
let currentQuery = '';

/* ── AVATAR ACCENT-COLOR EXTRACTION ──
   Draws the avatar to an offscreen canvas and finds a vibrant,
   representative hue rather than a flat pixel average — bucketing by
   hue (weighted by both pixel count and saturation) so the color
   that actually reads as "the color" of the image wins, instead of a
   muddy average across skin tones, background, and highlights. Falls
   back to a neutral gray for genuinely grayscale/monochrome avatars,
   and to DEFAULT_ACCENT on any cross-origin or decode failure. */
function extractAvatarColor(imgUrl) {
    return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
            try {
                const size = 48; // downsample for speed — an average, not detail
                const canvas = document.createElement('canvas');
                canvas.width = size; canvas.height = size;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, size, size);
                const { data } = ctx.getImageData(0, 0, size, size);

                // Bucket pixels by hue, weighting toward saturated + mid-
                // brightness pixels, since those read as "the color" of an
                // image to a human eye.
                let bestScore = -1;
                let bestColor = null;
                const buckets = {};

                for (let i = 0; i < data.length; i += 4) {
                    const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
                    if (a < 200) continue;

                    const [h, s, l] = rgbToHsl(r, g, b);
                    const hDeg = h * 360, sPct = s * 100, lPct = l * 100;
                    if (lPct < 12 || lPct > 92) continue; // skip near-black / near-white
                    if (sPct < 15) continue; // skip near-grayscale pixels — these often
                    // carry a tiny, meaningless hue from compression noise or
                    // anti-aliasing, and without this filter a black-and-white
                    // image can end up "voting" for a color that was never
                    // visually present.

                    const hueBucket = Math.round(hDeg / 12) * 12;
                    const score = sPct; // prioritize saturation

                    if (!buckets[hueBucket]) buckets[hueBucket] = { count: 0, sSum: 0, lSum: 0 };
                    buckets[hueBucket].count++;
                    buckets[hueBucket].sSum += sPct;
                    buckets[hueBucket].lSum += lPct;

                    if (score > bestScore) {
                        bestScore = score;
                        bestColor = { h: hDeg, s: sPct, l: lPct };
                    }
                }

                // Prefer the most populous saturated hue bucket over a single
                // outlier pixel or a small decorative accent — weighting must
                // favor pixel *count* strongly, not just average saturation,
                // or a small but vivid decoration (e.g. a colored border
                // around an otherwise black-and-white photo) can outvote the
                // actual dominant image content.
                let totalColorfulPixels = 0;
                for (const bucket of Object.values(buckets)) totalColorfulPixels += bucket.count;

                let topBucket = null;
                let topBucketScore = -1;
                for (const [hue, bucket] of Object.entries(buckets)) {
                    const avgS = bucket.sSum / bucket.count;
                    const shareOfImage = bucket.count / totalColorfulPixels;
                    const weight = bucket.count * (0.5 + avgS / 200);
                    if (weight > topBucketScore) {
                        topBucketScore = weight;
                        topBucket = { h: Number(hue), s: avgS, l: bucket.lSum / bucket.count, shareOfImage };
                    }
                }

                // If even the winning bucket only accounts for a sliver of
                // the image's colorful pixels, it isn't representative
                // enough to color the whole card — treat this as grayscale.
                if (topBucket && topBucket.shareOfImage < 0.12) topBucket = null;

                const chosen = topBucket || bestColor;
                if (!chosen) {
                    // No sufficiently colorful pixels — grayscale/monochrome
                    // avatar. A neutral slate accent reads better than a
                    // fabricated hue.
                    return resolve('#9599a6');
                }

                // Normalize into a pleasant accent range: keep hue, boost
                // saturation, clamp lightness so it stays legible on the
                // card's dark background.
                const s = Math.min(Math.max(chosen.s, 45), 85) / 100;
                const l = Math.min(Math.max(chosen.l, 55), 72) / 100;
                const [ar, ag, ab] = hslToRgb(chosen.h / 360, s, l);
                resolve(rgbToHex(ar, ag, ab));
            } catch (err) {
                // getImageData can throw on a cross-origin-tainted canvas if
                // the avatar host doesn't send CORS headers.
                console.warn('Color extraction skipped:', err.message);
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

// A quiet, hover-only relative-time label for cached profile data
// (e.g. "Synced 4h ago") — not shown anywhere by default, just
// available as a tooltip for anyone checking whether the daily sync
// is actually running.
function relativeTime(isoString) {
    if (!isoString) return null;
    const then = new Date(isoString).getTime();
    if (Number.isNaN(then)) return null;
    const diffMs = Date.now() - then;
    const mins = Math.round(diffMs / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.round(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.round(hours / 24);
    return `${days}d ago`;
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
let reconnectDelay = 1000; // grows on repeated failures, resets on a successful connection

function connectLanyardSocket(ids) {
    if (!ids.length) return;
    setLiveState('connecting');
    socket = new WebSocket(LANYARD_WS);

    socket.addEventListener('open', () => {
        socket.send(JSON.stringify({ op: 2, d: { subscribe_to_ids: ids } }));
        reconnectDelay = 1000; // reset backoff once a connection actually succeeds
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
                // Re-sorting by status needs the whole grid rebuilt so
                // the member can move position; name/role sort order
                // never changes from a presence update, so just that
                // one card can be refreshed in place — no restarted
                // animations or lost scroll position for everyone else.
                if (currentSort === 'status') renderGrid();
                else updateSingleCard(presence.discord_user.id);
            }
        }
    });

    socket.addEventListener('close', () => {
        setLiveState('reconnecting');
        clearInterval(heartbeatTimer);
        clearTimeout(reconnectTimer);
        // Back off exponentially (1s, 2s, 4s... capped at 30s) instead of
        // retrying at a fixed interval, so a real outage on Lanyard's end
        // doesn't get hammered with reconnect attempts every few seconds.
        reconnectTimer = setTimeout(() => connectLanyardSocket(ids), reconnectDelay);
        reconnectDelay = Math.min(reconnectDelay * 2, 30000);
    });

    socket.addEventListener('error', () => socket.close());
}

/* ── ACTIVITY HELPERS ──
   Discord activities come in 6 types (see Discord's gateway docs):
   0 Playing, 1 Streaming, 2 Listening, 3 Watching, 4 Custom status,
   5 Competing. Lanyard also exposes Spotify separately as `spotify`
   when the built-in Spotify integration is active, with richer data
   (album art, song, artist) than the generic activity object — other
   listening activities (YouTube Music, Apple Music, etc.) only come
   through as a type-2 activity, so both paths are handled here. */
const ACTIVITY_VERB = {
    0: 'Playing',
    1: 'Streaming',
    2: 'Listening to',
    3: 'Watching',
    5: 'Competing in',
};
const ACTIVITY_ICON = {
    0: 'fas fa-gamepad',
    1: 'fas fa-tower-broadcast',
    2: 'fas fa-headphones',
    3: 'fas fa-tv',
    5: 'fas fa-trophy',
};

function getSpotify(presence) {
    return presence?.spotify || null;
}

// Returns the single most relevant thing to show for this member:
// their custom status takes priority, then Spotify (richest data),
// then the first non-custom activity Discord is reporting, in the
// order Discord itself shows them.
function getPrimaryActivity(presence) {
    if (!presence) return null;

    const customStatus = presence.activities?.find(a => a.type === 4);
    if (customStatus?.state) {
        return { kind: 'custom', emoji: customStatus.emoji, text: customStatus.state };
    }

    const spotify = getSpotify(presence);
    if (spotify) return { kind: 'spotify', spotify };

    const activity = presence.activities?.find(a => a.type !== 4);
    if (activity) {
        const verb = ACTIVITY_VERB[activity.type] || 'Playing';
        const icon = ACTIVITY_ICON[activity.type] || 'fas fa-gamepad';
        const line1 = `${verb} ${activity.name || ''}`.trim();
        const line2 = activity.details || activity.state || '';
        return { kind: 'activity', icon, line1, line2, imageUrl: activityImageUrl(activity) };
    }

    return null;
}

// Large/small images for rich presence (e.g. game cover art) use
// Discord's asset-key scheme, which can point at either a Discord
// CDN app-asset or an external https URL depending on the source.
function activityImageUrl(activity) {
    const key = activity?.assets?.large_image;
    if (!key) return null;
    if (key.startsWith('mp:external/')) {
        return 'https://media.discordapp.net/external/' + key.replace('mp:external/', '');
    }
    if (activity.application_id) {
        return `https://cdn.discordapp.com/app-assets/${activity.application_id}/${key}.png`;
    }
    return null;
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
    const activity = getPrimaryActivity(presence);
    const profile = profileCacheById.get(member.discord_id) || null;
    const syncedLabel = profile?.updated_at ? relativeTime(profile.updated_at) : null;

    const card = document.createElement('div');
    card.className = 'member-card' + (status === 'offline' ? ' is-offline' : '');
    card.style.setProperty('--member-accent', accentColor);
    if (profile?.banner_color) card.style.setProperty('--member-banner-color', profile.banner_color);
    card.dataset.discordId = member.discord_id || '';
    card.dataset.name = (displayName + ' ' + username).toLowerCase();
    card.dataset.role = (member.role || '').toLowerCase();

    card.innerHTML = `
        <div class="member-banner${profile?.banner_url ? ' has-image' : ''}"${profile?.banner_url ? ` style="background-image:url('${escapeHtml(profile.banner_url)}')"` : ''}${syncedLabel ? ` title="Profile data synced ${escapeHtml(syncedLabel)}"` : ''}></div>
        <div class="member-body">
            <div class="member-top">
                <a class="member-avatar-wrap${profile?.avatar_decoration_url ? ' has-decoration' : ''}" href="https://discord.com/users/${escapeHtml(member.discord_id)}" target="_blank" rel="noopener" title="Open ${displayName}'s Discord profile">
                    <img class="member-avatar" src="${avatar}" alt="${displayName}" loading="lazy">
                    ${profile?.avatar_decoration_url ? `<img class="member-avatar-decoration" src="${escapeHtml(profile.avatar_decoration_url)}" alt="" loading="lazy" onerror="this.remove()">` : ''}
                    <span class="member-status-badge status-${status}" title="${statusLabel}">${statusGlyph(status)}</span>
                </a>
                <div class="member-id">
                    <div class="member-name">${displayName}</div>
                    ${username ? `
                        <button class="member-username member-copy-btn" data-copy="${escapeHtml(username.slice(1))}" title="Copy username">
                            <span>${escapeHtml(username)}</span><i class="fas fa-copy"></i>
                        </button>
                    ` : ''}
                </div>
            </div>
            <div class="member-tags-row">
                ${member.role ? `<span class="member-role">${escapeHtml(member.role)}</span>` : ''}
            </div>
            <div class="member-status-pill status-${status}">
                <span class="member-status-pill-dot"></span>
                <span>${statusLabel}</span>
            </div>
            ${renderActivity(activity)}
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

// Discord's own status dots are plain circles, but the badge on a
// profile popout cuts a notch out of the avatar ring and shows a
// small glyph (a moon for idle, a dash for DND) rather than just a
// color — this mirrors that instead of a flat colored dot.
function statusGlyph(status) {
    if (status === 'idle') return '<i class="fas fa-moon"></i>';
    if (status === 'dnd') return '<i class="fas fa-minus"></i>';
    if (status === 'online') return '';
    return '<i class="fas fa-moon" style="opacity:.5"></i>';
}

function renderActivity(activity) {
    if (!activity) return '';

    if (activity.kind === 'custom') {
        return `
            <div class="member-activity member-activity-custom">
                ${activity.emoji ? `<span class="member-activity-emoji">${renderEmoji(activity.emoji)}</span>` : ''}
                <span>${escapeHtml(activity.text)}</span>
            </div>`;
    }

    if (activity.kind === 'spotify') {
        const s = activity.spotify;
        return `
            <div class="member-activity member-activity-rich member-activity-spotify">
                <img class="member-activity-art" src="${escapeHtml(s.album_art_url || '')}" alt="${escapeHtml(s.album || '')}">
                <div class="member-activity-info">
                    <div class="member-activity-kicker"><i class="fab fa-spotify"></i><span>Listening to Spotify</span></div>
                    <div class="member-activity-title">${escapeHtml(s.song || '')}</div>
                    <div class="member-activity-sub">by ${escapeHtml(s.artist || '')}</div>
                </div>
            </div>`;
    }

    // Generic rich-presence activity: Playing / Streaming / Listening /
    // Watching / Competing, with optional cover art and a detail line.
    return `
        <div class="member-activity member-activity-rich">
            ${activity.imageUrl ? `<img class="member-activity-art" src="${escapeHtml(activity.imageUrl)}" alt="">` : `<div class="member-activity-art member-activity-art-fallback"><i class="${activity.icon}"></i></div>`}
            <div class="member-activity-info">
                <div class="member-activity-title">${escapeHtml(activity.line1)}</div>
                ${activity.line2 ? `<div class="member-activity-sub">${escapeHtml(activity.line2)}</div>` : ''}
            </div>
        </div>`;
}

// Discord custom-status emoji can be a real image (custom server
// emoji) or a plain unicode character — Lanyard gives both cases the
// same shape, distinguished by whether an id is present.
function renderEmoji(emoji) {
    if (emoji?.id) {
        const ext = emoji.animated ? 'gif' : 'png';
        const url = `https://cdn.discordapp.com/emojis/${emoji.id}.${ext}?size=32`;
        return `<img src="${escapeHtml(url)}" alt="${escapeHtml(emoji.name || '')}" class="member-status-emoji-img">`;
    }
    return escapeHtml(emoji?.name || '');
}

function buildUnreachableCard(member) {
    const card = document.createElement('div');
    card.className = 'member-card is-offline';
    card.style.setProperty('--member-accent', sanitizeHex(member.customColor) || DEFAULT_ACCENT);
    card.dataset.discordId = member.discord_id || '';
    card.dataset.name = (member.role || '').toLowerCase();
    card.dataset.role = (member.role || '').toLowerCase();
    card.innerHTML = `
        <div class="member-banner"></div>
        <div class="member-body">
            <div class="member-top">
                <div class="member-avatar-wrap">
                    <img class="member-avatar" src="lunar.png" alt="Member avatar unavailable">
                    <span class="member-status-badge status-offline">${statusGlyph('offline')}</span>
                </div>
                <div class="member-id">
                    <div class="member-name">${escapeHtml(member.role || 'Team Member')}</div>
                </div>
            </div>
            <div class="member-activity member-activity-custom"><i class="fas fa-triangle-exclamation" style="color:var(--danger)"></i><span>Presence unavailable</span></div>
            <div class="member-links">${renderLinks(member.links)}</div>
        </div>
    `;
    return card;
}

/* ── PROFILE CACHE POLLING (decorations/banners) ──
   Lanyard's presence socket never carries avatar_decoration_data or
   banner data — Discord only pushes a minimal user object over the
   presence gateway. So instead of waiting on a push that will never
   come, this tab re-fetches /api/profile-cache on an interval, which
   itself calls Discord live (bot-authenticated) on every request —
   see api/profile-cache.js. This is how a member's decoration change
   reaches the page without waiting for the old once-daily cron. */
const PROFILE_CACHE_POLL_MS = 30000;
let profilePollTimer = null;

async function pollProfileCache(validIds) {
    if (!validIds.length) return;
    try {
        const res = await fetch('/api/profile-cache');
        if (!res.ok) return;
        const json = await res.json();
        const incoming = json.profiles || {};

        // Only touch cards whose decoration/banner actually changed —
        // re-rendering everyone every 30s would restart entrance
        // animations and reset scroll-adjacent state for no reason.
        validIds.forEach(id => {
            const prev = profileCacheById.get(id) || null;
            const next = incoming[id] || null;
            const changed =
                (prev?.avatar_decoration_url || null) !== (next?.avatar_decoration_url || null) ||
                (prev?.banner_url || null) !== (next?.banner_url || null) ||
                (prev?.banner_color || null) !== (next?.banner_color || null);

            if (changed) {
                profileCacheById.set(id, next);
                updateSingleCard(id);
            }
        });
    } catch (err) {
        console.error('Profile cache poll failed:', err);
    }
}

function startProfileCachePolling(validIds) {
    clearInterval(profilePollTimer);
    if (!validIds.length) return;
    profilePollTimer = setInterval(() => pollProfileCache(validIds), PROFILE_CACHE_POLL_MS);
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

// Shared build-with-fallback logic used by both a full grid render
// and a single-card refresh, so the two paths can't drift apart.
function buildCardSafely(member, presence) {
    try {
        const isPlaceholder = !member.discord_id || /^0+$/.test(member.discord_id);
        const accentColor = sanitizeHex(member.customColor) || accentById.get(member.discord_id) || DEFAULT_ACCENT;
        return isPlaceholder
            ? buildUnreachableCard(member)
            : buildCard(member, presence, accentColor);
    } catch (err) {
        console.error('Failed to render member card:', member, err);
        const card = document.createElement('div');
        card.className = 'member-card is-offline';
        card.dataset.discordId = member.discord_id || '';
        card.dataset.name = ''; card.dataset.role = '';
        card.innerHTML = `<div class="member-body" style="padding:20px 18px 18px;">
            <div class="member-activity-custom"><i class="fas fa-triangle-exclamation" style="color:var(--danger)"></i><span>This member entry couldn't be rendered — check its fields in members.json.</span></div>
        </div>`;
        return card;
    }
}

// Refreshes one member's card in place after a live presence update,
// instead of rebuilding the whole grid — keeps every other card's
// entrance animation and the visitor's scroll position undisturbed.
// Falls back to a full renderGrid() if the card isn't found (e.g. the
// very first update arriving before the initial render finished).
function updateSingleCard(discordId) {
    const grid = document.getElementById('members-grid');
    const existing = grid?.querySelector(`.member-card[data-discord-id="${CSS.escape(discordId)}"]`);
    if (!grid || !existing) { renderGrid(); return; }

    const member = membersData.find(m => m.discord_id === discordId);
    if (!member) return;

    const presence = presenceById.get(discordId) || null;
    const newCard = buildCardSafely(member, presence);

    // Preserve visibility/search-match state and skip the entrance
    // animation on a live update — it already appeared once.
    newCard.style.display = existing.style.display;
    newCard.style.animation = 'none';
    newCard.style.opacity = '1';
    newCard.style.transform = 'none';

    existing.replaceWith(newCard);

    const total = membersData.length;
    const onlineCount = membersData.filter(m => {
        const p = presenceById.get(m.discord_id);
        return p && p.discord_status && p.discord_status !== 'offline';
    }).length;
    const countEl = document.getElementById('members-count');
    if (countEl) countEl.textContent = `${total} member${total === 1 ? '' : 's'} · ${onlineCount} online`;
}

function renderGrid() {
    const grid = document.getElementById('members-grid');
    if (!grid) return;

    const list = sortedMembers();
    grid.innerHTML = '';
    const fragment = document.createDocumentFragment();
    let visibleCount = 0;

    list.forEach(({ member, presence }) => {
        const card = buildCardSafely(member, presence);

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

    // Cached decoration/banner data (see api/profiles.js) is a
    // nice-to-have visual layer, fetched in parallel and applied
    // wherever available — its absence never blocks the rest of the
    // page from rendering.
    const profileCachePromise = fetch('/api/profile-cache')
        .then(res => res.ok ? res.json() : { profiles: {} })
        .then(json => {
            Object.entries(json.profiles || {}).forEach(([id, profile]) => profileCacheById.set(id, profile));
        })
        .catch(() => {});

    // Seed with a REST fetch first so avatars/colors are ready
    // immediately, then hand off to the socket for live updates.
    // Each member is wrapped so one bad entry/network hiccup
    // can't stop the rest of the team from loading.
    await Promise.all([
        profileCachePromise,
        ...validIds.map(async (id) => {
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
        }),
    ]);

    progressSet(90);
    renderGrid();
    setupControls();
    progressDone();

    if (validIds.length) connectLanyardSocket(validIds);
    else setLiveState('offline');

    startProfileCachePolling(validIds);
}

window.addEventListener('DOMContentLoaded', loadMembers);
window.addEventListener('beforeunload', () => {
    clearInterval(heartbeatTimer);
    clearTimeout(reconnectTimer);
    clearInterval(profilePollTimer);
    if (socket) socket.close();
});
