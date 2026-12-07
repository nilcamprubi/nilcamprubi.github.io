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
// Where the browser supports scroll-driven animations, each moving part gets
// keyframes tied to the scroll (written below whenever sizes change), which the
// browser runs alongside the scroll itself, off the main thread. Elsewhere, and with
// reduced motion (which switches state halfway instead of moving), this script sets
// the variables on scroll and the CSS transforms follow them.
const hero = document.querySelector(".hero");
if (hero) {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const scrollTimeline = window.CSS && CSS.supports("animation-timeline: scroll()");
  const PHONE_HEADER = 56; // --mh in styles.css
  const STRIPE_PINNED = 4; // the stripe thins from 10 to 4 as the header collapses
  const role = hero.querySelector(".hero__role");
  const lang = hero.querySelector(".lang-switch");
  const lines = [1, 2, 3].map((n) => hero.querySelector(`.hero__line--${n}`));
  // each line with the counter fillers drawn in its letters, which move with it
  const lineParts = [1, 2, 3].map((n) => [...hero.querySelectorAll(`.hero__line--${n}, .filler--${n}`)]);
  let travel = 1;
  let shrink = 0.75; // how much of the name's size goes (128 → 32 on desktop)
  let ends = []; // each line's full travel and end scale (measured)
  let starts = []; // each line's baseline start point
  let heroFrame = 0;

  // The whole collapse runs on an ease-in-out (sine): it sets off gently, speeds up
  // mid-way and settles softly into the header, never moving much faster than the
  // scroll itself (at most ~1.6×), so a single wheel step never makes it jump.
  const ease = (p) => (1 - Math.cos(Math.PI * p)) / 2;
  // On phones, the name's own curves on top of it: sideways travel runs a little
  // ahead (ease-out), the words shrink all the way (ease-out), and vertically the
  // lines stay a stack whose spacing shrinks with the text, closing into one row over
  // the last 15%. These keep every word clear of the others at every step.
  const curves = (p) => {
    const e = ease(p);
    const pa = 1 - Math.pow(1 - e, 2.5);
    const ps = 1 - Math.pow(1 - e, 2);
    const t = Math.min(Math.max((e - 0.85) / 0.15, 0), 1);
    const merge = t * t * (3 - 2 * t);
    const pc = 1 - (1 - shrink * ps) * (1 - merge);
    return { e, pa, pc, ps };
  };
  // Where each line of the name is at p: its translation and scale.
  // Desktop: the words shrink evenly all the way, and NIL travels to its header spot
  // at the same pace, so shrinking and moving start and end together. The other two
  // words head for their places in the header row as it would be laid out at their
  // current size: every gap grows and shrinks with the text, so however big they
  // still are they can't run into each other. They spread sideways first (ease-out)
  // and climb into the row last (ease-in), all within the same span.
  // Phones: the row at an in-between size would be wider than the screen, so there
  // the lines follow the curves above and the shrinking eases out a little earlier.
  const lineAt = (i, p) => {
    const end = ends[i];
    const c = curves(p);
    if (mobile.matches) {
      return { tx: end.tx * c.pa, ty: end.ty * c.pc + 6 * c.e, s: 1 - (1 - end.s) * c.ps };
    }
    // Sideways everything is measured from NIL (the row's start), and vertically from
    // VILADEMUNT, which sits on the stripe: it only ever rises, and the stack shrinks
    // down onto it, so no word ever dips under the stripe.
    const E = c.e;
    const sf = ends[0].s;
    const s = 1 - (1 - sf) * E;
    const side = 1 - Math.pow(1 - E, 2);
    const climb = Math.pow(E, 8);
    const x0 = starts[i].x - starts[0].x; // where it starts, from NIL
    const y0 = starts[i].y - starts[2].y; // ... and from VILADEMUNT
    const x1 = x0 + end.tx - ends[0].tx; // its place in the header row
    const y1 = y0 + end.ty - ends[2].ty;
    const x = x0 * s * (1 - side) + x1 * (s / sf) * side;
    const y = y0 * s * (1 - climb) + y1 * (s / sf) * climb;
    return { tx: ends[0].tx * E + x - x0, ty: ends[2].ty * E + y - y0 + 6 * E, s };
  };
  // "UI/UX Designer" doesn't travel: it fades out where it is over the first 30% of
  // the scroll and fades back in already in its header spot, at header size, over a
  // short stretch of scroll once the header has pinned and the name has landed.
  const ROLE_OUT = 0.3;
  const roleIn = () => [1, 1.15];
  const transformAt = (i, p) => {
    const t = lineAt(i, p);
    return `translate(${t.tx.toFixed(2)}px, ${t.ty.toFixed(2)}px) scale(${t.s.toFixed(5)})`;
  };
  const roleState = (p) => {
    const [from, to] = roleIn();
    const placed = p > ROLE_OUT ? 1 : 0;
    const opacity = p <= ROLE_OUT ? 1 - p / ROLE_OUT : Math.min(Math.max((p - from) / (to - from), 0), 1);
    return { ra: placed, rq: placed, rs: placed, ro: opacity };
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
    lineParts.flat().forEach((el) => (el.style.transform = ""));
    starts = lines.map((el) => {
      const [ox, oy] = getComputedStyle(el).transformOrigin.split(" ").map(parseFloat);
      return { x: el.offsetLeft + ox, y: el.offsetTop + oy }; // its baseline start point
    });
    ends = lines.map((el) => ({
      tx: probe(el, { pa: 1 }).e,
      ty: probe(el, { pc: 1 }).f,
      s: probe(el, { ps: 1 }).a,
    }));
    const roleEnd = probe(role, { ra: 1, rq: 1, rs: 1 });
    const langY = probe(lang, { p: 1 }).f;
    ["p", "pa", "pc", "ps", "ra", "rq", "rs"].forEach((k) => hero.style.removeProperty(`--${k}`));
    parts.forEach((el) => (el.style.animation = ""));
    shrink = 1 - ends[0].s;

    // a keyframe every 1% of the scroll, so the straight segments between them follow
    // the curves closely
    const stops = Array.from({ length: 101 }, (_, i) => i / 100);
    const pct = (p) => `${+(p * 100).toFixed(3)}%`;
    const lineCss = (i) => stops.map((p) => `${pct(p)} { transform: ${transformAt(i, p)}; }`).join("\n");
    let css = lines.map((_, i) => `@keyframes hero-move-${i + 1} {\n${lineCss(i)}\n}`).join("\n");
    css += `\n@keyframes hero-move-lang {\n${stops.map((p) => `${pct(p)} { transform: translateY(${(langY * curves(p).e).toFixed(2)}px); }`).join("\n")}\n}`;
    css += `\n@keyframes hero-stripe {\n${stops.map((p) => `${pct(p)} { transform: scaleY(${(1 - 0.6 * curves(p).e).toFixed(4)}); }`).join("\n")}\n}`;
    // the role's own timeline runs to the end of its fade-in, past the header pinning
    const [inFrom, inTo] = roleIn();
    const roleRange = inTo;
    hero.style.setProperty("--role-travel", `${travel * roleRange}px`);
    const at = (p) => pct(p / roleRange);
    const placed = `transform: translate(${roleEnd.e.toFixed(2)}px, ${roleEnd.f.toFixed(2)}px) scale(${roleEnd.a.toFixed(5)});`;
    css += `\n@keyframes hero-move-role {
0% { transform: none; opacity: 1; }
${at(ROLE_OUT)} { transform: none; opacity: 0; }
${at(ROLE_OUT + 0.001)} { ${placed} opacity: 0; }
${at(inFrom)} { ${placed} opacity: 0; }
100% { ${placed} opacity: 1; }
}`;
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
      // 20px margin and the language switcher, at most 20px, with "UI/UX Designer"
      // above it at the same size, 1.25 em higher. Cap height is 0.81 em, and the two
      // lines are centred in the header. All values are offsets from the stripe's top
      // and passed as plain px numbers for the CSS to use.
      const vw = window.innerWidth; // same as 100vw in CSS
      const big = (vw - 40) / 5.2;
      const room = vw - 40 - (lang ? lang.offsetWidth : 70) - 16;
      const small = Math.min(20, room / 11.675);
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
      travel = hero.offsetHeight - (96 * u + STRIPE_PINNED);
    }
    travel = Math.max(travel, 1);
    hero.style.setProperty("--travel", `${travel}px`);
    writeKeyframes(); // also learns how much the name shrinks, which the curves need
  };

  const usesTimeline = () => scrollTimeline && !reduceMotion.matches;
  const updateHero = () => {
    heroFrame = 0;
    if (usesTimeline()) return;
    let p = Math.max(window.scrollY / travel, 0);
    if (reduceMotion.matches) p = p < 0.5 ? 0 : 2;
    const pp = Math.min(p, 1);
    const r = roleState(Math.min(p, roleIn()[1]));
    const vars = { p: curves(pp).e, ...r };
    setVars(Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, v.toFixed(4)])));
    lineParts.forEach((els, i) => {
      const t = transformAt(i, pp);
      els.forEach((el) => (el.style.transform = t));
    });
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
