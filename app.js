import * as D from './data.js';
import OUTLINE from './outlines.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const cfg = D.decode(location.hash);
const want3d = new URLSearchParams(location.search).get('3d') === '1'; // 3D выключено; возвращается флагом ?3d=1
const N = D.FABRICS.length;
const VIEWS = [
  // dim: линии по осям кресла (w — ширина вдоль переднего края, d — глубина вдоль бокового, h — высота вертикально), точки a→b в долях кадра
  { id: 'q', name: '3/4 front', suf: '', dim: [{ k: 'w', a: [.456, .953], b: [.789, .872] }, { k: 'd', a: [.411, .944], b: [.214, .836] }, { k: 'h', a: [.935, .083], b: [.935, .833] }] },
  { id: 'front', name: 'Front', suf: '-front', dim: [{ k: 'w', a: [.133, .944], b: [.894, .944] }, { k: 'h', a: [.935, .056], b: [.935, .894] }] },
  { id: 'side', name: 'Side', suf: '-side', dim: [{ k: 'd', a: [.083, .944], b: [.906, .944] }, { k: 'h', a: [.925, .025], b: [.925, .887] }] },
  { id: 'back', name: 'Back', suf: '-back', dim: [{ k: 'w', a: [.12, .93], b: [.898, .93] }, { k: 'h', a: [.935, .056], b: [.935, .872] }] },
  { id: 'back34', name: '3/4 back', suf: '-back34', dim: [{ k: 'w', a: [.311, .933], b: [.806, .889] }, { k: 'd', a: [.278, .917], b: [.167, .817] }, { k: 'h', a: [.935, .033], b: [.935, .839] }] },
];
let vw = VIEWS[0]; // текущий ракурс
const img = (f, s = '', v = vw) => `assets/chairs/${f.id}${v.suf}${s}.jpg`;
// ножки: слой с прозрачностью поверх фото (перекрашенные пиксели дуба того же кадра); oak — родные пиксели, слоя нет
const legsOn = () => cfg.legs !== 'oak';
const legsAlt = () => D.getLegs(cfg.legs).name.toLowerCase() + ' legs';
const lgSrc = (f, v, s = '') => `assets/legs/${f.id}${v.suf}-${cfg.legs}${s}.webp`;
const lgThumb = (f, v) => legsOn() ? `assets/legs/${f.id}${v.suf}-${cfg.legs}-s.jpg` : img(f, '-s', v);
const KSCALE = { compact: [.92, .97], standard: [1, 1], wide: [1.1, 1.03] }; // масштаб кресла в кадре: по ширине сильнее, чем по высоте (высоты у размеров почти равны) // масштаб кресла в кадре по ширине
let detReady = false, shown = 0, view = 'photo', viewer = null, viewerP = null;

/* ---------- разметка ---------- */
$('#car-track').innerHTML = D.FABRICS.map((f, i) => `<div class="slide" data-i="${i}" aria-roledescription="slide" aria-label="${i + 1} of ${N}: ${f.name}">
  <img class="base" src="${img(f)}" srcset="${img(f, '-m')} 640w, ${img(f)} 1200w" sizes="(max-width:900px) 88vw, 45vw" alt="Cove in ${f.name} with ${legsAlt()}" width="1200" height="1200" ${D.FABRICS[i].id !== cfg.fabric ? 'loading="lazy"' : 'fetchpriority="high"'} draggable="false"><i class="floor" aria-hidden="true"></i></div>`).join('');
$('#prog').innerHTML = D.FABRICS.map((f, i) => `<button type="button" role="radio" aria-checked="false" data-fabric="${f.id}" aria-label="${f.name}" tabindex="-1"><i></i><span>${f.name}</span></button>`).join('');
$('#dots-fabric').innerHTML = D.FABRICS.map(f => `<button type="button" role="radio" aria-checked="false" class="dot" data-fabric="${f.id}" style="--c:${f.tone}" tabindex="-1"><span class="sr">${f.name}</span></button>`).join('');
$('#opts-legs').innerHTML = D.LEGS.map(l => `<button type="button" role="radio" aria-checked="false" class="dot" data-legs="${l.id}" style="--c:${l.chip}" tabindex="-1" title="${l.name}"><span class="sr">${l.name}</span></button>`).join('');
$('#angles').innerHTML = VIEWS.map(v => `<button type="button" role="radio" aria-checked="false" data-angle="${v.id}" tabindex="-1" title="${v.name}"><img alt="" width="160" height="160" decoding="async"><span class="sr">${v.name} view</span></button>`).join('');
$('#seg-size').innerHTML = D.SIZES.map(s => `<button type="button" role="radio" aria-checked="false" data-size="${s.id}" tabindex="-1"><b>${s.name}</b> ${s.w} cm<small>${s.base > D.SIZES[0].base ? '+' + D.money(s.base - D.SIZES[0].base) : 'Included'}</small></button>`).join('');

