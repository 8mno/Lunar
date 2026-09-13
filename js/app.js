/* ═══════════════════════════════════
   MAIN PAGE — projects grid, radio, modal
   Shared chrome (canvas, cursor, nav, toast,
   progress bar) lives in app-shared.js.
═══════════════════════════════════ */

/* ═══════════════════════════════════
   RADIO
═══════════════════════════════════ */
const audio = document.getElementById('audio');
const radioPill = document.getElementById('radio-pill');
const radioToggle = document.getElementById('radio-toggle');
const radioIcon = document.getElementById('radio-icon');
let radioLoaded = false, autoMiniTimer;

function setRadioPlaying(p) { radioIcon.className = p ? 'fas fa-pause' : 'fas fa-play'; radioPill.classList.toggle('paused', !p); }
function scheduleMini() { clearTimeout(autoMiniTimer); autoMiniTimer = setTimeout(() => { if (!audio.paused) radioPill.classList.add('mini'); }, 4500); }

function startRadioOnce() {
    if (radioLoaded) return; radioLoaded = true;
    audio.src = RADIO_SRC; audio.volume = .38;
    audio.play().then(() => { setRadioPlaying(true); scheduleMini(); }).catch(() => { radioLoaded = false; });
    ['click', 'touchstart', 'keydown', 'scroll'].forEach(ev => document.removeEventListener(ev, startRadioOnce));
}
['click', 'touchstart', 'keydown', 'scroll'].forEach(ev => document.addEventListener(ev, startRadioOnce, { once: true, passive: true }));

radioToggle.addEventListener('click', e => {
    e.stopPropagation();
    if (radioPill.classList.contains('mini')) { radioPill.classList.remove('mini'); scheduleMini(); return; }
    if (!radioLoaded) { startRadioOnce(); return; }
    if (audio.paused) audio.play().then(() => { setRadioPlaying(true); scheduleMini(); }).catch(() => {});
    else { audio.pause(); setRadioPlaying(false); }
});
radioToggle.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); radioToggle.click(); } });

/* ═══════════════════════════════════
   LOGO EASTER EGG
═══════════════════════════════════ */
let logoClicks = 0;
document.getElementById('logo-click').addEventListener('click', () => {
    logoClicks++;
    if (logoClicks >= 5) { showToast('🌙 You found the easter egg!'); logoClicks = 0; }
});

/* ═══════════════════════════════════
   MODAL (with focus trap + return focus)
═══════════════════════════════════ */
const overlay = document.getElementById('modal-overlay');
const modalClose = document.getElementById('modal-close');
const fabSocial = document.getElementById('fab-social');
let lastFocusedEl = null;

function getFocusable(container) {
    return Array.from(container.querySelectorAll('a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])'));
}

function openModal() {
    lastFocusedEl = document.activeElement;
    overlay.classList.add('open');
    loadLinks();
    const focusable = getFocusable(document.getElementById('modal'));
    if (focusable.length) focusable[0].focus();
}
function closeModal() {
    overlay.classList.remove('open');
    if (lastFocusedEl) lastFocusedEl.focus();
}

