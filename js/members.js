/* ═══════════════════════════════════════════════════════════
   MEMBERS PAGE
   Reads members.json (discord_id, role, customColor, links),
   fetches live presence + avatar from Lanyard for each member,
   and renders a card per member. Card accent color is either
   the member's customColor override or an auto-extracted
   average color pulled from their Discord avatar via canvas.
   ═══════════════════════════════════════════════════════════ */

const LANYARD_API = 'https://api.lanyard.rest/v1/users/';
const DEFAULT_ACCENT = '#a78bfa';

const STATUS_LABEL = {
    online: 'Online',
    idle: 'Idle',
    dnd: 'Do Not Disturb',
    offline: 'Offline'
};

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
                const size = 32; // small sample is enough and fast
                const canvas = document.createElement('canvas');
                canvas.width = size; canvas.height = size;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, size, size);
                const { data } = ctx.getImageData(0, 0, size, size);

                let r = 0, g = 0, b = 0, count = 0;
                for (let i = 0; i < data.length; i += 4) {
                    const alpha = data[i + 3];
                    if (alpha < 20) continue; // skip transparent pixels
                    r += data[i]; g += data[i + 1]; b += data[i + 2];
                    count++;
                }
                if (!count) return resolve(DEFAULT_ACCENT);

                r = Math.round(r / count); g = Math.round(g / count); b = Math.round(b / count);

                // Boost saturation/lightness a touch so muted avatars
                // still read as a clear accent against the dark theme.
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

/* ── LANYARD FETCH ── */
async function fetchLanyard(discordId) {
    try {
        const res = await fetch(LANYARD_API + discordId);
        if (!res.ok) return null;
        const json = await res.json();
        if (!json.success) return null;
        return json.data;
    } catch {
        return null;
    }
}

function avatarUrl(discordUser) {
    if (!discordUser) return null;
    const { id, avatar, discriminator } = discordUser;
    if (avatar) {
        const ext = avatar.startsWith('a_') ? 'gif' : 'png';
        return `https://cdn.discordapp.com/avatars/${id}/${avatar}.${ext}?size=128`;
    }
    // default discord avatar fallback
    const idx = discriminator && discriminator !== '0'
        ? Number(discriminator) % 5
        : Number(BigInt(id) >> 22n) % 6;
    return `https://cdn.discordapp.com/embed/avatars/${idx}.png`;
}

/* ── CARD RENDERING ── */
function renderLinks(links = []) {
    return links.map(l => `
        <a href="${l.url}" target="_blank" rel="noopener" class="member-link-btn ${l.class || ''}" title="${l.title}">
            <i class="${l.icon || 'fas fa-link'}"></i>
        </a>`).join('');
}

function buildCard(member, lanyardData, accentColor) {
    const discordUser = lanyardData?.discord_user;
    const displayName = discordUser?.global_name || discordUser?.username || 'Unknown Member';
    const avatar = avatarUrl(discordUser) || 'lunar.png';
    const status = lanyardData?.discord_status || 'offline';
    const statusLabel = STATUS_LABEL[status] || 'Offline';

    const activity = lanyardData?.activities?.find(a => a.type === 0 && a.name !== 'Custom Status');
    const customStatus = lanyardData?.activities?.find(a => a.type === 4);
    let presenceText = statusLabel;
    if (customStatus?.state) presenceText = customStatus.state;
    else if (activity?.name) presenceText = `Playing ${activity.name}`;

    const card = document.createElement('div');
    card.className = 'member-card';
    card.style.setProperty('--member-accent', accentColor);

    card.innerHTML = `
        <div class="member-top">
            <div class="member-avatar-wrap">
                <img class="member-avatar" src="${avatar}" alt="${displayName}" loading="lazy">
                <span class="member-status-dot status-${status}" title="${statusLabel}"></span>
            </div>
            <div class="member-id">
                <div class="member-name">${displayName}</div>
                ${member.role ? `<div class="member-role">${member.role}</div>` : ''}
                <div class="member-presence">${presenceText}</div>
            </div>
        </div>
        <div class="member-links">${renderLinks(member.links)}</div>
    `;
    return card;
}

function buildUnreachableCard(member) {
    const card = document.createElement('div');
    card.className = 'member-card';
    card.style.setProperty('--member-accent', member.customColor || DEFAULT_ACCENT);
    card.innerHTML = `
        <div class="member-top">
            <div class="member-avatar-wrap">
                <img class="member-avatar" src="lunar.png" alt="Member avatar unavailable">
                <span class="member-status-dot status-offline"></span>
            </div>
            <div class="member-id">
                <div class="member-name">${member.role || 'Team Member'}</div>
                <div class="member-unreachable"><i class="fas fa-triangle-exclamation"></i> Not on Lanyard</div>
            </div>
        </div>
        <div class="member-links">${renderLinks(member.links)}</div>
    `;
    return card;
}

/* ── LOAD + RENDER ── */
async function loadMembers() {
    progressSet(50);
    const grid = document.getElementById('members-grid');

    let members = [];
    try {
        const res = await fetch('./members.json');
        members = await res.json();
    } catch {
        grid.innerHTML = `<div class="members-empty"><i class="fas fa-meteor"></i><span>Could not load the members list.</span></div>`;
        progressDone();
        return;
    }
    progressSet(70);

    if (!members.length) {
        grid.innerHTML = `<div class="members-empty">
            <i class="fas fa-user-astronaut"></i>
            <span>No team members added yet.</span>
            <span>Add entries to <code>members.json</code> to populate this page.</span>
        </div>`;
        progressDone();
        return;
    }

    const results = await Promise.all(members.map(async (member) => {
        if (!member.discord_id || /^0+$/.test(member.discord_id)) {
            return { member, lanyardData: null, unreachable: true };
        }
        const lanyardData = await fetchLanyard(member.discord_id);
        if (!lanyardData) return { member, lanyardData: null, unreachable: true };

        let accentColor = member.customColor;
        if (!accentColor) {
            const url = avatarUrl(lanyardData.discord_user);
            accentColor = url ? await extractAvatarColor(url) : DEFAULT_ACCENT;
        }
        return { member, lanyardData, accentColor, unreachable: false };
    }));

    progressSet(90);
    grid.innerHTML = '';
    const fragment = document.createDocumentFragment();
    results.forEach(({ member, lanyardData, accentColor, unreachable }, i) => {
        const card = unreachable
            ? buildUnreachableCard(member)
            : buildCard(member, lanyardData, accentColor);
        card.style.animationDelay = (i * 75) + 'ms';
        fragment.appendChild(card);
    });
    grid.appendChild(fragment);
    progressDone();
}

window.addEventListener('DOMContentLoaded', loadMembers);