/* ---------- карусель ---------- */
const slides = $$('.slide'), car = $('#car'), v3d = $('#v3d'), hint = $('#v3d-hint');
let pos = D.FABRICS.findIndex(f => f.id === cfg.fabric), anim = 0;
const wrap = d => { d = ((d % N) + N) % N; return d > N / 2 ? d - N : d; };
const lerp = (pts, a) => { a = Math.min(a, pts.length - 1); const i = Math.floor(a), k = a - i; return i >= pts.length - 1 ? pts[pts.length - 1] : pts[i] + (pts[i + 1] - pts[i]) * k; };
function layout() {
  const w = car.clientWidth, mob = w < 640;
  const size = Math.min(car.clientHeight, mob ? w * .88 : w * .5);
  const X = mob ? [0, .66, 1.05, 1.4] : [0, .64, 1.02, 1.32], S = [1, .6, .44, .36], B = [0, 4, 8, 12], O = [1, .92, .55, 0];
  v3d.style.setProperty('--cw', size + 'px'); car.style.setProperty('--cw', size + 'px');
  slides.forEach((s, i) => {
    const d = wrap(i - pos), a = Math.abs(d), sg = Math.sign(d);
    s.style.width = s.style.height = size + 'px';
    s.style.transform = `translate(-50%,-50%) translateX(${(sg * lerp(X, a) * size).toFixed(1)}px) scale(${lerp(S, a).toFixed(3)})`;
    s.style.filter = a < .02 ? 'none' : `blur(${lerp(B, a).toFixed(1)}px)`;
    s.style.opacity = lerp(O, a).toFixed(3);
    s.style.zIndex = String(10 - Math.round(a));
    s.classList.toggle('side', a > .5);
  });
}
function goTo(target, instant) {
  cancelAnimationFrame(anim);
  const from = pos, to = from + wrap(target - from);
  if (rm || instant) { pos = ((to % N) + N) % N; layout(); return; }
  // смена ткани — прокрутка «барабаном»: кресла проезжают по кругу, мягкий разгон и долгое торможение; дальше ехать — дольше
  const dist = Math.abs(to - from); if (dist < .001) { pos = ((to % N) + N) % N; layout(); return; }
  const t0 = performance.now(), dur = Math.min(1150, 640 + 170 * Math.max(0, dist - 1)) * (dist < 1 ? .8 : 1);
  const step = now => { const k = Math.min(1, (now - t0) / dur); pos = from + (to - from) * reel(k); layout(); if (k < 1) anim = requestAnimationFrame(step); else { pos = ((to % N) + N) % N; layout(); } };
  anim = requestAnimationFrame(step);
}
// cubic-bezier(.42,0,.1,1): плавный старт, длинное мягкое торможение
function reel(x) { const x1 = .42, y1 = 0, x2 = .1, y2 = 1; const bx = t => 3 * (1 - t) * (1 - t) * t * x1 + 3 * (1 - t) * t * t * x2 + t * t * t, by = t => 3 * (1 - t) * (1 - t) * t * y1 + 3 * (1 - t) * t * t * y2 + t * t * t;
  let lo = 0, hi = 1, t = x; for (let i = 0; i < 22; i++) { t = (lo + hi) / 2; if (bx(t) < x) lo = t; else hi = t; } return by(t); }
// свайп и перетаскивание
let drag = null;
car.addEventListener('pointerdown', e => { if (e.button) return; cancelAnimationFrame(anim); drag = { x: e.clientX, y: e.clientY, p: pos, moved: false, id: e.pointerId }; });
car.addEventListener('pointermove', e => {
  if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.moved) { if (Math.abs(dx) < 8) return; if (Math.abs(dy) > Math.abs(dx)) { drag = null; return; } drag.moved = true; car.setPointerCapture(drag.id); car.classList.add('dragging'); }
  const size = parseFloat(slides[0].style.width) || 400; pos = drag.p - dx / (size * .74); layout();
});
const endDrag = e => {
  if (!drag) return; const d = drag; drag = null; car.classList.remove('dragging');
  if (!d.moved) { const s = e.target.closest('.slide'); if (s && s.classList.contains('side')) pick('fabric', D.FABRICS[+s.dataset.i].id); return; }
  const dx = e.clientX - d.x; let t = Math.round(pos); if (t === Math.round(d.p) && Math.abs(dx) > 40) t = Math.round(d.p) + (dx < 0 ? 1 : -1);
  pick('fabric', D.FABRICS[((t % N) + N) % N].id);
};
car.addEventListener('pointerup', endDrag); car.addEventListener('pointercancel', () => { if (drag) { drag = null; car.classList.remove('dragging'); goTo(Math.round(pos)); } });
car.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); step(e.key === 'ArrowLeft' ? -1 : 1); } });
const step = k => { const i = D.FABRICS.findIndex(f => f.id === cfg.fabric); pick('fabric', D.FABRICS[(i + k + N) % N].id); };
$('#prev').addEventListener('click', () => step(-1)); $('#next').addEventListener('click', () => step(1));
new ResizeObserver(layout).observe(car);

