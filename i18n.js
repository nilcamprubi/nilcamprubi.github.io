// Site translations: English (the text in the HTML), Català and Español.
//
// The pages are written in English. Every visible text and every alt / aria-label /
// placeholder / title is looked up in window.I18N (i18n/*.js), keyed by its English
// text, and swapped for the chosen language. Text without an entry stays in English.
//
// First visit: the browser's languages decide (ca, es or en, in the browser's order of
// preference), and anything else falls back to English. Picking a language from the
// switcher is remembered in localStorage. The inline script in each <head> makes the
// same choice before the first paint, so a Catalan or Spanish page never flashes English.
(function () {
  "use strict";

  var LANGS = ["en", "ca", "es"];
  var CODES = { en: "ENG", ca: "CAT", es: "ESP" };
  var NAMES = { en: "English", ca: "Català", es: "Español" };
  var LABEL = { en: "Language", ca: "Idioma", es: "Idioma" };
  var COLUMN = { ca: 0, es: 1 };
  var ATTRS = ["alt", "aria-label", "placeholder", "title"];
  var STORAGE_KEY = "lang";

  var dict = window.I18N || {};
  var root = document.documentElement;
  var originalText = new WeakMap();   // text node -> English text
  var originalAttrs = new WeakMap();  // element -> { attr: English value }
  var originalTitle = document.title;
  var metaDescription = document.querySelector('meta[name="description"]');
  var originalDescription = metaDescription ? metaDescription.content : "";

  function normalise(s) { return s.replace(/\s+/g, " ").trim(); }

  function translate(english, lang) {
    if (lang === "en") return english;
    var entry = dict[normalise(english)];
    return entry && entry[COLUMN[lang]] ? entry[COLUMN[lang]] : english;
  }

  function storedLang() {
    try { return localStorage.getItem(STORAGE_KEY); } catch (e) { return null; }
  }

  function detectLang() {
    var saved = storedLang();
    if (LANGS.indexOf(saved) !== -1) return saved;
    var prefs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || "en"];
    for (var i = 0; i < prefs.length; i++) {
      var primary = String(prefs[i]).toLowerCase().split("-")[0];
      if (LANGS.indexOf(primary) !== -1) return primary;
    }
    return "en";
  }

  function translateTextNodes(lang) {
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        var tag = node.parentNode && node.parentNode.nodeName;
        if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT") return NodeFilter.FILTER_REJECT;
        if (node.parentNode.closest && node.parentNode.closest("[data-i18n-skip]")) return NodeFilter.FILTER_REJECT;
        return /\S/.test(node.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    var node;
    while ((node = walker.nextNode())) {
      if (!originalText.has(node)) originalText.set(node, node.nodeValue);
      var english = originalText.get(node);
      var lead = english.match(/^\s*/)[0];
      var trail = english.match(/\s*$/)[0];
      var next = lang === "en" ? english : lead + translate(english, lang) + trail;
      if (node.nodeValue !== next) node.nodeValue = next;
    }
  }

  function translateAttributes(lang) {
    var selector = ATTRS.map(function (a) { return "[" + a + "]"; }).join(",");
    document.body.querySelectorAll(selector).forEach(function (el) {
      if (el.closest("[data-i18n-skip]")) return;
      var saved = originalAttrs.get(el);
      if (!saved) {
        saved = {};
        ATTRS.forEach(function (a) { if (el.hasAttribute(a)) saved[a] = el.getAttribute(a); });
        originalAttrs.set(el, saved);
      }
      Object.keys(saved).forEach(function (a) {
        var value = translate(saved[a], lang);
        if (el.getAttribute(a) !== value) el.setAttribute(a, value);
      });
    });
  }

  // ---- Language switcher -------------------------------------------------
  var switchers = [];

  function setupSwitcher(wrapper) {
    var button = wrapper.querySelector(".lang");
    var menu = wrapper.querySelector(".lang-menu");
    if (!button || !menu) return;
    var items = Array.prototype.slice.call(menu.querySelectorAll("[data-lang]"));

    function isOpen() { return wrapper.classList.contains("is-open"); }
    function open(focusItem) {
      wrapper.classList.add("is-open");
      button.setAttribute("aria-expanded", "true");
      if (focusItem) {
        var current = items.filter(function (i) { return i.getAttribute("aria-checked") === "true"; })[0] || items[0];
        current.focus();
      }
    }
    function close(returnFocus) {
      if (!isOpen()) return;
      wrapper.classList.remove("is-open");
      button.setAttribute("aria-expanded", "false");
      if (returnFocus) button.focus();
    }

    button.addEventListener("click", function () { isOpen() ? close(false) : open(false); });
    button.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); open(true); }
    });
    menu.addEventListener("keydown", function (e) {
      var i = items.indexOf(document.activeElement);
      if (e.key === "Escape") { e.preventDefault(); close(true); }
      else if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length].focus(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
      else if (e.key === "Home") { e.preventDefault(); items[0].focus(); }
      else if (e.key === "End") { e.preventDefault(); items[items.length - 1].focus(); }
      else if (e.key === "Tab") { close(false); }
    });
    items.forEach(function (item) {
      item.addEventListener("click", function () {
        var lang = item.getAttribute("data-lang");
        try { localStorage.setItem(STORAGE_KEY, lang); } catch (e) { /* private mode: still switch */ }
        apply(lang);
        close(true);
      });
    });
    document.addEventListener("pointerdown", function (e) { if (!wrapper.contains(e.target)) close(false); });
    wrapper.addEventListener("focusout", function (e) {
      if (e.relatedTarget && !wrapper.contains(e.relatedTarget)) close(false);
    });

    switchers.push({ button: button, items: items });
  }

  function updateSwitchers(lang) {
    switchers.forEach(function (s) {
      var label = s.button.querySelector(".lang__label");
      if (label) label.textContent = CODES[lang];
      s.button.setAttribute("aria-label", LABEL[lang] + ": " + NAMES[lang]);
      s.items.forEach(function (item) {
        item.setAttribute("aria-checked", item.getAttribute("data-lang") === lang ? "true" : "false");
      });
    });
  }

  // ---- Apply ---------------------------------------------------------------
  function apply(lang) {
    if (LANGS.indexOf(lang) === -1) lang = "en";
    root.lang = lang;
    root.setAttribute("data-lang", lang);
    translateTextNodes(lang);
    translateAttributes(lang);
    document.title = translate(originalTitle, lang);
    if (metaDescription) metaDescription.content = translate(originalDescription, lang);
    updateSwitchers(lang);
    root.classList.remove("i18n-pending");
    document.dispatchEvent(new CustomEvent("languagechange:site", { detail: { lang: lang } }));
  }

  document.querySelectorAll(".lang-switch").forEach(setupSwitcher);
  apply(detectLang());

  window.SiteI18n = { apply: apply, current: function () { return root.lang; } };
})();