fabSocial.addEventListener('click', e => { e.stopPropagation(); openModal(); });
overlay.addEventListener('click', closeModal);
document.getElementById('modal').addEventListener('click', e => e.stopPropagation());
modalClose.addEventListener('click', closeModal);
document.addEventListener('keydown', e => {
    if (!overlay.classList.contains('open')) return;
    if (e.key === 'Escape') { closeModal(); return; }
    if (e.key === 'Tab') {
        const focusable = getFocusable(document.getElementById('modal'));
        if (!focusable.length) return;
        const first = focusable[0], last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
});

let linksLoaded = false;
async function loadLinks() {
    if (linksLoaded) return;
    try {
        const res = await fetch('/links.json');
        const links = await res.json();
        document.getElementById('links-container').innerHTML = links.map(l => `
            <a href="${l.url}" target="_blank" rel="noopener" class="social-btn ${l.class || 's-generic'}">
                <i class="${l.icon || 'fas fa-external-link-alt'}"></i> ${l.title}
            </a>`).join('');
        linksLoaded = true;
    } catch {
        document.getElementById('links-container').innerHTML = `<p style="color:#f87171;font-size:.75rem;"><i class="fas fa-exclamation-circle"></i> Could not load links.</p>`;
    }
}

/* ═══════════════════════════════════
   BADGE HELPER
   Colors map to real project health:
   Active / Stable / Live   → green
   Unstable                 → orange
   Beta                     → yellow
   Dev / In Progress        → blue
   Inactive / Discontinued  → red
   Anything else            → neutral grey
═══════════════════════════════════ */
function badgeClass(status = '') {
    const s = status.toLowerCase();
    if (s.includes('not active') || s.includes('inactive') || s.includes('discontinued')) return 'badge-inactive';
    if (s.includes('unstable')) return 'badge-unstable';
    if (s.includes('active') || s.includes('stable') || s.includes('live')) return 'badge-active';
    if (s.includes('beta')) return 'badge-beta';
    if (s.includes('dev') || s.includes('progress')) return 'badge-dev';
    return 'badge-default';
}

/* ═══════════════════════════════════
   TYPE ACCENTS
   Bots keep the brand violet; tools get
   a cooler blue so the two kinds of
   project are distinguishable at a glance.
═══════════════════════════════════ */
const TYPE_ACCENT = {
    discord_bot: { accent: '#a78bfa', glow: 'rgba(124,77,221,.12)' },
    github_tool: { accent: '#60a5fa', glow: 'rgba(96,165,250,.16)' },
};

/* ═══════════════════════════════════
   ANIMATED COUNTER
═══════════════════════════════════ */
function animateCount(el, target, duration = 900) {
    if (REDUCE_MOTION) { el.textContent = target; return; }
    const start = performance.now();
    function step(now) {
        const p = Math.min((now - start) / duration, 1);
        el.textContent = Math.round(p * target);
        if (p < 1) requestAnimationFrame(step);
        else el.textContent = target;
    }
    requestAnimationFrame(step);
}

/* ═══════════════════════════════════
   PROJECTS
═══════════════════════════════════ */
let allProjects = [];
let currentFilter = 'all';
let searchQuery = '';
let likeCounts = {};

function slugify(name = '') {
    return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'project';
}

function getLikedSet() {
    try { return new Set(JSON.parse(localStorage.getItem('lunar_liked_projects') || '[]')); }
    catch { return new Set(); }
}
function saveLikedSet(set) {
    try { localStorage.setItem('lunar_liked_projects', JSON.stringify([...set])); } catch {}
}

async function fetchLikeCounts() {
    try {
        const res = await fetch('/api/likes');
        if (!res.ok) return {};
        const json = await res.json();
        return json.counts || {};
    } catch {
        return {};
    }
}

async function sendLike(id) {
    try {
        const res = await fetch('/api/likes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id }),
        });
        if (!res.ok) return null;
        const json = await res.json();
        return typeof json.count === 'number' ? json.count : null;
    } catch {
        return null;
    }
}

async function loadProjects() {
    progressSet(50);
    const grid = document.getElementById('grid');
    try {
        const [projectsRes, counts] = await Promise.all([
            fetch('/projects.json'),
            fetchLikeCounts(),
        ]);
        allProjects = await projectsRes.json();
        likeCounts = counts;
        progressSet(80);

        // Update stats
        const bots = allProjects.filter(p => p.type === 'discord_bot').length;
        const tools = allProjects.filter(p => p.type === 'github_tool').length;
        const active = allProjects.filter(p => badgeClass(p.status) === 'badge-active').length;
        setTimeout(() => {
            animateCount(document.getElementById('stat-projects'), allProjects.length);
            animateCount(document.getElementById('stat-bots'), bots);
            animateCount(document.getElementById('stat-tools'), tools);
        }, 300);

        const statusText = document.getElementById('hero-status-text');
        if (statusText) {
            statusText.textContent = allProjects.length
                ? `${active} of ${allProjects.length} systems active`
                : 'No systems online';
        }

        renderProjects();
        progressDone();
    } catch {
        grid.innerHTML = `<p style="color:#f87171;font-size:.82rem;text-align:center;grid-column:1/-1;padding:40px 0;"><i class="fas fa-triangle-exclamation"></i> Failed to load projects.</p>`;
        progressDone();
        const statusText = document.getElementById('hero-status-text');
        if (statusText) statusText.textContent = 'Systems unreachable';
    }
}

