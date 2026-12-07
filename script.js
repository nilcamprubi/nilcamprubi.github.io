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
  const PHONE_HEADER = 64; // --mh in styles.css
  const updateHero = () => {
    heroFrame = 0;
    let travel;
    if (mobile.matches) {
      // Phone header: the name goes on one line (11.675 em wide, as in Figma) between
      // the 20px margin and the language switcher, at most 24px. Its cap height is
      // 0.81 em, so centring it in the 64px header puts the baseline 0.405 em below
      // the middle. Everything is passed as plain px numbers for the CSS to use.
      const vw = window.innerWidth; // same as 100vw in CSS
      const big = (vw - 40) / 5.2;
      const lang = hero.querySelector(".lang-switch");
      const room = vw - 40 - (lang ? lang.offsetWidth : 70) - 16;
      const small = Math.min(24, room / 11.675);
      const h = hero.offsetHeight;
      hero.style.setProperty("--mF", big.toFixed(3));
      hero.style.setProperty("--mc", small.toFixed(3));
      hero.style.setProperty("--ms", (small / big).toFixed(5));
      hero.style.setProperty("--mh0", (-PHONE_HEADER / 2 + 0.405 * small).toFixed(3));
      hero.style.setProperty("--hero-px", h);
      travel = h - (PHONE_HEADER + 10);
    } else {
      const u = Math.min(window.innerWidth, 1512) / 1512; // same as --u (100vw)
      travel = hero.offsetHeight - (156 * u + 10);
    }
    let p = travel > 0 ? Math.min(Math.max(window.scrollY / travel, 0), 1) : 1;
    if (reduceMotion.matches) p = p < 0.5 ? 0 : 1;
    hero.style.setProperty("--p", p.toFixed(4));
  };
  const scheduleHero = () => { if (!heroFrame) heroFrame = requestAnimationFrame(updateHero); };
  window.addEventListener("scroll", scheduleHero, { passive: true });
  window.addEventListener("resize", scheduleHero);
  mobile.addEventListener("change", scheduleHero);
  document.addEventListener("languagechange:site", scheduleHero);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleHero);
  updateHero();
}
