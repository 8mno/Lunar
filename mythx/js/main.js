/* ═══ HEADER SCROLL ═══ */
window.addEventListener('scroll', () => {
    document.getElementById('hdr').classList.toggle('scrolled', window.scrollY > 30);
}, { passive: true });

/* ═══ MOBILE MENU ═══ */
function toggleMenu() {
    const b = document.getElementById('burger');
    const m = document.getElementById('mobMenu');
    const open = b.classList.toggle('open');
    m.classList.toggle('open', open);
    b.setAttribute('aria-expanded', open);
}
function closeMenu() {
    document.getElementById('burger').classList.remove('open');
    document.getElementById('burger').setAttribute('aria-expanded', 'false');
    document.getElementById('mobMenu').classList.remove('open');
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
document.getElementById('burger').addEventListener('click', toggleMenu);

/* ═══ TOAST ═══ */
let toastTimer;
function showToast(msg) {
    const el = document.getElementById('toast');
    document.getElementById('toastMsg').textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 3000);
}

/* ═══ MOCK GIVEAWAY ═══ */
const MOCK_BASE_ENTRIES = 47;
const MOCK_ENTRIES_CAP  = 80;   /* bar reaches 100% around this many entries */
let mockJoined = false;

function mockRenderCount(count) {
    const fill = document.getElementById('mockFill');
    const num  = document.getElementById('mockEntries');
    if (num)  num.textContent = count;
    if (fill) fill.style.width = Math.min(100, (count / MOCK_ENTRIES_CAP) * 100) + '%';
}

function mockInitAvatars() {
    const wrap = document.getElementById('mockAvatars');
    if (!wrap) return;
    wrap.innerHTML = '';
    const sample = ['#7B5CF0', '#3D6FE8', '#4EAAFF', '#9D82F5'];
    sample.forEach((c, i) => {
        const b = document.createElement('div');
        b.className = 'gw-avatar-bubble';
        b.style.background = c;
        b.style.animationDelay = (i * 0.05) + 's';
        wrap.appendChild(b);
    });
    const more = document.createElement('div');
    more.className = 'gw-avatar-bubble more';
    more.id = 'mockMoreBubble';
    more.textContent = '+' + (MOCK_BASE_ENTRIES - sample.length);
    wrap.appendChild(more);
    mockRenderCount(MOCK_BASE_ENTRIES);
}

/* ═══ CONFETTI BURST (kinetics.colorion.co pattern) ═══ */
const CONFETTI_COLORS = ['#7B5CF0', '#4EAAFF', '#9D82F5', '#E8B94A'];
function confettiBurst(originEl) {
    const parent = originEl.closest('.gw-embed-inner') || originEl.parentElement;
    if (!parent) return;
    const r = originEl.getBoundingClientRect();
    const pr = parent.getBoundingClientRect();
    const cx = r.left - pr.left + r.width / 2;
    const cy = r.top - pr.top + r.height / 2;
    for (let i = 0; i < 14; i++) {
        const angle = (Math.PI * 2 * i) / 14 + Math.random() * 0.3;
        const dist = 40 + Math.random() * 40;
        const p = document.createElement('span');
        p.className = 'confetti-particle';
        p.style.left = cx + 'px';
        p.style.top = cy + 'px';
        p.style.background = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
        p.style.borderRadius = Math.random() > 0.5 ? '50%' : '2px';
        p.style.setProperty('--tx', (Math.cos(angle) * dist) + 'px');
        p.style.setProperty('--ty', (Math.sin(angle) * dist) + 'px');
        p.style.setProperty('--rot', (Math.random() * 360) + 'deg');
        parent.style.position = parent.style.position || 'relative';
        parent.appendChild(p);
        setTimeout(() => p.remove(), 950);
    }
}

