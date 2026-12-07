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

// Home hero → compact header. The hero is sticky (styles.css); --p tells it how far
// it has collapsed: 0 at the top of the page, 1 once only the header is left on
// screen. Driven straight by the scroll position, so it plays forwards and backwards
// with the scroll. With reduced motion it switches state halfway instead of moving.
const hero = document.querySelector(".hero");
if (hero) {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let heroFrame = 0;
  const PHONE_HEADER = 76; // --mh in styles.css
  const STRIPE_PINNED = 4; // the stripe thins from 10 to 4 as the header collapses
  const updateHero = () => {
    heroFrame = 0;
    let travel;
    if (mobile.matches) {
      // Phone header: the name on one line (11.675 em wide, as in Figma) between the
      // 20px margin and the language switcher, at most 24px, with "UI/UX Designer"
      // above it at the same size, 1.25 em higher. Cap height is 0.81 em, and the two
      // lines are centred in the header. All values are offsets from the stripe's top
      // and passed as plain px numbers for the CSS to use.
      const vw = window.innerWidth; // same as 100vw in CSS
      const big = (vw - 40) / 5.2;
      const lang = hero.querySelector(".lang-switch");
      const room = vw - 40 - (lang ? lang.offsetWidth : 70) - 16;
      const small = Math.min(24, room / 11.675);
      const blockTop = (PHONE_HEADER - 2.06 * small) / 2;
      const roleBase = blockTop + 0.81 * small - PHONE_HEADER;
      const nameBase = roleBase + 1.25 * small;
      const h = hero.offsetHeight;
      const stripeTop = h - 10;
      const role = hero.querySelector(".hero__role");
      const roleNow = role.offsetTop + role.offsetHeight - stripeTop; // its baseline (trimmed box)
      const roleSize = parseFloat(getComputedStyle(role).fontSize);
      hero.style.setProperty("--mF", big.toFixed(3));
      hero.style.setProperty("--mc", small.toFixed(3));
      hero.style.setProperty("--ms", (small / big).toFixed(5));
      hero.style.setProperty("--mh0", nameBase.toFixed(3));
      hero.style.setProperty("--mrdy", (roleBase - roleNow).toFixed(3));
      hero.style.setProperty("--mrs", (small / roleSize).toFixed(5));
      hero.style.setProperty("--hero-px", h);
      travel = h - (PHONE_HEADER + STRIPE_PINNED);
    } else {
      const u = Math.min(window.innerWidth, 1512) / 1512; // same as --u (100vw)
      travel = hero.offsetHeight - (156 * u + STRIPE_PINNED);
    }
    let p = travel > 0 ? Math.min(Math.max(window.scrollY / travel, 0), 1) : 1;
    if (reduceMotion.matches) p = p < 0.5 ? 0 : 1;
    // One continuous move, on a curve (see styles.css): sideways travel and shrinking
    // run ahead (ease-out), vertical travel lags behind (ease-in). 2.5 is the gentlest
    // curve that keeps every word clear of the others at every step, on every size.
    const CURVE = 2.5;
    const pa = 1 - Math.pow(1 - p, CURVE);
    const pc = Math.pow(p, CURVE);
    hero.style.setProperty("--p", p.toFixed(4));
    hero.style.setProperty("--pa", pa.toFixed(4));
    hero.style.setProperty("--pc", pc.toFixed(4));
  };
  const scheduleHero = () => { if (!heroFrame) heroFrame = requestAnimationFrame(updateHero); };
  window.addEventListener("scroll", scheduleHero, { passive: true });
  window.addEventListener("resize", scheduleHero);
  mobile.addEventListener("change", scheduleHero);
  document.addEventListener("languagechange:site", scheduleHero);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleHero);
  updateHero();
}