function renderProjects() {
    const grid = document.getElementById('grid');
    const noRes = document.getElementById('no-results');
    const filtered = allProjects.filter(p => {
        const matchType = currentFilter === 'all' || p.type === currentFilter;
        const matchSearch = !searchQuery ||
            p.name.toLowerCase().includes(searchQuery) ||
            (p.description || '').toLowerCase().includes(searchQuery);
        return matchType && matchSearch;
    });

    noRes.classList.toggle('show', filtered.length === 0);

    const fragment = document.createDocumentFragment();
    filtered.forEach((p, i) => {
        const tagsHTML = (p.features || []).map(f => `
            <div class="tag"><i class="${ICON_MAP[f.type] || 'fas fa-cubes'}"></i><span>${f.text}</span></div>`
        ).join('');

        const primaryLink = p.link || p.github_link || '#';
        let btnsHTML = '';
        if (p.type === 'discord_bot') {
            btnsHTML = `
                <a href="${p.link || '#'}" target="_blank" rel="noopener" class="btn btn-primary" data-stop>
                    <i class="fab fa-discord"></i> Invite Bot
                </a>
                <a href="${p.support_link || '#'}" target="_blank" rel="noopener" class="btn btn-ghost" data-stop>
                    <i class="fas fa-headset"></i> Support Server
                </a>`;
        } else if (p.type === 'github_tool') {
            btnsHTML = `
                <a href="${p.github_link || '#'}" target="_blank" rel="noopener" class="btn btn-dark" data-stop>
                    <i class="fab fa-github"></i> GitHub Repository
                </a>`;
        }
        btnsHTML += `<button class="btn btn-copy" data-copy="${primaryLink}" data-stop>
            <i class="fas fa-link"></i> Copy Link
        </button>`;

        const typeIcon = p.type === 'discord_bot' ? 'fab fa-discord' : 'fab fa-github';
        const projectId = p.id || slugify(p.name);
        const liked = getLikedSet().has(projectId);
        const count = likeCounts[projectId] || 0;

        const card = document.createElement('div');
        card.className = 'card';
        card.style.animationDelay = (i * 75) + 'ms';
        card.dataset.type = p.type || '';
        card.setAttribute('role', 'article');
        card.setAttribute('aria-label', p.name);
        const typeAccent = TYPE_ACCENT[p.type];
        if (typeAccent) {
            card.style.setProperty('--card-accent', typeAccent.accent);
            card.style.setProperty('--card-glow', typeAccent.glow);
        }
        card.innerHTML = `
            <div class="card-accent-bar"></div>
            <div class="card-body-wrap">
                <div class="card-top">
                    <div class="card-title-wrap">
                        <div class="card-icon"><i class="${typeIcon}"></i></div>
                        <h3 class="card-title">${p.name}</h3>
                    </div>
                    <span class="badge ${badgeClass(p.status)}">${p.status}</span>
                </div>
                <p class="card-desc">${p.description}</p>
                ${tagsHTML ? `<div class="card-divider"></div><div class="tags">${tagsHTML}</div>` : ''}
                <div class="card-footer-row">
                    <button class="expand-btn" aria-expanded="false" aria-controls="panel-${i}">
                        <span>Details &amp; Options</span>
                        <div class="chevron"><i class="fas fa-chevron-down" style="font-size:.62rem;"></i></div>
                    </button>
                    <button class="like-btn ${liked ? 'liked' : ''}" data-stop data-project-id="${projectId}" aria-pressed="${liked}" title="${liked ? 'You liked this' : 'Like this project'}">
                        <i class="${liked ? 'fas' : 'far'} fa-heart"></i>
                        <span class="like-count">${count}</span>
                    </button>
                </div>
                <div class="panel" id="panel-${i}" role="region">
                    <div class="panel-inner">
                        <div class="panel-body">
                            <p class="panel-text">${p.detailed_description || ''}</p>
                            <div class="btn-row">${btnsHTML}</div>
                        </div>
                    </div>
                </div>
            </div>`;

        card.addEventListener('click', () => {
            const isOpen = card.classList.toggle('open');
            card.querySelector('.expand-btn').setAttribute('aria-expanded', isOpen);
        });
        card.querySelectorAll('[data-stop]').forEach(el => el.addEventListener('click', e => e.stopPropagation()));
        card.querySelectorAll('[data-copy]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                navigator.clipboard.writeText(btn.dataset.copy).then(() => {
                    btn.classList.add('copied');
                    btn.innerHTML = '<i class="fas fa-check"></i> Copied!';
                    showToast('Link copied to clipboard');
                    setTimeout(() => {
                        btn.classList.remove('copied');
                        btn.innerHTML = '<i class="fas fa-link"></i> Copy Link';
                    }, 2000);
                });
            });
        });

        const likeBtn = card.querySelector('.like-btn');
        likeBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const likedSet = getLikedSet();
            if (likedSet.has(projectId) || likeBtn.classList.contains('pending')) return;

            likeBtn.classList.add('pending');
            const newCount = await sendLike(projectId);
            likeBtn.classList.remove('pending');

            if (newCount === null) { showToast("Couldn't save your like — try again"); return; }

            likedSet.add(projectId);
            saveLikedSet(likedSet);
            likeBtn.classList.add('liked');
            likeBtn.setAttribute('aria-pressed', 'true');
            likeBtn.title = 'You liked this';
            likeBtn.querySelector('i').className = 'fas fa-heart';
            likeBtn.querySelector('.like-count').textContent = newCount;
        });

        fragment.appendChild(card);
    });

    grid.innerHTML = '';
    grid.appendChild(fragment);
}

