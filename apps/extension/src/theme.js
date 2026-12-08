// Shared Light/Dark pixel-arcade palette for extension pages and the Shadow DOM recording panel.
globalThis.DsaTheme = {
  styles: `:root,:host{color-scheme:light;--lp-yellow:#f6d934;--lp-magenta:#ff3e9d;--lp-lime:#b6ff7a;--lp-sky-top:#cfe7fa;--lp-sky-mid:#e6f2fc;--lp-world-bg:#f6f9fd;--lp-world-grid:rgba(15,23,42,0.045);--lp-surface:#ffffff;--lp-surface-sub:#f8fbff;--lp-surface-hover:#f1f6fd;--lp-surface-inset:#eef4fb;--lp-border:#cbd5e1;--lp-console-border:#0f172a;--lp-console-shadow:6px 6px 0 var(--lp-yellow);--lp-btn-shadow:4px 4px 0 #0f172a;--lp-ink-strong:#0f172a;--lp-ink-body:#334155;--lp-ink-muted:#475569;--lp-track-bg:#e2e8f0;--lp-link-accent:#15803d;--lp-error:#be123c;--lp-error-bg:#fff1f2;--lp-upnext-bg:#fef9c3;--lp-upnext-border:#ca8a04;--lp-upnext-ink:#854d0e;--lp-focus:#ff3e9d}
    :root[data-theme=dark],:host([data-theme=dark]){color-scheme:dark;--lp-sky-top:#0e1430;--lp-sky-mid:#141d46;--lp-world-bg:#131a33;--lp-world-grid:rgba(255,255,255,0.025);--lp-surface:#1a2342;--lp-surface-sub:#1a2342;--lp-surface-hover:#212c52;--lp-surface-inset:#10162d;--lp-border:#2e3b68;--lp-console-border:#3d4d82;--lp-console-shadow:6px 6px 0 var(--lp-magenta);--lp-btn-shadow:4px 4px 0 #ff3e9d;--lp-ink-strong:#ffffff;--lp-ink-body:#cbd5e8;--lp-ink-muted:#b4c0d8;--lp-track-bg:#0d1226;--lp-link-accent:#b6ff7a;--lp-error:#ff7ab8;--lp-error-bg:rgba(255,62,157,0.14);--lp-upnext-bg:rgba(246,217,52,0.16);--lp-upnext-border:rgba(246,217,52,0.68);--lp-upnext-ink:#f6d934;--lp-focus:#f6d934}
    .theme-toggle{display:grid;place-items:center;flex-shrink:0;width:38px;min-width:38px;height:38px;padding:7px;border:2px solid var(--lp-console-border);border-radius:0;background:var(--lp-surface);color:var(--lp-ink-strong);cursor:pointer;box-shadow:none;transition:background-color .15s,border-color .15s}
    .theme-toggle svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
    .theme-toggle:hover:not(:disabled){background:var(--lp-surface-hover);border-color:var(--lp-yellow)}
    .theme-toggle:focus-visible{outline:3px solid var(--lp-focus);outline-offset:2px}`,
  init(root, button) {
    const storage = globalThis.chrome?.storage;
    let changed = false, disposed = false;
    function apply(value) {
      const theme = value === 'dark' ? 'dark' : 'light';
      root.setAttribute('data-theme',theme);
      if (!button) return;
      const action = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
      button.setAttribute('aria-label',action);button.title=action;
      const svg = root.ownerDocument.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
      const path = root.ownerDocument.createElementNS('http://www.w3.org/2000/svg','path');
      path.setAttribute('d',theme === 'dark' ? 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5' : 'M20.4 14.4A9 9 0 0 1 9.6 3.6a9 9 0 1 0 10.8 10.8Z');
      svg.append(path);button.replaceChildren(svg);
    }
    apply('light');
    storage?.local?.get('recallTheme').then(value=>{if(!disposed&&!changed)apply(value.recallTheme);}).catch(()=>{});
    function toggle() {
      changed=true;const theme=root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';apply(theme);
      storage?.local?.set({recallTheme:theme}).catch(()=>{});
    }
    function sync(changes,area) {if(area==='local' && changes.recallTheme){changed=true;apply(changes.recallTheme.newValue);}}
    button?.addEventListener('click',toggle);storage?.onChanged?.addListener(sync);
    return ()=>{disposed=true;button?.removeEventListener('click',toggle);storage?.onChanged?.removeListener(sync);};
  },
};
