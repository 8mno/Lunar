/* ═══════════════════════════════════
   CONSTANTS
═══════════════════════════════════ */
const RADIO_SRC = "https://stream.zeno.fm/0r0xa792kwzuv";
const ICON_MAP  = { speed: "fas fa-bolt", shield: "fas fa-shield-halved", cog: "fas fa-gear", code: "fas fa-code", star: "fas fa-star", clock: "fas fa-clock", brain: "fas fa-brain", heart: "fas fa-heart", globe: "fas fa-earth-americas" };
const REDUCE_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ═══════════════════════════════════
   PROGRESS BAR
═══════════════════════════════════ */
const pbar = document.getElementById('progress-bar');
function progressSet(v) { pbar.style.width = v + '%'; }
function progressDone() { progressSet(100); setTimeout(() => pbar.classList.add('done'), 400); }
progressSet(20);

/* ═══════════════════════════════════
   CANVAS STAR FIELD
   Stars twinkle; nearby stars near the
   cursor link up into faint constellations.
═══════════════════════════════════ */
(function initCanvas() {
    const canvas = document.getElementById('bg-canvas');
    const ctx = canvas.getContext('2d');
    let W, H, stars = [], mouseX = -1, mouseY = -1;

    const NEBULA = ['rgba(61,31,122,.15)', 'rgba(107,53,212,.1)', 'rgba(196,188,220,.05)', 'rgba(41,16,90,.09)'];
    const LINK_RADIUS = 140;

    function resize() { W = canvas.width = window.innerWidth; H = canvas.height = window.innerHeight; buildStars(); }
    function buildStars() {
        const count = Math.min(180, Math.floor((W * H) / 6000));
        stars = Array.from({ length: count }, () => ({
            x: Math.random() * W, y: Math.random() * H,
            r: Math.random() * 1.4 + .2, a: Math.random(),
            speed: Math.random() * .004 + .001, phase: Math.random() * Math.PI * 2,
            silver: Math.random() > .65
        }));
    }

    document.addEventListener('mousemove', e => { mouseX = e.clientX; mouseY = e.clientY; }, { passive: true });
    document.addEventListener('mouseleave', () => { mouseX = -1; mouseY = -1; });

    function drawStatic() {
        // Reduced-motion fallback: one calm frame, no RAF loop.
        ctx.clearRect(0, 0, W, H);
        const blobs = [
            { x: W * .15, y: H * .12, r: W * .4, c: NEBULA[0] },
            { x: W * .82, y: H * .55, r: W * .33, c: NEBULA[1] },
            { x: W * .5, y: H * .88, r: W * .28, c: NEBULA[2] },
        ];
        blobs.forEach(b => {
            const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
            g.addColorStop(0, b.c); g.addColorStop(1, 'transparent');
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
        });
        stars.forEach(s => {
            ctx.globalAlpha = .55;
            ctx.fillStyle = s.silver ? 'rgba(196,188,220,1)' : '#fff';
            ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
        });
        ctx.globalAlpha = 1;
    }

    let t = 0;
    function draw() {
        ctx.clearRect(0, 0, W, H);

        // Nebula blobs — subtly shift toward mouse
        const mx = mouseX < 0 ? W * .5 : mouseX;
        const my = mouseY < 0 ? H * .4 : mouseY;
        const blobs = [
            { x: W * .15 + (mx - W * .5) * .03, y: H * .12 + (my - H * .5) * .03, r: W * .4, c: NEBULA[0] },
            { x: W * .82 + (mx - W * .5) * .02, y: H * .55 + (my - H * .5) * .02, r: W * .33, c: NEBULA[1] },
            { x: W * .5 + (mx - W * .5) * .01, y: H * .88, r: W * .28, c: NEBULA[2] },
            { x: W * .45, y: H * .35 + (my - H * .5) * .04, r: W * .2, c: NEBULA[3] },
        ];
        blobs.forEach(b => {
            const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
            g.addColorStop(0, b.c); g.addColorStop(1, 'transparent');
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
        });

        // Constellation links: connect stars that are both near each
        // other and near the cursor, fading with distance from it.
        if (mouseX >= 0) {
            const nearby = [];
            for (const s of stars) {
                const dx = s.x - mouseX, dy = s.y - mouseY;
                const d = Math.sqrt(dx * dx + dy * dy);
                if (d < LINK_RADIUS * 1.6) nearby.push(s);
                if (nearby.length > 40) break;
            }
            for (let i = 0; i < nearby.length; i++) {
                for (let j = i + 1; j < nearby.length; j++) {
                    const a = nearby[i], b = nearby[j];
                    const dx = a.x - b.x, dy = a.y - b.y;
                    const d = Math.sqrt(dx * dx + dy * dy);
                    if (d < LINK_RADIUS) {
                        const cdx = (a.x + b.x) / 2 - mouseX, cdy = (a.y + b.y) / 2 - mouseY;
                        const cd = Math.sqrt(cdx * cdx + cdy * cdy);
                        const proximity = Math.max(0, 1 - cd / (LINK_RADIUS * 1.6));
                        const fade = Math.max(0, 1 - d / LINK_RADIUS);
                        ctx.globalAlpha = proximity * fade * .35;
                        ctx.strokeStyle = 'rgba(167,139,250,1)';
                        ctx.lineWidth = 1;
                        ctx.beginPath();
                        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
                        ctx.stroke();
                    }
                }
            }
            ctx.globalAlpha = 1;
        }

        stars.forEach(s => {
            s.a = .3 + .7 * (.5 + .5 * Math.sin(t * s.speed * 60 + s.phase));
            ctx.globalAlpha = s.a;
            ctx.fillStyle = s.silver ? 'rgba(196,188,220,1)' : '#fff';
            ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
        });

        ctx.globalAlpha = 1;
        t += .016;
        requestAnimationFrame(draw);
    }

    window.addEventListener('resize', resize, { passive: true });
    resize();
    if (REDUCE_MOTION) drawStatic();
    else draw();
})();

/* ═══════════════════════════════════
   CURSOR
═══════════════════════════════════ */
if (window.matchMedia('(pointer:fine)').matches) {
    const dot = document.getElementById('cursor');
    const ring = document.getElementById('cursor-ring');
    document.addEventListener('mousemove', e => {
        dot.style.left = ring.style.left = e.clientX + 'px';
        dot.style.top = ring.style.top = e.clientY + 'px';
    }, { passive: true });
    document.addEventListener('mouseover', e => {
        const el = e.target.closest('a,button,[role="button"],.card,.filter-tab,.member-card,.member-link-btn');
        dot.classList.toggle('hover', !!el);
        ring.classList.toggle('hover', !!el);
    });
}

/* ═══════════════════════════════════
   STICKY NAV
═══════════════════════════════════ */
const nav = document.getElementById('nav');
window.addEventListener('scroll', () => {
    nav.classList.toggle('scrolled', window.scrollY > 40);
}, { passive: true });

/* ═══════════════════════════════════
   SCROLL TO TOP
═══════════════════════════════════ */
const scrollTopBtn = document.getElementById('scroll-top');
window.addEventListener('scroll', () => {
    scrollTopBtn.classList.toggle('show', window.scrollY > 300);
}, { passive: true });
scrollTopBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: REDUCE_MOTION ? 'auto' : 'smooth' }));

/* ═══════════════════════════════════
   TOAST
═══════════════════════════════════ */
let toastTimer;
function showToast(msg) {
    const toast = document.getElementById('toast');
    document.getElementById('toast-msg').textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2200);
}