function mockJoin() {
    const btn  = document.getElementById('gwMockBtn');
    const wrap = document.getElementById('mockAvatars');
    mockJoined = !mockJoined;

    if (mockJoined) {
        const you = document.createElement('div');
        you.className = 'gw-avatar-bubble';
        you.id = 'mockYouBubble';
        you.style.background = 'var(--grad-gold)';
        you.textContent = 'Y';
        wrap.insertBefore(you, wrap.firstChild);
        mockRenderCount(MOCK_BASE_ENTRIES + 1);
        btn.innerHTML = '<i class="fa-solid fa-xmark"></i> Leave Giveaway';
        confettiBurst(btn);
    } else {
        const you = document.getElementById('mockYouBubble');
        if (you) you.remove();
        mockRenderCount(MOCK_BASE_ENTRIES);
        btn.innerHTML = '<i class="fa-solid fa-ticket"></i> Enter Giveaway';
    }
    showToast(mockJoined ? '🎉 Entered giveaway!' : 'Left giveaway.');
}

/* ═══ MOCK GIVEAWAY COUNTDOWN ═══ */
function mockInitTimer() {
    const el = document.getElementById('mockTimer');
    if (!el) return;
    const DURATION = 2 * 24 * 60 * 60 * 1000; /* 2 days, loops for the demo */
    const start = Date.now();
    function tick() {
        const remaining = DURATION - ((Date.now() - start) % DURATION);
        const d = Math.floor(remaining / 86400000);
        const h = Math.floor((remaining % 86400000) / 3600000);
        const m = Math.floor((remaining % 3600000) / 60000);
        el.textContent = d > 0 ? `${d}d ${h}h` : (h > 0 ? `${h}h ${m}m` : `${m}m`);
    }
    tick();
    setInterval(tick, 30000);
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { mockInitAvatars(); mockInitTimer(); });
} else {
    mockInitAvatars();
    mockInitTimer();
}

/* ═══ FAQ ACCORDION ═══ */
document.querySelectorAll('.faq-q').forEach(btn => {
    btn.addEventListener('click', () => {
        const item = btn.closest('.faq-item');
        const isOpen = item.classList.toggle('open');
        btn.setAttribute('aria-expanded', isOpen);
        const ans = item.querySelector('.faq-a');
        ans.style.maxHeight = isOpen ? ans.scrollHeight + 'px' : '0';
    });
});

