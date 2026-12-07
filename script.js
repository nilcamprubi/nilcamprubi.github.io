// Horizontal accordions: one panel open at a time.
// Hovering (with a short intent delay, so sweeping the mouse across doesn't flick
// through panels), focusing or tapping a collapsed panel opens it.
// On small screens every panel stays open and stacks vertically.
const mobile = window.matchMedia("(max-width: 900px)");
const HOVER_INTENT_MS = 90;

document.querySelectorAll(".accordion").forEach((accordion) => {
  const panels = [...accordion.querySelectorAll(":scope > .panel")];
  let current = panels.find((p) => p.classList.contains("is-open")) || panels[0];
  let hoverTimer = null;

  const open = (panel) => {
    clearTimeout(hoverTimer);
    if (mobile.matches || panel === current) return;
    current = panel;
    panels.forEach((p) => p.classList.toggle("is-open", p === panel));
  };

  panels.forEach((panel) => {
    panel.addEventListener("pointerenter", (e) => {
      if (e.pointerType !== "mouse") return; // touch opens on tap instead
      clearTimeout(hoverTimer);
      hoverTimer = setTimeout(() => open(panel), HOVER_INTENT_MS);
    });
    panel.addEventListener("pointerleave", () => clearTimeout(hoverTimer));
    panel.addEventListener("focusin", () => open(panel));
    panel.addEventListener("click", () => open(panel));
  });

  const sync = () => {
    panels.forEach((p) => p.classList.toggle("is-open", mobile.matches || p === current));
  };
  mobile.addEventListener("change", sync);
  sync();
});

// The rows have a fixed height (Figma's), but on narrower screens or in a longer
// language the open content can need more. Grow a row just enough so nothing is cut.
const fitRows = () => {
  document.querySelectorAll(".accordion").forEach((row) => {
    row.style.height = "";
    if (mobile.matches) return;
    const rowStyle = getComputedStyle(row);
    const borders = parseFloat(rowStyle.borderTopWidth) + parseFloat(rowStyle.borderBottomWidth);
    let needed = 0;
    row.querySelectorAll(":scope > .panel > .panel__full, :scope > .panel > .panel__compact").forEach((layer) => {
      const s = getComputedStyle(layer);
      const kids = [...layer.children].filter((k) => k.offsetParent !== null);
      const gap = parseFloat(s.rowGap) || 0;
      // flex items may be squeezed below their content, so take whichever is taller
      const content = kids.reduce((sum, k) => sum + Math.max(k.getBoundingClientRect().height, k.scrollHeight), 0) + gap * Math.max(0, kids.length - 1);
      needed = Math.max(needed, Math.ceil(content + parseFloat(s.paddingTop) + parseFloat(s.paddingBottom)));
    });
    if (needed + borders > row.getBoundingClientRect().height) row.style.height = `${needed + borders}px`;
  });
};
let fitFrame = 0;
const scheduleFit = () => {
  cancelAnimationFrame(fitFrame);
  fitFrame = requestAnimationFrame(fitRows);
};
window.addEventListener("resize", scheduleFit);
document.addEventListener("languagechange:site", scheduleFit);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleFit);
fitRows();