/* ---------- ракурсы ---------- */
const ANGLES_OF = Object.fromEntries(D.FABRICS.map(f => [f.id, ['front', 'side', 'back', 'back34']])); // все ткани сняты во всех ракурсах
const hasAngle = (f, v) => v.id === 'q' || (ANGLES_OF[f.id] || []).includes(v.id);
function lgSet(n, f, v) { n.sizes = '(max-width:900px) 88vw, 45vw'; n.srcset = `${lgSrc(f, v, '-m')} 640w, ${lgSrc(f, v)} 1200w`; n.src = lgSrc(f, v); n.dataset.k = lgSrc(f, v); }
function slideSrc(s, f) {
  const im = $('img.base', s), v = hasAngle(f, vw) ? vw : VIEWS[0]; im.srcset = `${img(f, '-m', v)} 640w, ${img(f, '', v)} 1200w`; im.src = img(f, '', v);
  const name = v => v.id === 'q' ? '' : `, ${v.name.toLowerCase()} view`; im.alt = `Cove in ${f.name} with ${legsAlt()}${name(v)}`;
  // смена кадра: старые слои ножек убираем целиком (и отменяем отложенное проявление), новый встаёт сразу, под кросс-фейдом
  s._lt = (s._lt || 0) + 1; $$(':scope > img.lg:not(.xf)', s).forEach(e => e.remove());
  if (legsOn()) { const n = new Image(); n.className = 'lg on'; n.alt = ''; n.setAttribute('aria-hidden', 'true'); n.draggable = false; n.width = n.height = 1200; lgSet(n, f, v); s.insertBefore(n, $('.floor', s)); }
}
// мягкая смена слоя ножек (0,3 с): новый слой декодируется, проявляется поверх старого, старый убирается после проявления
function overlay(host, want, before) {
  const tok = host._lt = (host._lt || 0) + 1, curs = $$(':scope > img.lg:not(.xf)', host);
  if (!want) { curs.forEach(e => e.classList.remove('on')); return; }
  const live = curs.find(e => e.classList.contains('on') && e.dataset.k === want.k); if (live) { curs.filter(e => e !== live).forEach(e => e.remove()); return; }
  const n = new Image(); n.className = 'lg'; n.alt = ''; n.draggable = false; n.setAttribute('aria-hidden', 'true'); n.width = n.height = 1200; n.dataset.k = want.k;
  if (want.srcset) { n.sizes = want.sizes; n.srcset = want.srcset; } n.src = want.src;
  (n.decode ? n.decode().catch(() => {}) : Promise.resolve()).then(() => {
    if (tok !== host._lt) return; host.insertBefore(n, before || null); void n.offsetWidth; n.classList.add('on');
    const olds = curs.filter(e => e !== n); setTimeout(() => olds.forEach(e => e.remove()), rm ? 0 : 340);
  });
}
let angleBusy = 0;
function setAngle(id, quiet) {
  const nv = VIEWS.find(v => v.id === id); if (!nv || nv === vw) return;
  const f = D.getFabric(cfg.fabric); if (!hasAngle(f, nv)) return;
  const old = vw; vw = nv; const mine = ++angleBusy;
  $('#dim').classList.remove('run');
  slides.forEach((s, i) => {
    const fi = D.FABRICS[i];
    if (fi.id !== cfg.fabric || rm || quiet) { slideSrc(s, fi); return; }
    const top = new Image(); top.className = 'xf'; top.sizes = '(max-width:900px) 88vw, 45vw'; top.srcset = `${img(fi, '-m')} 640w, ${img(fi)} 1200w`; top.alt = ''; top.draggable = false;
    top.decode().catch(() => {}).then(() => {
      if (mine !== angleBusy) return;
      s.appendChild(top); let topL = null; if (legsOn()) { topL = new Image(); topL.className = 'xf'; topL.sizes = top.sizes; topL.srcset = `${lgSrc(fi, vw, '-m')} 640w, ${lgSrc(fi, vw)} 1200w`; topL.alt = ''; topL.setAttribute('aria-hidden', 'true'); topL.draggable = false; s.appendChild(topL); } void top.offsetWidth; top.classList.add('in'); if (topL) topL.classList.add('in'); const bi0 = $('img.base', s); if (bi0) bi0.classList.add('out'); $$(':scope > img.lg:not(.xf)', s).forEach(e => e.classList.add('out'));
      setTimeout(() => { if (mine !== angleBusy) { top.remove(); if (topL) topL.remove(); $$(':scope > img.base, :scope > img.lg:not(.xf)', s).forEach(e => e.classList.remove('out')); return; } slideSrc(s, fi); const bi = $('img.base', s), lgi = $('img.lg:not(.xf)', s); const done = () => { [bi, lgi].forEach(e => { if (!e) return; e.style.transition = 'none'; e.classList.remove('out'); void e.offsetWidth; e.style.transition = ''; }); top.remove(); if (topL) topL.remove(); }; Promise.all([bi, legsOn() ? lgi : null].map(e => e && e.decode ? e.decode().catch(() => {}) : null)).then(done); }, 480);
    });
  });
  if (quiet) { slides.forEach((s, i) => slideSrc(s, D.FABRICS[i])); }
  radios('#angles [data-angle]', 'angle', nv.id);
  // предзагрузка остальных ракурсов
  VIEWS.forEach(v => { if (hasAngle(f, v)) { const p = new Image(); p.src = img(f, matchMedia('(max-width:900px)').matches ? '-m' : '', v); } });
}
document.addEventListener('click', e => { const b = e.target.closest('[data-angle]'); if (b && !b.disabled) setAngle(b.dataset.angle); });

