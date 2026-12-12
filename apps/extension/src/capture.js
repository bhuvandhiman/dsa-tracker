// This panel lives in an isolated shadow root; page styles cannot break the form.
globalThis.DsaCapture = {
  start(doc, page, runtime) {
    let panel = null, currentUrl = null, timer = null, generation = 0, submission = null, keepDraft = null, returnFocus = null, disposeTheme = null, currentScope = null, opening = null, trackedUrl = null;
    let cachedCatalog = [], cachedUsername = null, accountReading = null;
    const cachedMeta = new Map();
    const seenIds = new Set();
    const ACCOUNT_KEY = 'recall-leetcode-account', ACCOUNT_MAX_AGE_MS = 60 * 60 * 1000, ACCOUNT_REFRESH_MS = 5 * 60 * 1000;
    let activeNotice = null;
    async function readCachedAccount() {
      try {
        const stored = (await globalThis.chrome?.storage?.local?.get?.(ACCOUNT_KEY))?.[ACCOUNT_KEY];
        if (typeof stored?.username === 'string' && stored.username && Date.now() - Number(stored.savedAt || 0) < ACCOUNT_MAX_AGE_MS) {
          return { username: stored.username, stale: Date.now() - Number(stored.savedAt || 0) > ACCOUNT_REFRESH_MS };
        }
      } catch { /* Minimal test harnesses do not provide extension storage. */ }
      return null;
    }
    async function writeCachedAccount(username) {
      if (typeof username !== 'string' || !username) return;
      cachedUsername = username;
      try { await globalThis.chrome?.storage?.local?.set?.({ [ACCOUNT_KEY]: { username, savedAt: Date.now() } }); } catch { /* Non-fatal cache write. */ }
    }
    function warmUsername() {
      if (cachedUsername) return Promise.resolve(cachedUsername);
      if (!globalThis.DsaLegacy?.account) return Promise.resolve(null);
      if (!accountReading) {
        accountReading = (async () => {
          const hit = await readCachedAccount();
          if (hit?.username) {
            cachedUsername = hit.username;
            if (hit.stale) void globalThis.DsaLegacy.account().then(writeCachedAccount).catch(() => {});
            return hit.username;
          }
          const fresh = await globalThis.DsaLegacy.account();
          await writeCachedAccount(fresh);
          return fresh;
        })().finally(() => { accountReading = null; });
      }
      return accountReading;
    }
    function showSaveNotice({ text, requestId = null, unit = null, websiteOrigin = null, queued = false, isError = false, darkTheme = false, timeoutMs = 12000 }) {
      doc.getElementById('recall-save-notice')?.remove();
      if (activeNotice?.timer) page.clearTimeout?.(activeNotice.timer);
      const notice = doc.createElement('div');
      notice.id = 'recall-save-notice';
      notice.setAttribute('role', 'status');
      notice.textContent = text;
      notice.style.cssText = 'position:fixed;right:16px;bottom:24px;max-width:calc(100vw - 32px);z-index:2147483647;background:#ffffff;color:#0f172a;border:2px solid #0f172a;box-shadow:4px 4px 0 #f6d934;padding:12px 14px;border-radius:0;font:600 12px/1.45 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;display:flex;align-items:center;gap:8px';
      if (darkTheme) {
        notice.style.background = '#1a2342';
        notice.style.color = '#ffffff';
        notice.style.borderColor = '#3d4d82';
        notice.style.boxShadow = '4px 4px 0 #ff3e9d';
      }
      if (isError) notice.style.borderColor = darkTheme ? '#fb7185' : '#dc2626';
      if (websiteOrigin && unit && !isError) {
        const link = doc.createElement('a');
        link.textContent = 'View pattern ↗';
        link.href = websiteOrigin + '/#/patterns/' + encodeURIComponent(unit.category);
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.style.cssText = 'color:' + (darkTheme ? '#b6ff7a' : '#15803d') + ';font-weight:700;text-underline-offset:3px';
        notice.append(link);
      }
      const dismissNotice = doc.createElement('button');
      dismissNotice.type = 'button';
      dismissNotice.textContent = '×';
      dismissNotice.setAttribute('aria-label', 'Dismiss saved practice confirmation');
      dismissNotice.style.cssText = 'margin-left:auto;padding:0;border-radius:0;background:none;color:inherit;border:1px solid currentColor;width:26px;height:26px;cursor:pointer;display:grid;place-items:center;font-size:16px;line-height:1';
      dismissNotice.addEventListener('click', () => { activeNotice = null; notice.remove(); });
      notice.append(dismissNotice);
      doc.documentElement.append(notice);
      const timerId = page.setTimeout(() => {
        if (!notice.contains(doc.activeElement)) { activeNotice = null; notice.remove(); }
      }, timeoutMs);
      activeNotice = { requestId, queued, darkTheme, timer: timerId };
    }
    function onSyncResult(message) {
      if (!message?.requestId || !activeNotice || activeNotice.requestId !== message.requestId) return;
      const darkTheme = activeNotice.darkTheme;
      if (message.saved) {
        const unit = cachedCatalog.find(item => item.slug === message.practiceUnit) || null;
        showSaveNotice({
          text: unit ? `Saved to ${unit.categoryName} · ${unit.name}. ` : 'Recall: practice saved. ',
          requestId: message.requestId,
          unit,
          websiteOrigin: message.websiteOrigin || null,
          darkTheme,
          timeoutMs: 10000,
        });
      } else {
        showSaveNotice({
          text: 'Kept locally — ' + (message.error || 'will retry automatically.'),
          requestId: message.requestId,
          isError: true,
          darkTheme,
          timeoutMs: 12000,
        });
      }
    }
    const info = message => { try { globalThis.console?.info?.('[Recall] ' + message); } catch { /* No console in test contexts. */ } };
    const context = () => {
      const adapter = DsaAdapters.find(item => item.getProblem(page.location.href));
      return adapter ? { adapter, problem: adapter.getDetails(doc,page.location.href), topics: adapter.getTopics(doc) } : null;
    };
    function close() { keepDraft?.(); keepDraft=null; disposeTheme?.(); disposeTheme=null; panel?.remove(); panel = null; currentUrl = null; generation++; returnFocus?.focus?.(); }
    const noteProblem = () => {
      const href = page.location?.href;
      if (!href) return;
      const url = context()?.problem.url;
      if (!url || url === trackedUrl) return;
      trackedUrl = url;
      const id = context()?.adapter.submissionResult?.(doc)?.submissionId || href.match(/\/submissions\/(?:detail\/)?(\d+)/)?.[1] || null;
      if (id) seenIds.add(id); // A submission present before this script ran is an old verdict, never a fresh one.
    };
    async function open(evidence = {}) {
      const current = context();
      if (!current) return;
      if (panel && currentUrl === current.problem.url) {
        if(evidence.captureSource==='accepted') {
          let result;try{result=await runtime.sendMessage({type:'QUEUE_CAPTURE',problem:current.problem,workspaceScope:currentScope,evidence:{...evidence,eventId:evidence.submissionId||crypto.randomUUID(),attemptedAt:evidence.attemptedAt||new Date().toISOString()}});}catch{result={error:'Could not keep the next submission. Reload Recall and refresh LeetCode.'};}
          if(!result?.error)info('Another Accepted submission is kept in the queue.');
          const status=panel.shadowRoot?.querySelector('[role=status]'); if(status)status.textContent=result?.error||'Another Accepted submission is kept in the queue. Save this recording to open it next.';
        }
        return;
      }
      if (opening) { try { await opening; } catch { /* The previous build failed; retry this evidence. */ } return open(evidence); }
      opening = create(current, evidence);
      try { await opening; } finally { opening = null; }
    }
    async function create(current, evidence = {}) {
      close();
      const token = generation;
      let pending = null, draft = null, queue = [], workspaceScope = null, connectionError, stored = null;
      try { stored=await runtime.sendMessage({ type: 'GET_PENDING_CAPTURE', problem: current.problem, submissionId:evidence.submissionId||null }); connectionError=stored?.error||'';workspaceScope=stored?.workspaceScope;currentScope=workspaceScope;pending=stored?.pending;draft=stored?.draft;queue=stored?.queue||[]; } catch { connectionError='Reload Recall and connect through the Recall website.'; }
      if (token !== generation || context()?.problem.url !== current.problem.url) return;
      if (evidence.captureSource==='accepted'&&evidence.submissionId&&stored?.recorded) { info('That Accepted submission is already recorded. Panel not opened.'); return; }
      let catalog = Array.isArray(stored?.units) && stored.units.length ? stored.units.filter(unit => unit.slug !== 'other') : cachedCatalog;
      if (catalog.length) cachedCatalog = catalog;
      const restored = pending || draft;
      if(restored&&evidence.captureSource==='accepted'&&(evidence.submissionId!==restored.submissionId||evidence.attemptedAt!==restored.attemptedAt)){
        try{const result=await runtime.sendMessage({type:'QUEUE_CAPTURE',problem:current.problem,workspaceScope,evidence:{...evidence,eventId:evidence.submissionId||crypto.randomUUID()}});connectionError=result?.error||connectionError;queue=result?.queue||queue;}catch{connectionError='Could not keep the next submission. Reload Recall and refresh LeetCode.';}
      }
      if(draft)evidence={...evidence,captureSource:draft.captureSource,submissionId:draft.submissionId};
      if(!restored&&queue.length){evidence=queue[0];try{const result=await runtime.sendMessage({type:'SHIFT_CAPTURE',problem:current.problem,workspaceScope});connectionError=result?.error||connectionError;}catch{connectionError='Could not open the queued submission. Reload Recall and refresh LeetCode.';}}
      const meta = cachedMeta.get(current.problem.problemId);
      let topics = pending?.topics || (current.topics.length ? current.topics : meta?.topics || []);
      const problem = {
        ...current.problem,
        difficulty: current.problem.difficulty ?? meta?.difficulty ?? null,
        title: current.problem.title || meta?.title,
      };
      if (current.topics.length) cachedMeta.set(problem.problemId, { topics: current.topics, difficulty: problem.difficulty, title: problem.title });
      let payload = pending;
      const attemptedAt = restored?.attemptedAt || evidence.attemptedAt || new Date().toISOString();
      returnFocus=doc.activeElement;
      panel = doc.createElement('div'); panel.id = 'recall-practice-prompt'; currentUrl = problem.url;
      const root = panel.attachShadow({ mode: 'open' });
      const node = (tag,text) => { const el=doc.createElement(tag); if (text) el.textContent=text; return el; };
      const style = node('style', (globalThis.DsaTheme?.styles || '') + `
        :host{position:fixed;right:0;top:0;bottom:0;z-index:2147483647;width:392px;max-width:100vw;height:100dvh;--font-display:'Silkscreen','Consolas',ui-monospace,monospace;--font-sans:system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',sans-serif;--font-mono:'IBM Plex Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font:13px/1.5 var(--font-sans);color:var(--lp-ink-strong)}
        *{box-sizing:border-box}
        section{background-color:var(--lp-world-bg);background-image:linear-gradient(to right,var(--lp-world-grid) 1px,transparent 1px),linear-gradient(to bottom,var(--lp-world-grid) 1px,transparent 1px);background-size:18px 18px;border:0;border-left:3px solid var(--lp-console-border);border-top:4px solid var(--lp-yellow);border-radius:0;padding:0;box-shadow:-6px 0 0 var(--lp-yellow);height:100%;min-height:100dvh;overflow:auto;display:flex;flex-direction:column}
        :host([data-theme=dark]) section{box-shadow:-6px 0 0 var(--lp-magenta)}
        header{position:sticky;top:0;z-index:2;display:flex;gap:8px;align-items:center;padding:12px 16px;background:var(--lp-sky-top);border-bottom:2px solid var(--lp-console-border)}
        .brand-mark{display:grid;place-items:center;width:28px;height:28px;flex-shrink:0;background:var(--lp-yellow);color:#0f172a;border:2px solid #0f172a;border-radius:0;box-shadow:2px 2px 0 #0f172a}
        .brand-mark svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
        .brand{margin-right:auto;font-family:var(--font-display);font-size:16px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--lp-ink-strong)}
        .brand-dot{color:var(--lp-magenta)}
        h2{font-family:var(--font-display);font-size:16px;line-height:1.28;letter-spacing:.02em;text-transform:uppercase;color:var(--lp-ink-strong);margin:14px 16px 0}
        form{padding:12px 16px 16px;display:grid;gap:12px}
        fieldset{background:var(--lp-surface);border:2px solid var(--lp-border);border-radius:0;padding:10px 12px;margin:0;min-width:0}
        legend{font-family:var(--font-mono);font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--lp-ink-muted);padding:0 6px}
        label{display:flex;gap:10px;align-items:center;min-height:38px;padding:7px 10px;cursor:pointer;border-radius:0;font-size:13px;font-weight:600;color:var(--lp-ink-strong)}
        fieldset label{background:var(--lp-surface-sub);border:1.5px solid var(--lp-border);margin:6px 0;transition:background-color .12s,border-color .12s}
        fieldset label:hover{background:var(--lp-surface-hover);border-color:var(--lp-console-border)}
        fieldset label:has(input:checked){background:var(--lp-upnext-bg);border-color:var(--lp-upnext-border);border-left:4px solid var(--lp-yellow)}
        fieldset label.other-choice{margin-top:8px;border-style:dashed}
        input{accent-color:var(--lp-magenta);width:16px;height:16px;flex-shrink:0}
        .pattern-picker{margin-top:8px;padding:10px;border:2px solid var(--lp-console-border);border-radius:0;background:var(--lp-surface-inset)}
        .pattern-picker label{display:block;padding:0;margin:0;border:0;background:none;font-family:var(--font-mono);font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--lp-ink-muted)}
        .pattern-picker label:hover,.pattern-picker label:has(input:checked){background:none;border:0}
        input[type=search],select{width:100%;font-family:var(--font-sans);font-size:12px;color:var(--lp-ink-strong);background:var(--lp-surface);border:2px solid var(--lp-border);border-radius:0;padding:8px 10px;margin:6px 0 8px;min-width:0}
        input[type=search]{height:38px}select{min-height:148px}select option{padding:6px 8px}
        input[type=search]:focus-visible,select:focus-visible{border-color:var(--lp-console-border);outline:3px solid var(--lp-focus);outline-offset:2px}
        p{margin:8px 0 0;overflow-wrap:anywhere;font-size:12px;line-height:1.5;color:var(--lp-ink-muted)}
        button{font-family:var(--font-sans);font-size:13px;font-weight:700;cursor:pointer;border:2px solid #0f172a;border-radius:0;min-height:42px;padding:10px 14px;background:var(--lp-yellow);color:#0f172a;box-shadow:var(--lp-btn-shadow);width:100%;transition:background-color .12s,border-color .12s,transform .12s}
        button:hover:not(:disabled){background:#fbe24f;transform:translate(-1px,-1px)}
        button.secondary-action{background:var(--lp-surface);color:var(--lp-ink-strong);border:2px solid var(--lp-console-border);box-shadow:none}
        button.secondary-action:hover:not(:disabled){background:var(--lp-surface-hover);border-color:var(--lp-magenta);transform:none}
        button.close{width:38px;min-width:38px;min-height:38px;height:38px;background:var(--lp-surface);border:2px solid var(--lp-console-border);color:var(--lp-ink-strong);padding:0;font-size:20px;line-height:1;margin:0;box-shadow:none;display:grid;place-items:center}
        button.close:hover:not(:disabled){background:var(--lp-surface-hover);border-color:var(--lp-magenta);transform:none}
        button.theme-toggle{margin:0;box-shadow:none}
        button.theme-toggle:hover:not(:disabled){background:var(--lp-surface-hover);border-color:var(--lp-yellow);transform:none}
        button:disabled{opacity:.55;cursor:default;box-shadow:none;transform:none}
        button:focus-visible,input:focus-visible{outline:3px solid var(--lp-focus);outline-offset:2px}
        [role=status]{margin:0;font-family:var(--font-mono);font-size:12px;font-weight:600;color:var(--lp-error)}
        [role=status]:empty{display:none}
        [hidden]{display:none!important}
        @media(max-width:440px){:host{width:100vw}}
        @media(prefers-reduced-motion:reduce){*{transition:none!important;scroll-behavior:auto!important}}
      `);
      const section=node('section'); section.setAttribute('role','region'); section.setAttribute('aria-label','Record practice in Recall');
      const header=node('header');
      if (doc.createElementNS) {
        const mark=node('span'); mark.className='brand-mark'; mark.setAttribute('aria-hidden','true');
        const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg'); svg.setAttribute('viewBox','0 0 24 24');
        const p1=doc.createElementNS('http://www.w3.org/2000/svg','path'); p1.setAttribute('d','M12 5C8 2 3 3 3 3v16s5-1 9 2c4-3 9-2 9-2V3s-5-1-9 2Z');
        const p2=doc.createElementNS('http://www.w3.org/2000/svg','path'); p2.setAttribute('d','M12 5v16');
        svg.append(p1,p2); mark.append(svg); header.append(mark);
      }
      const brand=node('strong','recall');brand.className='brand';const brandDot=node('span','.');brandDot.className='brand-dot';brand.append(brandDot);header.append(brand);
      const themeButton=node('button');themeButton.className='theme-toggle';themeButton.type='button';themeButton.setAttribute('aria-label','Switch to dark mode');header.append(themeButton);
      disposeTheme=globalThis.DsaTheme?.init(panel,themeButton);
      const dismiss=node('button','×'); dismiss.className='close'; dismiss.type='button'; dismiss.setAttribute('aria-label','Close recording panel'); dismiss.addEventListener('click',close); header.append(dismiss);
      const heading=node('h2',pending?.title || problem.title || problem.problemId.replaceAll('-',' '));
      const form=node('form');
      const assistance=node('fieldset'); assistance.append(node('legend','How did you solve it?'));
      for (const [value,label] of [['independent','On my own'],['hint','With hints'],['solution','Read the solution']]) {
        const row=node('label'); const input=node('input'); input.type='radio'; input.name='assistance'; input.value=value; input.required=true; input.checked=restored?.assistance===value;
        row.append(input,node('span',label)); assistance.append(row);
      }
      const topicFields=node('fieldset');topicFields.append(node('legend','Topics used'));
      const topicRows=node('div');topicFields.append(topicRows);
      const otherRow=node('label'),other=node('input');otherRow.className='other-choice';other.type='checkbox';other.checked=restored?.classification?.mode==='manual';other.setAttribute('aria-label','Other');otherRow.append(other,node('span','Other'));topicFields.append(otherRow);
      const picker=node('div');picker.className='pattern-picker';picker.id='recall-pattern-picker';picker.setAttribute('role','region');picker.setAttribute('aria-label','Choose another pattern');picker.hidden=!other.checked;other.setAttribute('aria-controls',picker.id);
      const searchLabel=node('label','Search patterns'),search=node('input');search.type='search';search.placeholder='Search any pattern…';search.setAttribute('aria-label','Search patterns');searchLabel.append(search);
      const patternLabel=node('label','Pattern'),pattern=node('select');pattern.size=6;pattern.setAttribute('aria-label','Choose a pattern');patternLabel.append(pattern);
      let manualUnit=restored?.classification?.mode==='manual'?restored.classification.unit:'';
      const matchesNote=node('p');picker.append(searchLabel,patternLabel,matchesNote);topicFields.append(picker);
      function renderPatterns(){
        const term=search.value.trim().toLowerCase();
        const matches=catalog.filter(unit=>(unit.categoryName+' '+unit.name).toLowerCase().includes(term));
        const selected=catalog.find(unit=>unit.slug===manualUnit);
        pattern.replaceChildren();const placeholder=node('option','Choose a pattern');placeholder.value='';pattern.append(placeholder);
        const entries=selected&&!matches.some(unit=>unit.slug===selected.slug)?[selected,...matches]:matches;
        for(const unit of entries){const option=node('option',unit.categoryName+' · '+unit.name);option.value=unit.slug;pattern.append(option);}
        // Frozen older/manual saves remain readable even if catalog loading fails.
        if(payload&&manualUnit&&!selected){const option=node('option',manualUnit);option.value=manualUnit;pattern.append(option);}
        pattern.value=manualUnit;pattern.required=other.checked&&!payload;
        matchesNote.textContent=catalog.length?(matches.length?`${matches.length} patterns`:'No matches.'):'Loading patterns…';
      }
      function renderTopics(){
        const selected=new Set(topicRows.children.length?[...topicRows.querySelectorAll('input:checked')].map(input=>input.value):restored?.selectedTopics||[]);
        topicRows.replaceChildren();
        for(const topic of topics){
          const row=node('label'),input=node('input');input.type='checkbox';input.name='topic';input.value=topic;input.checked=!other.checked&&selected.has(topic);
          input.addEventListener('change',()=>{if(input.checked){other.checked=false;picker.hidden=true;pattern.required=false;}});
          row.append(input,node('span',topic));topicRows.append(row);
        }
        if(!topics.length)topicRows.append(node('p','No topics found. Use Other.'));
      }
      other.addEventListener('change',()=>{
        picker.hidden=!other.checked;pattern.required=other.checked&&!payload;
        if(other.checked){for(const input of topicRows.querySelectorAll('input'))input.checked=false;search.focus();}
      });
      search.addEventListener('input',renderPatterns);pattern.addEventListener('change',()=>{manualUnit=pattern.value;});renderTopics();renderPatterns();
      const status=node('p');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
      const collect=()=>({assistance:assistance.querySelector('input:checked')?.value||'',classification:other.checked?{mode:'manual',unit:manualUnit}:{mode:'topics'},selectedTopics:[...topicRows.querySelectorAll('input:checked')].map(input=>input.value),attemptedAt,captureSource:evidence.captureSource||'manual',submissionId:evidence.submissionId||null});
      keepDraft=()=>{if(!payload)try{void runtime.sendMessage({type:'SAVE_EDITABLE_DRAFT',problem,workspaceScope,draft:collect()}).catch(()=>{});}catch{/* A reloaded extension cannot store the draft until the page is refreshed. */}};
      form.addEventListener('change',()=>{if(!payload&&!busy)status.textContent='';keepDraft?.();});
      form.addEventListener('input',()=>keepDraft?.());
      root.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();if(!busy)close();}});
      const submit=node('button',pending ? 'Retry save' : 'Save practice'); submit.type='submit';
      const lock = value => { assistance.disabled=value; topicFields.disabled=value; };
      if (pending) { lock(true); status.textContent='An unfinished recording was restored. Retry saves the same attempt.'; }
      let busy=false;
      const isRetry = Boolean(payload);
      let syncCompletedImmediately = false;
      form.addEventListener('submit',async event => {
        event.preventDefault(); if (!event.isTrusted || busy) return;
        const choice=assistance.querySelector('input:checked');
        if (!payload && !choice) { status.textContent='Choose how you solved it.'; return; }
        busy=true; lock(true); submit.disabled=true; dismiss.disabled=true; status.textContent='Saving…';
        try {
          if(!payload){
            const pre=collect();
            const hasReadyTopics=pre.classification.mode==='topics'&&pre.selectedTopics.length>0;
            const hasReadyManual=pre.classification.mode==='manual'&&catalog.some(unit=>unit.slug===pre.classification.unit);
            if(!hasReadyTopics&&!hasReadyManual)await detailsReady;
            const values=collect();
            if(values.classification.mode==='topics'&&!values.selectedTopics.length)throw new Error('Choose at least one topic or select Other to choose a pattern.');
            if(values.classification.mode==='manual'&&!catalog.some(unit=>unit.slug===values.classification.unit))throw new Error('Choose a pattern from Other before saving.');
            const username=cachedUsername || await warmUsername();
            cachedUsername=username;
            payload={requestId:crypto.randomUUID(),username,url:problem.url,title:heading.textContent,difficulty:problem.difficulty??null,topics,...values,approachSource:'confirmed'};
          }
          const result=await runtime.sendMessage({ type:'SAVE_CAPTURE', problem,workspaceScope, payload, background:!isRetry });
          if (!result?.saved) {
            if (result?.editable) { payload=null; lock(false); }
            throw new Error(result?.error || 'Could not confirm the save. Use Retry save.');
          }
          syncCompletedImmediately = true;
          if (generation === token && currentUrl === problem.url) {
            const hadQueue = queue.length > 0;
            const darkTheme = root.host.getAttribute?.('data-theme') === 'dark';
            keepDraft=null;close();
            const unit=catalog.find(item=>item.slug===result.practiceUnit)||null;
            showSaveNotice({
              text: result.queued ? 'Saving practice to Recall…' : (unit ? `Saved to ${unit.categoryName} · ${unit.name}. ` : 'Recall: practice saved. '),
              requestId: payload.requestId,
              unit: result.queued ? null : unit,
              websiteOrigin: result.websiteOrigin || null,
              queued: Boolean(result.queued),
              darkTheme,
              timeoutMs: result.queued ? 45000 : 12000,
            });
            if (result.hasQueue) {
              await open();
            } else if (result.hasQueue === undefined && hadQueue) {
              const stored=await runtime.sendMessage({type:'GET_PENDING_CAPTURE',problem,workspaceScope});
              if(stored?.queue?.length)await open();
            }
          }
        } catch (error) { status.textContent=error.message || 'Reload the extension and refresh this page, then retry.'; submit.textContent=payload ? 'Retry save' : 'Save practice'; }
        finally { busy=false; if (!syncCompletedImmediately) { submit.disabled=false; dismiss.disabled=false;reconcile.hidden=!payload;if(!payload)lock(false); } }
      });
      const reconcile=node('button','Check whether this recording was saved');reconcile.className='secondary-action';reconcile.type='button';reconcile.hidden=!pending;
      const release=node('button','Keep conflict copy and start a separate recording');release.className='secondary-action';release.type='button';release.hidden=true;
      release.addEventListener('click',async()=>{release.disabled=true;try{const result=await runtime.sendMessage({type:'RELEASE_CONFLICT',problem,workspaceScope});if(!result.released)throw new Error(result.error||'Could not release conflict.');payload=null;lock(false);reconcile.hidden=true;release.hidden=true;submit.textContent='Save practice';status.textContent='The old choices are archived in extension Settings. Check the form before creating a separate recording.';}catch(error){status.textContent=error.message;}finally{release.disabled=false;}});
      reconcile.addEventListener('click',async()=>{reconcile.disabled=true;try{const result=await runtime.sendMessage({type:'RECONCILE_CAPTURE',problem,workspaceScope});if(result.error)throw new Error(result.error);if(result.status==='saved'){keepDraft=null;close();return;}release.hidden=result.status!=='conflict';status.textContent=result.status==='removed'?'This recording was removed. Restore it in Recall Settings.':result.status==='conflict'?'This ID belongs to different saved choices. Keep a copy before starting a separate recording.':'No saved recording was found. Retry saves the same request ID.';}catch(error){status.textContent=error.message;}finally{reconcile.disabled=false;}});
      form.append(assistance,topicFields,status,submit,reconcile,release); section.append(header,heading,form); root.append(style,section); doc.documentElement.append(panel);dismiss.focus();
      if(!pending)status.textContent=draft?`Draft restored.${queue.length?' Queued submissions waiting.':''}`:'';
      if(connectionError)status.textContent=connectionError;
      async function loadContext(){
        try{
          if(!cachedUsername)void warmUsername().catch(()=>{});
          if(!pending&&!topics.length&&globalThis.DsaLegacy?.topics){
            const username=cachedUsername || await warmUsername();
            cachedUsername=username;
            const metadata=(await DsaLegacy.topics([problem.problemId],username))[0];
            if(token!==generation)return;
            topics=metadata.topics;problem.difficulty??=metadata.difficulty;problem.title||=metadata.title;
            if(problem.title)heading.textContent=problem.title;
            cachedMeta.set(problem.problemId,{topics,difficulty:problem.difficulty,title:problem.title});
            renderTopics();
          }
          if(!catalog.length){
            const response=await runtime.sendMessage({type:'GET_PRACTICE_CONTEXT',problem,workspaceScope,topics});
            if(token!==generation)return;
            if(!response?.units?.length)throw new Error('Pattern catalog unavailable.');
            cachedCatalog=response.units.filter(unit=>unit.slug!=='other');
            catalog=cachedCatalog;
            renderPatterns();
          }
          if(!busy&&!pending)status.textContent=draft?'Draft restored.':'';
          keepDraft?.();
          retry.hidden=true;
        }catch{if(token===generation){matchesNote.textContent='Patterns unavailable.';if(!busy&&!pending)status.textContent=connectionError||'Patterns unavailable. Use topics below.';retry.hidden=false;}}
      }
      const retry=node('button','Retry problem details');retry.className='secondary-action';retry.type='button';retry.hidden=true;
      let detailsReady;
      retry.addEventListener('click',()=>{if(!busy)detailsReady=loadContext();});form.append(retry);keepDraft?.();detailsReady=loadContext();
    }
    function check() {
      timer=null;const current=context();
      if(currentUrl&&current?.problem.url!==currentUrl)close();
      if(!submission)return;
      if(current?.problem.url!==submission.url){submission=null;return;}
      if(Date.now()-submission.started>120000){info('The verdict window closed without a fresh verdict. Save practice can also be started from the Recall popup.');submission=null;return;}
      const result=current.adapter.submissionResult(doc);
      if(result.pending)submission.sawPending=true;
      if(!result.terminal||(result.node&&result.node!==submission.initial.node))submission.sawChange=true;
      const hrefId=page.location?.href?.match?.(/\/submissions\/(?:detail\/)?(\d+)/)?.[1]||null;
      const currentSubId=result.submissionId||hrefId;
      const newIdentity=Boolean(currentSubId&&currentSubId!==submission.initialSubId);
      const changedNode=result.node&&result.node!==submission.initial.node;
      const changedText=result.text&&result.text!==submission.initial.text;
      if(!result.terminal||(!submission.sawPending&&!submission.sawChange&&!newIdentity&&!changedNode&&!changedText))return;
      submission=null;
      if(result.accepted){info('Accepted detected — opening the recording panel.');void open({captureSource:'accepted',submissionId:currentSubId||null,attemptedAt:new Date().toISOString()});}
      else info(`Verdict "${result.text}" is not Accepted, so no recording was opened.`);
    }
    function arm(current){
      info('Submit detected — watching for the verdict.');
      void warmUsername().catch(()=>{});
      const initial=current.adapter.submissionResult(doc);
      const hrefId=page.location?.href?.match?.(/\/submissions\/(?:detail\/)?(\d+)/)?.[1]||null;
      submission={url:current.problem.url,started:Date.now(),initial,initialSubId:initial.submissionId||hrefId||null,sawPending:false,sawChange:false};
      schedule();
    }
    function schedule() { if(submission&&context()?.adapter.submissionResult(doc).pending)submission.sawPending=true; if (timer===null) timer=page.setTimeout(check,150); }
    // A missed Submit click must not lose the submission: any inserted result
    // container that reaches Accepted with a new submissionId re-arms the flow.
    function insertedResult(records,currentResultNode) {
      const selector='[data-e2e-locator*="result" i],[data-testid*="verdict" i],[data-testid*="result" i],[class*="result-state" i],[role="status"][class*="verdict" i]';
      for (const record of records) for (const added of record?.addedNodes||[]) {
        let node = added?.nodeType===1 ? added : null;
        for (let depth=0; node&&depth<3; depth++, node=node.firstElementChild)
          if (node.getAttribute?.('data-e2e-locator')?.match(/result/i)||node.matches?.(selector)) return true;
        if (added?.nodeType===1 && (added.querySelector?.(selector) || (currentResultNode && added.contains?.(currentResultNode)))) return true;
      }
      return false;
    }
    function recordAccepted(records) {
      if (submission||currentUrl||opening||!Array.isArray(records)) return;
      let hasElement=false;
      for (const record of records) for (const added of record?.addedNodes||[]) if (added?.nodeType===1) { hasElement=true; break; }
      if (!hasElement) return;
      const current = context(); if (!current) return;
      const result=current.adapter.submissionResult(doc);
      if (!insertedResult(records,result.node)) return;
      const id=result.submissionId||page.location?.href?.match?.(/\/submissions\/(?:detail\/)?(\d+)/)?.[1];
      if (!result.terminal||!result.accepted||!id||seenIds.has(id)) return;
      seenIds.add(id);
      info('Accepted detected without a Submit click — opening the recording panel.');
      void open({captureSource:'accepted',submissionId:id,attemptedAt:new Date().toISOString()});
    }
    doc.addEventListener('click',event => { const current=context(); if (!event.isTrusted || !current) return; if (current.adapter.isSubmit(event.target)) arm(current); else if (current.adapter.isRun(event.target)) submission=null; },true);
    doc.addEventListener('keydown',event => { const current=context(); if (event.isTrusted && current?.adapter.isSubmitShortcut(event)) { info('Submit detected — watching for the verdict.'); arm(current); } },true);
    const observer=new MutationObserver(records=>{noteProblem();if(submission||currentUrl&&!page.location.href.startsWith(currentUrl))schedule();recordAccepted(records);}); observer.observe(doc.documentElement,{childList:true,subtree:true,characterData:true});
    page.addEventListener('popstate',()=>{submission=null;noteProblem();schedule();});
    page.addEventListener('pagehide',() => { submission=null; close(); observer.disconnect(); if (timer!==null) page.clearTimeout(timer); timer=null; });
    page.addEventListener('pageshow',() => { noteProblem(); observer.observe(doc.documentElement,{childList:true,subtree:true,characterData:true}); });
    noteProblem();
    return { open, onSyncResult };
  },
};