/* ═══ ANIMATE VALUE ═══ */
const numFmt = new Intl.NumberFormat();
function animateValue(id, end) {
    const el = document.getElementById(id);
    if (!el) return;
    if (end === 0) { el.textContent = '0+'; return; }
    const DURATION = 1400;
    const t0 = performance.now();
    function step(t) {
        const p = Math.min((t - t0) / DURATION, 1);
        const eased = 1 - Math.pow(1 - p, 3); /* ease-out cubic */
        const cur = Math.floor(end * eased);
        el.textContent = numFmt.format(cur) + (p >= 1 ? '+' : '');
        if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
}

/* ═══ ESC HTML ═══ */
const _esc = document.createElement('div');
function escHtml(s) { _esc.textContent = s; return _esc.innerHTML; }

/* ═══ SERVERS MARQUEE ═══ */
function buildIconUrl(id, icon) {
    return icon ? `https://cdn.discordapp.com/icons/${id}/${icon}.webp?size=128` : null;
}
function buildMarqueeCard(srv) {
    const card = document.createElement('div');
    card.className = 'msrv-card';
    const iconUrl = buildIconUrl(srv.id, srv.icon);
    const letter = (srv.name || '?').trim()[0].toUpperCase();
    const iconHtml = iconUrl
        ? `<div class="msrv-icon-wrap"><img class="msrv-icon" src="${iconUrl}" alt="${escHtml(srv.name)}" loading="lazy" width="44" height="44" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'"><div class="msrv-icon-fallback" style="display:none">${escHtml(letter)}</div><div class="msrv-dot"></div></div>`
        : `<div class="msrv-icon-wrap"><div class="msrv-icon-fallback">${escHtml(letter)}</div><div class="msrv-dot"></div></div>`;
    card.innerHTML = `${iconHtml}<div class="msrv-info"><span class="msrv-name" title="${escHtml(srv.name)}">${escHtml(srv.name)}</span><div class="msrv-members"><i class="fa-solid fa-users"></i>${numFmt.format(srv.members || 0)}</div></div>`;
    return card;
}
function buildSkelCard() {
    const c = document.createElement('div');
    c.className = 'msrv-skel';
    c.innerHTML = '<div class="msrv-skel-icon"></div><div class="msrv-skel-text"><div class="msrv-skel-name"></div><div class="msrv-skel-mem"></div></div>';
    return c;
}
function showServerSkeletons() {
    const wrap = document.getElementById('serversMarquee');
    if (!wrap) return;
    wrap.innerHTML = '';
    const track = document.createElement('div');
    track.className = 'marquee-track';
    for (let i = 0; i < 10; i++) track.appendChild(buildSkelCard());
    wrap.appendChild(track);
}
function renderServers(list) {
    const wrap = document.getElementById('serversMarquee');
    if (!wrap || !list?.length) { document.getElementById('servers').style.display = 'none'; return; }
    wrap.innerHTML = '';
    const track = document.createElement('div');
    track.className = 'marquee-track';
    const copies = Math.max(2, Math.ceil(20 / list.length) * 2);
    for (let i = 0; i < copies; i++) list.forEach(srv => track.appendChild(buildMarqueeCard(srv)));
    const speed = Math.max(20, (list.length / 10) * 40);
    track.style.animationDuration = `${speed}s`;
    wrap.appendChild(track);
}

/* ═══ LOAD STATS ═══ */
const STAT_IDS = ['serverCount','userCount','emojiCount','stickerCount','giveawayCount'];
function showStatError() {
    STAT_IDS.forEach(id => { const el = document.getElementById(id); if (el) el.textContent = '—'; });
}
async function loadStats() {
    STAT_IDS.forEach(id => { const el = document.getElementById(id); if (el) el.innerHTML = '<span class="skel"></span>'; });
    showServerSkeletons();
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    try {
        const res = await fetch('https://api.github.com/gists/e6917f7afa6620d00fa7800b10439e29', { signal: ctrl.signal });
        clearTimeout(t);
        if (!res.ok) throw new Error();
        const data = await res.json();
        const file = Object.keys(data.files)[0];
        const s = JSON.parse(data.files[file].content);
        animateValue('serverCount', s.servers ?? 0);
        animateValue('userCount', s.users ?? 0);
        animateValue('emojiCount', s.emojis ?? 0);
        animateValue('stickerCount', s.stickers ?? 0);
        animateValue('giveawayCount', s.giveaways ?? 0);
        renderServers(s.serverList ?? null);
    } catch { clearTimeout(t); showStatError(); document.getElementById('servers').style.display = 'none'; }
}
loadStats();

/* ═══ COMMANDS ═══ */
let commandsData = null, activeCategory = 0;
function badge(cmd) {
    if (cmd.adminOnly)   return '<span class="cmd-badge badge-admin"><i class="fa-solid fa-lock"></i> Admin Only</span>';
    if (cmd.manageGuild) return '<span class="cmd-badge badge-manage"><i class="fa-solid fa-gear"></i> Manage Server</span>';
    if (cmd.premium)     return '<span class="cmd-badge badge-premium"><i class="fa-solid fa-crown"></i> Premium</span>';
    return '';
}
function subcommandPills(cmd) {
    if (!cmd.subcommands?.length) return '';
    return `<div class="cmd-subs">${cmd.subcommands.map(s => `<span class="cmd-sub">${escHtml(s)}</span>`).join('')}</div>`;
}
function renderTabs(cats) {
    const el = document.getElementById('cmdTabs');
    const frag = document.createDocumentFragment();
    const all = document.createElement('button');
    all.className = 'cmd-tab' + (activeCategory === -1 ? ' active' : '');
    all.setAttribute('role', 'tab');
    all.setAttribute('aria-selected', activeCategory === -1);
    all.innerHTML = '<i class="fa-solid fa-border-all"></i> All';
    all.onclick = () => { document.getElementById('cmdSearch').value = ''; selectCat(-1); };
    frag.appendChild(all);
    cats.forEach((cat, i) => {
        const b = document.createElement('button');
        b.className = 'cmd-tab' + (activeCategory === i ? ' active' : '');
        b.setAttribute('role', 'tab');
        b.setAttribute('aria-selected', activeCategory === i);
        b.innerHTML = `<i class="${escHtml(cat.icon)}"></i> ${escHtml(cat.category)}`;
        b.onclick = () => { document.getElementById('cmdSearch').value = ''; selectCat(i); };
        frag.appendChild(b);
    });
    el.innerHTML = ''; el.appendChild(frag);
}
function renderCommands(cmds) {
    const el = document.getElementById('cmdContent');
    if (!cmds.length) { el.innerHTML = '<div class="cmd-state"><i class="fa-solid fa-inbox"></i><span>No commands found.</span></div>'; return; }
    const grid = document.createElement('div');
    grid.className = 'cmd-grid';
    cmds.forEach((cmd, i) => {
        const c = document.createElement('article');
        c.className = 'cmd-card';
        c.style.animationDelay = `${i * 38}ms`;
        c.setAttribute('aria-label', `/${cmd.name} command`);
        c.innerHTML = `<div class="cmd-ico"><i class="${escHtml(cmd.icon)}"></i></div><div class="cmd-body">${badge(cmd)}<div class="cmd-name">/${escHtml(cmd.name)}</div><div class="cmd-desc">${escHtml(cmd.description)}</div>${subcommandPills(cmd)}</div>`;
        grid.appendChild(c);
    });
    el.innerHTML = ''; el.appendChild(grid);
}
function selectCat(idx) {
    activeCategory = idx;
    renderTabs(commandsData.categories);
    const pool = idx === -1 ? commandsData.categories.flatMap(c => c.commands) : commandsData.categories[idx].commands;
    renderCommands(pool);
}
function onSearch(val) {
    if (!commandsData) return;
    const q = val.trim().toLowerCase();
    if (!q) { selectCat(activeCategory === -1 ? 0 : activeCategory); return; }
    activeCategory = -1;
    renderTabs(commandsData.categories);
    renderCommands(commandsData.categories.flatMap(c => c.commands).filter(cmd =>
        cmd.name.toLowerCase().includes(q) || cmd.description.toLowerCase().includes(q)
    ));
}
async function loadCommands() {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    try {
        const res = await fetch('./commands.json', { signal: ctrl.signal });
        clearTimeout(t);
        if (!res.ok) throw new Error();
        const parsed = await res.json();
        commandsData = parsed.categories ? parsed : { categories: parsed };
        if (!commandsData.categories?.length) throw new Error();
        activeCategory = 0;
        const total = commandsData.categories.reduce((n, c) => n + c.commands.length, 0);
        document.getElementById('totalCmdCount').textContent = total;
        document.getElementById('totalCmdBadge').style.display = 'inline-flex';
        document.getElementById('cmdFloatCount').textContent = total + '+';
        renderTabs(commandsData.categories);
        renderCommands(commandsData.categories[0].commands);
    } catch {
        clearTimeout(t);
        document.getElementById('cmdTabs').innerHTML = '';
        document.getElementById('cmdContent').innerHTML = `<div class="cmd-state error"><i class="fa-solid fa-triangle-exclamation"></i><span>Could not load <code>commands.json</code>.</span><button class="cmd-retry" onclick="loadCommands()"><i class="fa-solid fa-rotate-right"></i> Retry</button></div>`;
    }
}

/* ═══ TEAM / DEVELOPERS ═══ */

/* Convert #RRGGBB or #RGB → "r, g, b" for CSS rgba() */
function hexToRgb(hex) {
    if (!hex) return null;
    hex = hex.trim().replace(/^#/, '');
    if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
    if (hex.length !== 6) return null;
    const n = parseInt(hex, 16);
    if (isNaN(n)) return null;
    return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
}

async function loadTeam() {
    try {
        const res = await fetch('./developers.json');
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const devs = await res.json();
        if (!Array.isArray(devs)) throw new Error('Not an array');

        const validDevs = devs.filter(dev => dev.name && dev.name.trim() !== '');
        if (!validDevs.length) throw new Error('No valid devs');

        const grid = document.getElementById('teamGrid');
        grid.innerHTML = '';
        grid.className = 'team-grid count-' + Math.min(validDevs.length, 3);

        const defColors = [
            { primary: '#7B5CF0', accent: '#4EAAFF' },
            { primary: '#3D6FE8', accent: '#9D82F5' },
            { primary: '#9D82F5', accent: '#3D6FE8' },
            { primary: '#4EAAFF', accent: '#7B5CF0' },
        ];

        validDevs.forEach((dev, devIdx) => {
            const card = document.createElement('div');
            card.className = 'team-card';
            card.setAttribute('aria-label', dev.name + (dev.role ? ', ' + dev.role : ''));

            /* ── Colors ── */
            const def = defColors[devIdx % defColors.length];
            const primary    = (dev.colors?.primary || '').trim() || def.primary;
            const accent     = (dev.colors?.accent  || '').trim() || def.accent;
            const primaryRgb = hexToRgb(primary) || '123, 92, 240';
            const accentRgb  = hexToRgb(accent)  || '78, 170, 255';

            card.style.setProperty('--card-primary',     primary);
            card.style.setProperty('--card-accent',      accent);
            card.style.setProperty('--card-primary-rgb', primaryRgb);
            card.style.setProperty('--card-accent-rgb',  accentRgb);

            /* ── Banner ── */
            const bannerDiv  = document.createElement('div');
            bannerDiv.className = 'dev-banner';

            const gradDiv = document.createElement('div');
            gradDiv.className = 'dev-banner-gradient';
            gradDiv.style.background = `linear-gradient(180deg, ${primary} 0%, ${accent} 100%)`;

            if (dev.banner && dev.banner.trim()) {
                const bannerImg = document.createElement('img');
                bannerImg.className  = 'dev-banner-bg';
                bannerImg.src        = dev.banner.trim();
                bannerImg.alt        = '';
                bannerImg.loading    = 'lazy';
                bannerImg.onerror    = function () {
                    /* swap broken image for the gradient fallback */
                    if (bannerDiv.contains(bannerImg)) {
                        bannerDiv.replaceChild(gradDiv, bannerImg);
                    }
                };
                bannerDiv.appendChild(bannerImg);
            } else {
                bannerDiv.appendChild(gradDiv);
            }
            card.appendChild(bannerDiv);

            /* ── Card body ── */
            const body = document.createElement('div');
            body.className = 'team-card-body';

            /* Avatar */
            const avatarDiv = document.createElement('div');
            avatarDiv.className = 'team-avatar';
            avatarDiv.setAttribute('aria-hidden', 'true');

            if (dev.avatar && dev.avatar.trim()) {
                const avImg  = document.createElement('img');
                avImg.src    = dev.avatar.trim();
                avImg.alt    = dev.name;
                avImg.onerror = function () {
                    /* show initials on broken avatar */
                    avatarDiv.removeChild(avImg);
                    avatarDiv.textContent = (dev.name || '?')[0].toUpperCase();
                };
                avatarDiv.appendChild(avImg);
            } else {
                avatarDiv.textContent = (dev.name || '?')[0].toUpperCase();
            }
            body.appendChild(avatarDiv);

            /* Name */
            const nameEl = document.createElement('div');
            nameEl.className   = 'team-name';
            nameEl.textContent = dev.name;
            body.appendChild(nameEl);

            /* Role */
            if (dev.role && dev.role.trim()) {
                const roleEl = document.createElement('div');
                roleEl.className   = 'team-role';
                roleEl.textContent = dev.role;
                body.appendChild(roleEl);
            }

            /* Bio */
            if (dev.bio && dev.bio.trim() && dev.bio.trim() !== '.') {
                const bioEl = document.createElement('div');
                bioEl.className   = 'team-bio';
                bioEl.textContent = dev.bio;
                body.appendChild(bioEl);
            }

            /* Links */
            const linkDefs = [
                { key: 'discord', icon: 'fa-brands fa-discord',   label: 'Discord' },
                { key: 'github',  icon: 'fa-brands fa-github',    label: 'GitHub'  },
                { key: 'twitter', icon: 'fa-brands fa-x-twitter', label: 'Twitter' },
                { key: 'website', icon: 'fa-solid fa-globe',      label: 'Website' },
            ];
            const activeLinks = linkDefs.filter(l => dev.links?.[l.key]?.trim());
            if (activeLinks.length) {
                const linksDiv = document.createElement('div');
                linksDiv.className = 'team-links';
                activeLinks.forEach(l => {
                    const a = document.createElement('a');
                    a.href      = dev.links[l.key];
                    a.target    = '_blank';
                    a.rel       = 'noopener';
                    a.className = 'team-link';
                    a.setAttribute('aria-label', l.label);
                    a.innerHTML = `<i class="${l.icon}" aria-hidden="true"></i>`;
                    linksDiv.appendChild(a);
                });
                body.appendChild(linksDiv);
            }

            card.appendChild(body);
            grid.appendChild(card);
        });

    } catch (err) {
        console.warn('[Mythx] loadTeam failed:', err);
        const section = document.getElementById('about');
        if (section) section.style.display = 'none';
    }
}
loadTeam();

if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', loadCommands); }
else { loadCommands(); }

/* ═══ SCROLL REVEAL ═══ */
(function initReveal() {
    const targets = document.querySelectorAll('[data-reveal]');
    if (!targets.length) return;
    if (!('IntersectionObserver' in window)) {
        targets.forEach(t => t.classList.add('in-view'));
        return;
    }
    const io = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('in-view');
                io.unobserve(entry.target);
            }
        });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    targets.forEach(t => io.observe(t));
})();