/* ── SEARCH (with clear button) ── */
const searchInput = document.getElementById('search-input');
const searchClear = document.getElementById('search-clear');
let searchTimer;
searchInput.addEventListener('input', () => {
    searchClear.classList.toggle('show', searchInput.value.length > 0);
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
        searchQuery = searchInput.value.trim().toLowerCase();
        renderProjects();
    }, 220);
});
if (searchClear) {
    searchClear.addEventListener('click', () => {
        searchInput.value = '';
        searchClear.classList.remove('show');
        searchQuery = '';
        renderProjects();
        searchInput.focus();
    });
}

/* ── FILTER TABS (with sliding indicator) ── */
const filterIndicator = document.getElementById('filter-indicator');
function positionFilterIndicator() {
    const activeTab = document.querySelector('.filter-tab.active');
    if (!activeTab || !filterIndicator) return;
    filterIndicator.style.width = activeTab.offsetWidth + 'px';
    filterIndicator.style.height = activeTab.offsetHeight + 'px';
    filterIndicator.style.transform = `translate(${activeTab.offsetLeft}px, ${activeTab.offsetTop}px)`;
}
document.querySelectorAll('.filter-tab').forEach(tab => {
    tab.addEventListener('click', () => {
        document.querySelectorAll('.filter-tab').forEach(t => { t.classList.remove('active'); t.setAttribute('aria-selected', 'false'); });
        tab.classList.add('active');
        tab.setAttribute('aria-selected', 'true');
        currentFilter = tab.dataset.filter;
        renderProjects();
        positionFilterIndicator();
    });
});
let filterResizeTimer;
window.addEventListener('resize', () => {
    clearTimeout(filterResizeTimer);
    filterResizeTimer = setTimeout(positionFilterIndicator, 120);
}, { passive: true });

window.addEventListener('DOMContentLoaded', () => {
    loadProjects();
    positionFilterIndicator();
});