// Home hero → compact header. The hero is sticky (styles.css); p tells it how far it
// has collapsed: 0 at the top of the page, 1 once only the header is left on screen.
// Where the browser supports scroll-driven animations, each moving part gets transform
// keyframes tied to the scroll (written below whenever sizes change), which the
// browser runs alongside the scroll itself, off the main thread. Elsewhere, and with
// reduced motion (which switches state halfway instead of moving), this script sets
// --p, --pa, --pc and --ps on scroll and the CSS transforms follow them.
const hero = document.querySelector(".hero");
if (hero) {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const scrollTimeline = window.CSS && CSS.supports("animation-timeline: scroll()");
  const PHONE_HEADER = 64; // --mh in styles.css
  const STRIPE_PINNED = 4; // the stripe thins from 10 to 4 as the header collapses
  const role = hero.querySelector(".hero__role");
  const lang = hero.querySelector(".lang-switch");
  const lines = [1, 2, 3].map((n) => hero.querySelector(`.hero__line--${n}`));
  let travel = 1;
  let shrink = 0.6875; // how much of the name's size goes (128 → 40 on desktop)
  let roleDrop = 1; // how far the role moves down the hero (px)
  let heroFrame = 0;

  // The curves: sideways travel runs a little ahead (ease-out), the words shrink all
  // the way (ease-out), and vertically the lines stay a stack whose spacing shrinks
  // with the text, closing into one row over the last 15%. These keep every word
  // clear of the others at every step, on every size.
  // The role shrinks evenly and, on screen, only ever moves one way: straight down
  // to the header at an even pace on desktop (sideways it keeps pace with the name),
  // a touch ahead of even on phones, where it sits right above the name. As the hero
  // itself scrolls up meanwhile, its move down the hero (--rq) makes up for that.
  const curves = (p) => {
    const pa = 1 - Math.pow(1 - p, 2.5);
    const ps = 1 - Math.pow(1 - p, 2);
    const t = Math.min(Math.max((p - 0.85) / 0.15, 0), 1);
    const merge = t * t * (3 - 2 * t);
    const pc = 1 - (1 - shrink * ps) * (1 - merge);
    const onScreen = mobile.matches ? 1 - Math.pow(1 - p, 1.2) : p;
    const rq = ((roleDrop - travel) * onScreen + travel * p) / roleDrop;
    return { pa, pc, ps, ra: pa, rq, rs: p };
  };
  const setVars = (vars) => {
    for (const [k, v] of Object.entries(vars)) hero.style.setProperty(`--${k}`, v);
  };

  // Where each part ends up: set one variable at a time to 1 and read the transform
  // the CSS gives it.
  const probe = (el, vars) => {
    setVars({ p: 0, pa: 0, pc: 0, ps: 0, ra: 0, rq: 0, rs: 0, ...vars });
    return new DOMMatrix(getComputedStyle(el).transform);
  };
  const writeKeyframes = () => {
    const parts = [...lines, role, lang];
    parts.forEach((el) => (el.style.animation = "none"));
    const ends = lines.map((el) => ({
      tx: probe(el, { pa: 1 }).e,
      ty: probe(el, { pc: 1 }).f,
      s: probe(el, { ps: 1 }).a,
    }));
    const roleEnd = {
      tx: probe(role, { ra: 1 }).e,
      ty: probe(role, { rq: 1 }).f,
      s: probe(role, { rs: 1 }).a,
    };
    const langY = probe(lang, { p: 1 }).f;
    ["p", "pa", "pc", "ps", "ra", "rq", "rs"].forEach((k) => hero.style.removeProperty(`--${k}`));
    parts.forEach((el) => (el.style.animation = ""));
    shrink = 1 - ends[0].s;
    roleDrop = roleEnd.ty || 1;

    // finer steps where the lines close into a row, so the straight segments between
    // keyframes follow the curves closely
    const stops = [];
    for (let i = 0; i <= 84; i += 2) stops.push(i / 100);
    for (let i = 85; i <= 100; i += 1) stops.push(i / 100);
    const frames = (end, role) => stops.map((p) => {
      const c = curves(p);
      const x = (end.tx * (role ? c.ra : c.pa)).toFixed(2);
      const y = (role ? end.ty * c.rq : end.ty * c.pc + 6 * p).toFixed(2); // the role's ty includes the 6px
      const s = (1 - (1 - end.s) * (role ? c.rs : c.ps)).toFixed(5);
      return `${(p * 100).toFixed(0)}% { transform: translate(${x}px, ${y}px) scale(${s}); }`;
    }).join("\n");
    let css = ends.map((end, i) => `@keyframes hero-move-${i + 1} {\n${frames(end)}\n}`).join("\n");
    css += `\n@keyframes hero-move-role {\n${frames(roleEnd, true)}\n}`;
    css += `\n@keyframes hero-move-lang { from { transform: none; } to { transform: translateY(${langY.toFixed(2)}px); } }`;
    let sheet = document.getElementById("hero-motion");
    if (!sheet) {
      sheet = document.createElement("style");
      sheet.id = "hero-motion";
      document.head.appendChild(sheet);
    }
    sheet.textContent = css;
  };

  // Sizes only change on resize, a language switch or once fonts load, so they are
  // measured then and not on every scroll frame.
  const measureHero = () => {
    if (mobile.matches) {
      // Phone header: the name on one line (11.675 em wide, as in Figma) between the
      // 20px margin and the language switcher, at most 24px, with "UI/UX Designer"
      // above it at the same size, 1.25 em higher. Cap height is 0.81 em, and the two
      // lines are centred in the header. All values are offsets from the stripe's top
      // and passed as plain px numbers for the CSS to use.
      const vw = window.innerWidth; // same as 100vw in CSS
      const big = (vw - 40) / 5.2;
      const room = vw - 40 - (lang ? lang.offsetWidth : 70) - 16;
      const small = Math.min(24, room / 11.675);
      const blockTop = (PHONE_HEADER - 2.06 * small) / 2;
      const roleBase = blockTop + 0.81 * small - PHONE_HEADER;
      const nameBase = roleBase + 1.25 * small;
      setVars({
        mF: big.toFixed(3),
        mc: small.toFixed(3),
        ms: (small / big).toFixed(5),
        mh0: nameBase.toFixed(3),
      });
      // the hero's height and the role's place follow the name's size, so read them after
      const h = hero.offsetHeight;
      const roleNow = role.offsetTop + role.offsetHeight - (h - 10); // its baseline (trimmed box)
      const roleSize = parseFloat(getComputedStyle(role).fontSize);
      setVars({
        mrdy: (roleBase - roleNow).toFixed(3),
        mrs: (small / roleSize).toFixed(5),
        "hero-px": h,
      });
      travel = h - (PHONE_HEADER + STRIPE_PINNED);
    } else {
      const u = Math.min(window.innerWidth, 1512) / 1512; // same as --u (100vw)
      travel = hero.offsetHeight - (120 * u + STRIPE_PINNED);
    }
    travel = Math.max(travel, 1);
    hero.style.setProperty("--travel", `${travel}px`);
    writeKeyframes(); // also learns how much the name shrinks, which the curves need
  };

  const usesTimeline = () => scrollTimeline && !reduceMotion.matches;
  const updateHero = () => {
    heroFrame = 0;
    if (usesTimeline()) return;
    let p = Math.min(Math.max(window.scrollY / travel, 0), 1);
    if (reduceMotion.matches) p = p < 0.5 ? 0 : 1;
    const c = curves(p);
    setVars({ p: p.toFixed(4), ...Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v.toFixed(4)])) });
  };
  const scheduleHero = () => { if (!heroFrame) heroFrame = requestAnimationFrame(updateHero); };
  const remeasure = () => { measureHero(); updateHero(); };

  window.addEventListener("scroll", () => { if (!usesTimeline()) scheduleHero(); }, { passive: true });
  window.addEventListener("resize", remeasure);
  mobile.addEventListener("change", remeasure);
  reduceMotion.addEventListener("change", remeasure);
  document.addEventListener("languagechange:site", remeasure);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(remeasure);
  remeasure();
}
