/* Longhorn Links · Me page first-visit intro
   Shows the animated "Make this board yours" pop-up once per browser, and
   again whenever the ? ("How this board works") button is clicked.

   Install: put this folder on the site and add, before </body> on the Me page:
     <script src="/me-first-visit/first-visit.js" defer></script>

   Options (attributes on that script tag):
     data-delay="650"            ms after load before the first-visit pop-up (default 650)
     data-help-button="keep"     leave the ? button's current behaviour alone (default: the ? button opens this pop-up)
     data-auto="off"             never open by itself; only from the ? button or LonghornIntro.open()

   From the console or your own code:
     LonghornIntro.open()   show it now
     LonghornIntro.close()
     LonghornIntro.reset()  forget that this browser has seen it
   Add ?intro=1 to the page address to force it open while testing. */
(function () {
  'use strict';
  var me = document.currentScript;
  var base = me && me.src ? me.src.replace(/[^/]*$/, '') : '';
  var opt = (me && me.dataset) || {};
  var KEY = 'll-me-intro-seen';
  var HELP = '[aria-label="How this board works"]';
  var store = {
    get: function () { try { return localStorage.getItem(KEY); } catch (e) { return null; } },
    set: function () { try { localStorage.setItem(KEY, '1'); } catch (e) {} },
    clear: function () { try { localStorage.removeItem(KEY); } catch (e) {} }
  };

  var CSS =
    '.llfv-scrim{position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.3);opacity:0;transition:opacity .28s ease}' +
    '.llfv-scrim.llfv-in{opacity:1}' +
    '.llfv-sheet{position:fixed;left:50%;top:50%;z-index:2147483001;box-sizing:border-box;width:min(960px,calc(100vw - 32px),calc((100vh - 190px)*1.574));' +
      'transform:translate(-50%,-47%) scale(.98);opacity:0;background:var(--llfv-card);color:var(--llfv-ink);border-radius:20px;overflow:hidden;' +
      'box-shadow:0 0 0 .5px rgba(0,0,0,.1),0 30px 80px rgba(0,0,0,.32);transition:opacity .26s ease,transform .42s cubic-bezier(.22,1,.36,1);' +
      'font:15px/1.45 -apple-system,BlinkMacSystemFont,"SF Pro Text",system-ui,"Helvetica Neue",Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;' +
      '--llfv-card:#fff;--llfv-ink:#1D1D1F;--llfv-ink3:#86868B;--llfv-fill:rgba(118,118,128,.12);--llfv-well:#F5F5F7;--llfv-line:rgba(0,0,0,.1);--llfv-accent:#007AFF}' +
    ':root[data-theme="dark"] .llfv-sheet{--llfv-card:#1C1C1E;--llfv-ink:#F5F5F7;--llfv-ink3:#8E8E93;--llfv-fill:rgba(118,118,128,.24);--llfv-well:#F5F5F7;--llfv-line:rgba(255,255,255,.12);--llfv-accent:#0A84FF}' +
    '.llfv-sheet.llfv-in{opacity:1;transform:translate(-50%,-50%)}' +
    '.llfv-sheet *{box-sizing:border-box}' +
    '.llfv-h{display:flex;align-items:flex-start;gap:12px;padding:18px 18px 12px 22px}' +
    '.llfv-h div{flex:1;min-width:0}' +
    '.llfv-h h2{margin:0;font-size:21px;line-height:1.15;font-weight:700;letter-spacing:-.022em;color:inherit}' +
    '.llfv-h p{margin:5px 0 0;font-size:14px;color:var(--llfv-ink3)}' +
    '.llfv-x{flex:none;display:grid;place-items:center;width:30px;height:30px;padding:0;border:0;border-radius:50%;background:var(--llfv-fill);color:inherit;cursor:pointer}' +
    '.llfv-x svg{width:14px;height:14px}' +
    '.llfv-demo{background:var(--llfv-well);min-height:160px;padding-top:4px}' +
    '.llfv-f{display:flex;align-items:center;gap:12px;padding:12px 18px 14px 22px;border-top:.5px solid var(--llfv-line)}' +
    '.llfv-f span{flex:1;font-size:12.5px;color:var(--llfv-ink3)}' +
    '.llfv-go{height:36px;padding:0 20px;border:0;border-radius:999px;background:var(--llfv-accent);color:#fff;font:600 14.5px inherit;font-family:inherit;cursor:pointer;transition:transform .14s,filter .14s}' +
    '.llfv-go:hover{filter:brightness(.93)}.llfv-go:active{transform:scale(.97)}' +
    '.llfv-x:focus-visible,.llfv-go:focus-visible{outline:3px solid color-mix(in srgb,var(--llfv-accent) 45%,transparent);outline-offset:2px}' +
    '@media (max-width:520px){.llfv-f span{display:none}.llfv-go{flex:1}}' +
    '@media (prefers-reduced-motion:reduce){.llfv-scrim,.llfv-sheet{transition:none}}';

  var scrim, sheet, mount, lastFocus, ready, isOpen = false;

  function build() {
    if (sheet) return;
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    scrim = document.createElement('div'); scrim.className = 'llfv-scrim'; scrim.hidden = true;
    sheet = document.createElement('div'); sheet.className = 'llfv-sheet'; sheet.hidden = true;
    sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-labelledby', 'llfv-t');
    var helpNote = document.querySelector(HELP) && opt.helpButton !== 'keep' ? 'You can watch this again from the ? button.' : '';
    sheet.innerHTML =
      '<div class="llfv-h"><div><h2 id="llfv-t">Make this board yours</h2>' +
      '<p>Click any open space to add a tile, then drag its corner to size it.</p></div>' +
      '<button class="llfv-x" type="button" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></button></div>' +
      '<div class="llfv-demo"><div aria-hidden="true"></div></div>' +
      '<div class="llfv-f"><span>' + helpNote + '</span><button class="llfv-go" type="button">Got it</button></div>';
    document.body.appendChild(scrim); document.body.appendChild(sheet);
    mount = sheet.querySelector('.llfv-demo > div');
    scrim.addEventListener('click', close);
    sheet.querySelector('.llfv-x').addEventListener('click', close);
    sheet.querySelector('.llfv-go').addEventListener('click', close);
  }

  // The animation (about 430 KB) is fetched only when the pop-up first opens
  function load() {
    if (ready) return ready;
    ready = new Promise(function (res, rej) {
      var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = base + 'me-demo.css'; document.head.appendChild(l);
      var s = document.createElement('script'); s.src = base + 'me-demo.js'; s.onload = res; s.onerror = rej; document.body.appendChild(s);
    });
    ready.catch(function () { ready = null; });
    return ready;
  }

  // The board opens its Add tiles drawer on a first visit; two things opening at once is a mess, so close it
  function closeLibrary() {
    var btn = document.querySelector('[aria-label="Close library"]');
    var drawer = document.querySelector('[aria-label="Tile library"]');
    if (btn && drawer && !drawer.hidden && drawer.getClientRects().length) btn.click();
  }

  function open() {
    if (isOpen) return;
    build(); closeLibrary();
    isOpen = true; lastFocus = document.activeElement;
    scrim.hidden = false; sheet.hidden = false;
    requestAnimationFrame(function () { scrim.classList.add('llfv-in'); sheet.classList.add('llfv-in'); });
    load().then(function () { if (isOpen && window.MeDemo) window.MeDemo.mount(mount); }, function () {});
    try { sheet.querySelector('.llfv-go').focus({ preventScroll: true }); } catch (e) {}
    store.set();
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    scrim.classList.remove('llfv-in'); sheet.classList.remove('llfv-in');
    setTimeout(function () {
      if (isOpen) return;
      scrim.hidden = true; sheet.hidden = true;
      if (window.MeDemo) window.MeDemo.unmount();
    }, 300);
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus({ preventScroll: true }); } catch (e) {} }
  }

  document.addEventListener('keydown', function (e) {
    if (!isOpen) return;
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
    // keep Tab inside the pop-up
    if (e.key === 'Tab') {
      var f = sheet.querySelectorAll('button'), first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }, true);

  // The ? button reopens it (unless data-help-button="keep")
  if (opt.helpButton !== 'keep') {
    document.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest(HELP) : null;
      if (!t) return;
      e.preventDefault(); e.stopImmediatePropagation();
      open();
    }, true);
  }

  window.LonghornIntro = { open: open, close: close, reset: store.clear };

  function start() {
    var forced = /[?&]intro=1(&|$)/.test(location.search);
    if (opt.auto === 'off' && !forced) return;
    if (store.get() && !forced) return;
    setTimeout(open, Math.max(0, parseInt(opt.delay, 10) || 650));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