/* ---------- размерные линии ---------- */
const dimEl = $('#dim');
function drawDims() {
  const sz = D.getSize(cfg.size), [kx, ky] = KSCALE[cfg.size];
  const X = p => 50 + (p * 100 - 50) * kx, Y = p => 86 + (p * 100 - 86) * ky;
  const f = n => n.toFixed(1);
  let h = '';
  for (const L of vw.dim) {
    const ax = X(L.a[0]), ay = Y(L.a[1]), bx = X(L.b[0]), by = Y(L.b[1]);
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len, hl = Math.min(2.8, len * .18), hw = hl * .38;
    const head = (px, py, sx) => { const cx = px - sx * ux * hl, cy = py - sx * uy * hl; return `M${f(cx - uy * hw)} ${f(cy + ux * hw)}L${f(px)} ${f(py)}L${f(cx + uy * hw)} ${f(cy - ux * hw)}`; };
    h += `<path class="halo" pathLength="1" d="M${f(ax)} ${f(ay)}L${f(bx)} ${f(by)}"/><path pathLength="1" d="M${f(ax)} ${f(ay)}L${f(bx)} ${f(by)}"/>`;
    const ah = head(ax, ay, -1) + head(bx, by, 1);
    h += `<path class="hd halo" d="${ah}"/><path class="hd" d="${ah}"/>`;
    let mx = (ax + bx) / 2, my = (ay + by) / 2;
    my = Math.min(my, 95.5);
    if (len < 32) { const nx = -uy, ny = ux, sg = (nx * (mx - 50) + ny * (my - 50)) >= 0 ? 1 : -1; mx += nx * sg * 7; my += ny * sg * 7; } // короткая линия: подпись рядом, чтобы не закрывать стрелки
    h += `<g class="lbl"><rect x="${f(mx - 7.5)}" y="${f(my - 3.2)}" width="15" height="6.4" rx="3.2"/><text x="${f(mx)}" y="${f(my + 1.5)}" text-anchor="middle">${sz[L.k]} cm</text></g>`;
  }
  dimEl.classList.remove('run'); dimEl.innerHTML = h; void dimEl.getBoundingClientRect(); dimEl.classList.add('run'); if (rm) { clearTimeout(drawDims.t); drawDims.t = setTimeout(() => dimEl.classList.remove('run'), 2400); }
}
dimEl.addEventListener('animationend', e => { if (e.animationName === 'dim-out' && e.target === dimEl) dimEl.classList.remove('run'); });