/* ═══ SPOTLIGHT CARD GLOW (cursor-tracked) ═══ */
(function initSpotlight() {
    if (window.matchMedia('(hover: none)').matches) return; /* skip on touch */
    const selector = '.feat-card, .hiw-card, .cmd-card, .price-card, .msrv-card, .preview-card';
    document.addEventListener('mousemove', (e) => {
        const el = e.target.closest(selector);
        if (!el) return;
        const r = el.getBoundingClientRect();
        el.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100) + '%');
        el.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100) + '%');
    }, { passive: true });
})();

/* ═══ HERO PREVIEW CARD TILT ═══ */
(function initTilt() {
    const wrap = document.querySelector('.hero-preview');
    const card = document.querySelector('.preview-card');
    if (!wrap || !card || window.matchMedia('(hover: none)').matches) return;
    wrap.addEventListener('mousemove', (e) => {
        const r = wrap.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        card.style.setProperty('--ry', (px * 10) + 'deg');
        card.style.setProperty('--rx', (py * -10) + 'deg');
    }, { passive: true });
    wrap.addEventListener('mouseleave', () => {
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
    });
})();

/* ═══ MAGNETIC BUTTONS (kinetics.colorion.co pattern) ═══ */
(function initMagnetic() {
    if (window.matchMedia('(hover: none)').matches) return; /* skip on touch */
    const PULL = 0.28;
    const targets = document.querySelectorAll('.btn-primary, .price-cta');
    targets.forEach(btn => {
        btn.style.transition = 'transform .15s ease-out, opacity .2s, box-shadow .2s';
        btn.addEventListener('mousemove', (e) => {
            const r = btn.getBoundingClientRect();
            const x = e.clientX - r.left - r.width / 2;
            const y = e.clientY - r.top - r.height / 2;
            btn.style.transform = `translate(${x * PULL}px, ${y * PULL}px)`;
        });
        btn.addEventListener('mouseleave', () => {
            btn.style.transform = 'translate(0,0)';
        });
    });
})();