/* ---------- состояние → интерфейс ---------- */
const money = D.money;
function setText(sel, v) { $$(sel).forEach(e => { if (e.textContent !== v) e.textContent = v; }); }
function tweenPrice(to) {
  const els = $$('.js-price'); if (rm || !shown) { els.forEach(e => e.textContent = money(to)); shown = to; return; }
  const from = shown, t0 = performance.now(), dur = 380; shown = to;
  const st = now => { const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3), v = Math.round(from + (to - from) * e); els.forEach(el => el.textContent = money(v)); if (k < 1) requestAnimationFrame(st); };
  requestAnimationFrame(st);
}
function radios(sel, key, val) { $$(sel).forEach(b => { const on = b.dataset[key] === val; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; }); }
let lastSize = null, lastLegs = null;
function applyLegs() { // ножки на всех слайдах, в блоке деталей и на миниатюрах; кресло не двигается (слой того же кадра)
  slides.forEach((s, i) => { const fi = D.FABRICS[i], v = hasAngle(fi, vw) ? vw : VIEWS[0], base = $('img.base', s); base.alt = `Cove in ${fi.name} with ${legsAlt()}` + (v.id === 'q' ? '' : `, ${v.name.toLowerCase()} view`); if (legsOn()) overlay(s, { k: lgSrc(fi, v), srcset: `${lgSrc(fi, v, '-m')} 640w, ${lgSrc(fi, v)} 1200w`, sizes: '(max-width:900px) 88vw, 45vw', src: lgSrc(fi, v) }, $('.floor', s)); else overlay(s, null); });
  if (detReady) syncDetLegs(D.getFabric(cfg.fabric));
}
function render() {
  const p = D.price(cfg), f = D.getFabric(cfg.fabric), l = D.getLegs(cfg.legs), s = D.getSize(cfg.size);
  if (!hasAngle(f, vw)) setAngle('q', true);
  tweenPrice(p.total);
  setText('.js-fabric-name', f.name); setText('.js-legs-name', l.name); setText('.js-size-name', s.name);
  setText('.js-fabric-delta', f.delta ? '+' + money(f.delta) : 'Included');
  setText('.js-legs-delta', l.delta ? '+' + money(l.delta) : 'Included');
  setText('.js-size-dims', `${s.w} × ${s.d} × ${s.h} cm`); setText('.js-size-w', `(${s.w}\u00a0cm)`);
  setText('.js-ship', D.shipDate(cfg)); setText('.js-code', D.orderCode(cfg));
  $$('.js-thumb').forEach(t => { const src = lgThumb(f, VIEWS[0]); if (!t.src.endsWith(src)) { t.src = src; t.alt = ''; } });
  radios('#prog [data-fabric]', 'fabric', f.id); radios('#dots-fabric [data-fabric]', 'fabric', f.id);
  radios('#opts-legs [data-legs]', 'legs', l.id); radios('#seg-size [data-size]', 'size', s.id);
  $$('.slide:not(.ghost)').forEach((el, i) => el.setAttribute('aria-hidden', String(D.FABRICS[i].id !== f.id)));
  if (lastLegs !== cfg.legs) { lastLegs = cfg.legs; applyLegs(); }
  if (detReady) syncDet(f);
  car.style.setProperty('--kx', KSCALE[s.id][0]); car.style.setProperty('--ky', KSCALE[s.id][1]);
  $$('#angles [data-angle]').forEach(b => { const v = VIEWS.find(x => x.id === b.dataset.angle), im = $('img', b), u = lgThumb(f, v), ok = hasAngle(f, v); b.disabled = !ok; if (!ok) im.removeAttribute('src'); else if (!im.src.endsWith(u)) im.src = u; });
  if (lastSize !== null && lastSize !== s.id) drawDims(); lastSize = s.id;
  if (viewer) viewer.update(cfg);
  const h = D.encode(cfg); if (location.hash.slice(1) !== h) history.replaceState(null, '', '#' + h);
}
function pick(kind, id) {
  if (cfg[kind] === id) { if (kind === 'fabric') goTo(D.FABRICS.findIndex(f => f.id === id)); return; }
  cfg[kind] = id; render();
  if (kind === 'fabric') goTo(D.FABRICS.findIndex(f => f.id === id));
}
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.closest('.car')) return;
  if (b.dataset.fabric) pick('fabric', b.dataset.fabric);
  if (b.dataset.legs) pick('legs', b.dataset.legs);
  if (b.dataset.size) {
    pick('size', b.dataset.size);
    // на телефоне выбор ширины ниже кресла: возвращаем кресло в кадр, чтобы были видны масштаб и размерные линии
    const r = car.getBoundingClientRect(); if (matchMedia('(max-width:900px)').matches && (r.bottom < 140 || r.top > innerHeight - 140)) car.scrollIntoView({ behavior: rm ? 'auto' : 'smooth', block: 'center' });
  }
});
$$('[role=radiogroup]').forEach(g => g.addEventListener('keydown', e => {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
  const items = $$('button', g), i = items.indexOf(document.activeElement); if (i < 0) return; e.preventDefault();
  const n = items[(i + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length]; n.focus(); n.click();
}));
render(); layout(); radios('#angles [data-angle]', 'angle', vw.id);
addEventListener('hashchange', () => { const n = D.decode(location.hash); const fChanged = n.fabric !== cfg.fabric; Object.assign(cfg, n); render(); if (fChanged) goTo(D.FABRICS.findIndex(f => f.id === cfg.fabric)); });

/* ---------- 3D-вид (грузится по нажатию) ---------- */
const gl = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } })();
if (!gl || !want3d) $('#view').remove();
v3d.tabIndex = 0;
v3d.addEventListener('keydown', e => { if (!viewer || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return; e.preventDefault(); e.stopPropagation(); viewer.turn(e.key === 'ArrowLeft' ? -.2 : .2); hint.classList.add('gone'); });
function loadViewer() {
  if (!viewerP) viewerP = import('./viewer.js').then(m => m.createViewer(v3d, cfg, { reduced: rm })).then(v => { viewer = v; v3d.addEventListener('pointerdown', e => e.stopPropagation()); v.controls.addEventListener('start', () => hint.classList.add('gone')); return v; }).catch(() => { viewerP = null; return null; });
  return viewerP;
}
const setToggle = v => $$('#view button').forEach(b => { const on = b.dataset.view === v; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
async function setView(v) {
  setToggle(v);
  if (v === '3d') {
    v3d.hidden = false; car.classList.add('is3d'); v3d.setAttribute('aria-busy', 'true'); hint.textContent = 'Loading 3D…'; hint.classList.toggle('gone', false); v3d.classList.add('on');
    const vw = await loadViewer(); v3d.setAttribute('aria-busy', 'false');
    if (!vw) { v3d.hidden = true; v3d.classList.toggle('on', false); car.classList.toggle('is3d', false); v = 'photo'; }
    else { vw.update(cfg); vw.show(); hint.textContent = 'Drag to\u00a0turn, or\u00a0focus and\u00a0use\u00a0← →'; }
  } else { v3d.classList.toggle('on', false); v3d.hidden = true; car.classList.toggle('is3d', false); }
  view = v; setToggle(v); render();
}
$$('#view button').forEach(b => { b.addEventListener('pointerenter', loadViewer, { once: true }); b.addEventListener('focus', loadViewer, { once: true }); });
document.addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) setView(b.dataset.view); });

/* ---------- детали: наезд на выбранную деталь (зум того же фото, без подмены кадров) ---------- */
const ZOOM = 2.2;
const DETAILS = [
  { x: 40, y: 26, t: 'Back cushion', o: 'back', d: 'Loose, so\u00a0you\u00a0can\u00a0plump it\u00a0or\u00a0turn it\u00a0over.' },
  { x: 60, y: 56, t: 'Cloth and\u00a0seams', o: 'seam', d: '' },
  { x: 24, y: 46, t: 'Shell', o: 'shell', d: 'Bent beech, sanded by\u00a0hand, covered in\u00a0one\u00a0piece of\u00a0cloth.' },
  { x: 46, y: 83, t: 'Legs', o: 'legs', d: 'Solid wood or\u00a0steel, screwed in. You\u00a0can\u00a0swap them later.' },
];
const fig = $('#det-fig'), list = $('#det-list'), zoomEl = $('#det-zoom'), cap = $('#det-cap'), detImg = $('#det-img');
zoomEl.insertAdjacentHTML('beforeend', `<svg class="det-ol" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${DETAILS.map(p => `<path class="glow" pathLength="1" d="${OUTLINE[p.o]}"/><path class="ln" pathLength="1" d="${OUTLINE[p.o]}"/>`).join('')}</svg>`);
zoomEl.insertAdjacentHTML('beforeend', DETAILS.map((p, i) => `<button type="button" class="pin" style="left:${p.x}%;top:${p.y}%" data-pin="${i}" aria-pressed="false" aria-label="${p.t}"><span>${i + 1}</span></button>`).join(''));
list.innerHTML = DETAILS.map((p, i) => `<li data-li="${i}"><button type="button" data-pin="${i}" aria-pressed="false"><span class="n">${i + 1}</span><b>${p.t}</b></button><p>${p.d}</p></li>`).join('');
// фото блока: выбранная ткань, ракурс 3/4; версия 1800 px (тот же кадр, те же пиксели) подгружается заранее, когда блок близко
let detNear = false, detKey = '';
function syncDetLegs(f) { if (!legsOn()) { overlay(zoomEl, null); return; } const u = `assets/legs/${f.id}${detNear ? '-xl' : ''}-${cfg.legs}.webp`; overlay(zoomEl, { k: u, src: u }, $('.det-ol', zoomEl)); }
const SEAM = { boucle: 'Looped cotton-wool bouclé, soft and\u00a0nubbly.', linen: 'Washed linen with visible slubs.', wool: 'Tight-woven wool that stays crisp.', velvet: 'Cotton-blend velvet, the\u00a0colour shifts with the\u00a0light.', leather: 'Full-grain leather, vegetable tanned.' };
function syncDet(f) {
  const sp = $('[data-li="1"] p', list); if (sp) sp.textContent = `${SEAM[f.kind]} Every cushion edge has\u00a0a\u00a0sewn seam.`;
  const base = img(f, '', VIEWS[0]), xl = base.replace('.jpg', '-xl.jpg'), key = f.id + (detNear ? 'x' : 'n');
  if (key === detKey) { syncDetLegs(f); return; } detKey = key; syncDetLegs(f);
  detImg.alt = `Cove in ${f.name} with ${legsAlt()}`;
  if (!detNear) { detImg.src = base; return; }
  const p = new Image(); p.src = xl; p.decode().catch(() => {}).then(() => { if (detKey === key) detImg.src = xl; });
}
new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { detNear = true; syncDet(D.getFabric(cfg.fabric)); } }, { rootMargin: '150% 0px' }).observe(fig);
let cur = -1, olAnims = [];
const goZoom = p => { const c = v => Math.max(100 - 100 * ZOOM, Math.min(0, v)); return `translate(${c(50 - ZOOM * p.x).toFixed(1)}%,${c(50 - ZOOM * p.y).toFixed(1)}%) scale(${ZOOM})`; };
function pin(i) {
  if (i === cur) i = -1; // повторное нажатие возвращает общий вид
  const from = cur; cur = i; if (i < 0 && from >= 0) setTimeout(() => $(`[data-li="${from}"] button`)?.focus({ preventScroll: true }), 0);
  $$('[data-pin]').forEach(b => { const on = +b.dataset.pin === i; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  $$('[data-li]').forEach(li => li.classList.toggle('on', +li.dataset.li === i));
  fig.classList.toggle('zoomed', i >= 0);
  $('#det-back').tabIndex = i >= 0 ? 0 : -1;
  // обводка контура: старая гаснет сразу, новая рисуется, когда наезд почти закончен (~80%), держится и гаснет
  { const u = fig.clientWidth / 100 * ZOOM; /* px на единицу контура при зуме: линия 2 px, свечение 7 px без масштаба */ zoomEl.style.setProperty('--swl', (2 / u).toFixed(4)); zoomEl.style.setProperty('--swg', (5.5 / u).toFixed(4)); }
  olAnims.forEach(x => x.cancel()); olAnims = [];
  if (i >= 0) $$('.det-ol path').forEach((pa, j) => { if (j >> 1 !== i) return; const glow = pa.classList.contains('glow'), top = glow ? .4 : 1;
    const kf = rm ? [{ opacity: top, strokeDashoffset: 0 }, { opacity: top, strokeDashoffset: 0, offset: .62 }, { opacity: 0, strokeDashoffset: 0 }]
      : [{ opacity: top, strokeDashoffset: 1, easing: 'cubic-bezier(.23,1,.32,1)' }, { opacity: top, strokeDashoffset: 0, offset: .2857 }, { opacity: top, strokeDashoffset: 0, offset: .7619 }, { opacity: 0, strokeDashoffset: 0 }];
    olAnims.push(pa.animate(kf, { duration: rm ? 1600 : 2100, delay: rm ? 250 : 520, fill: 'forwards' })); });
  // один transform на одном элементе, одна кривая; из текущего положения в новое, без сброса и без смены картинки
  if (i >= 0) { zoomEl.style.setProperty('--s', ZOOM); zoomEl.style.transform = goZoom(DETAILS[i]); cap.textContent = `${i + 1}. ${DETAILS[i].t}`; }
  else { zoomEl.style.setProperty('--s', 1); zoomEl.style.transform = ''; cap.textContent = ''; }
}
$('#det-back').addEventListener('click', () => pin(cur));
addEventListener('keydown', e => { if (e.key === 'Escape' && cur >= 0 && !$('#order').open) pin(cur); });
document.addEventListener('click', e => { const b = e.target.closest('[data-pin]'); if (b) pin(+b.dataset.pin); });
syncDet(D.getFabric(cfg.fabric)); detReady = true; if (legsOn()) syncDetLegs(D.getFabric(cfg.fabric));

/* ---------- нижняя полоса на телефоне ---------- */
const bar = $('#bar'); const seen = new Set();
const upd = () => { const on = seen.size === 0; bar.classList.toggle('on', on); bar.setAttribute('aria-hidden', String(!on)); $('button', bar).tabIndex = on ? 0 : -1; };
new IntersectionObserver(es => { es.forEach(e => e.isIntersecting ? seen.add(e.target) : seen.delete(e.target)); upd(); }, { threshold: 0 }).observe($('.btn-buy', $('#panel')));
new IntersectionObserver(es => { es.forEach(e => e.isIntersecting ? seen.add(e.target) : seen.delete(e.target)); upd(); }, { threshold: 0 }).observe($('#order-sec'));
new IntersectionObserver(es => { es.forEach(e => e.isIntersecting ? seen.add(e.target) : seen.delete(e.target)); upd(); }, { threshold: 0 }).observe($('.foot'));
addEventListener('scroll', upd, { passive: true });

/* ---------- заказ ---------- */
const dlg = $('#order'), form = $('#o-form'), done = $('#o-done'), err = $('#o-err');
let lastFocus = null;
const FE = { name: 'Enter your\u00a0full name.', email: 'Enter your\u00a0email.', emailFmt: 'Use\u00a0an\u00a0email like name@example.com.', country: 'Choose a\u00a0country.', address: 'Enter a\u00a0street address, city and\u00a0ZIP\u00a0code.', terms: 'Tick the\u00a0box\u00a0to\u00a0continue.' };
const FIELDS = ['name', 'email', 'country', 'address', 'terms'];
function setFE(n, msg) { const el = form.elements[n], m = $('#e-' + n); m.textContent = msg; m.hidden = !msg; el.closest('label').classList.toggle('bad', !!msg); el.setAttribute('aria-invalid', String(!!msg)); }
FIELDS.forEach(n => {
  const el = form.elements[n], lb = el.closest('label'), m = document.createElement('small'); m.className = 'fe'; m.id = 'e-' + n; m.hidden = true;
  if (n === 'terms') lb.after(m); else lb.append(m);
  el.setAttribute('aria-describedby', m.id);
  el.addEventListener('input', () => setFE(n, '')); el.addEventListener('change', () => setFE(n, ''));
});
let lockUntil = 0;
function openOrder(sw) {
  lastFocus = document.activeElement; done.hidden = true; form.hidden = false; err.hidden = true; dlg.dataset.mode = sw ? 'swatch' : 'order';
  FIELDS.forEach(n => setFE(n, ''));
  form.elements.terms.checked = false; form.elements.note.value = '';
  const ids = [cfg.fabric, ...D.FABRICS.map(f => f.id).filter(id => id !== cfg.fabric)].slice(0, 3).map(id => D.getFabric(id).name);
  if (sw) form.elements.note.value = 'Please send free swatches: ' + ids.join(', ');
  $('.o-swl').innerHTML = ids.map(n => `<li>${n}</li>`).join('');
  $('#o-title').textContent = sw ? 'Free swatches' : 'Your Cove';
  $('#o-lead').textContent = sw ? 'Free, no\u00a0payment. We\u00a0post three cloth samples.' : 'No\u00a0payment is\u00a0taken in\u00a0this demo.';
  $('#o-submit').textContent = sw ? 'Request swatches' : 'Place demo order';
  $('#o-done-h').textContent = sw ? 'Swatches requested' : 'Order received';
  $('#o-done-p').innerHTML = sw ? 'We\u00a0would post three cloth samples to\u00a0your\u00a0address within four days and\u00a0email <b id="o-mail"></b>. This is\u00a0a\u00a0demo, so\u00a0nothing was\u00a0sent.' : 'We\u00a0would email <b id="o-mail"></b> the\u00a0date your\u00a0cloth is\u00a0cut. Planned dispatch: <b class="js-ship"></b>. This is\u00a0a\u00a0demo, so\u00a0nothing was\u00a0sent or\u00a0charged.';
  setText('.js-ship', D.shipDate(cfg));
  if (!dlg.open) dlg.showModal(); form.elements.name.focus();
}
$$('.js-order').forEach(b => b.addEventListener('click', () => openOrder(false)));
$$('.js-samples').forEach(b => b.addEventListener('click', () => openOrder(true)));
function closeOrder() { dlg.close(); lastFocus && lastFocus.focus && lastFocus.focus(); }
$('#o-close').addEventListener('click', closeOrder); $('#o-close2').addEventListener('click', closeOrder); $('#o-again').addEventListener('click', closeOrder);
let downOnBg = false; dlg.addEventListener('mousedown', e => { downOnBg = e.target === dlg; }); dlg.addEventListener('click', e => { if (e.target === dlg && downOnBg && Date.now() > lockUntil) closeOrder(); });
form.addEventListener('submit', e => {
  e.preventDefault(); const f = form.elements; const bad = [];
  ['name', 'email', 'country', 'address'].forEach(n => {
    const v = f[n].value.trim(); let m = '';
    if (!v) m = FE[n]; else if (n === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) m = FE.emailFmt;
    setFE(n, m); if (m) bad.push(n);
  });
  if (!f.terms.checked) { setFE('terms', FE.terms); bad.push('terms'); } else setFE('terms', '');
  if (bad.length) { err.hidden = false; err.textContent = bad.length === 1 ? 'One\u00a0field needs attention.' : `${bad.length} fields need attention.`; f[bad[0]].focus(); return; }
  err.hidden = true; lockUntil = Date.now() + 900;
  $('#o-mail').textContent = f.email.value.trim(); const ag = $('#o-again'); ag.disabled = true; setTimeout(() => { ag.disabled = false; }, 700); form.reset(); form.hidden = true; done.hidden = false; $('#o-again').focus();
});

if (new URLSearchParams(location.search).has('debug')) window.__cove = { cfg, pick, price: () => D.price(cfg) };
