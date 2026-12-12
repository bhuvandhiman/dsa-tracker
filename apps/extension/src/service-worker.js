import { recallAccount, trustedPage } from './account-worker.js';
import { openRecallWebsite } from './connection-flow.js';
import './adapters/leetcode.js';
import { recallRuntime } from './runtime-config.js';
import { readRecallResponse } from './import-request.js';
import { notifyPracticeChanged } from './practice-notifications.js';

const pendingKey = (url,scope) => recallAccount.key(scope,`recall-pending:${url}`);
const draftKey = (url,scope) => recallAccount.key(scope,`recall-draft:${url}`);
const queueKey = (url,scope) => recallAccount.key(scope,`recall-queue:${url}`);
const seenKey = (url,scope) => recallAccount.key(scope,`recall-seen:${url}`);
const active = new Map();
const inFlightSaves = new Map();
function notifyTabCaptureResult(tabId, requestId, result) {
  if (!Number.isInteger(tabId)) return;
  try {
    void chrome.tabs?.sendMessage?.(tabId, { type: 'CAPTURE_SYNC_RESULT', requestId, ...result }, { frameId: 0 })?.catch?.(() => {});
  } catch { /* Closed or navigated tabs need no live toast update. */ }
}
function identity(message, sender) {
  const source = DsaAdapters[0].getProblem(sender.url);
  const problem = DsaAdapters[0].getProblem(message.problem?.url);
  if (sender.id !== chrome.runtime.id || sender.frameId !== 0 || !Number.isInteger(sender.tab?.id) || !source || source.url !== problem?.url) throw new Error('Open a LeetCode problem and refresh its page.');
  return problem;
}
async function save(message, problem, scope, { persisted = false } = {}) {
  const payload = message.payload;
  if (!payload || payload.url !== problem.url || typeof payload.requestId !== 'string') throw new Error('Invalid recording. Refresh the LeetCode page.');
  const key = pendingKey(problem.url,scope);
  if (!persisted) {
  const stored = (await chrome.storage.local.get(key))[key];
  if (stored && JSON.stringify(stored) !== JSON.stringify(payload)) throw new Error('An unfinished recording exists. Refresh the page to retry that recording first.');
  // Persist before writing; API failures and worker restarts retain the same request ID.
  await chrome.storage.local.set({ [key]: payload });
  }
  const send = timeoutMs => recallAccount.request('/capture', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      credentials: 'omit', redirect: 'error', timeoutMs,
    },scope);
  let response;
  try { response = await send(25000); }
  catch (error) {
    // A cold host needs longer than one request budget; the retry reuses the
    // same idempotent payload so a slow wake-up still completes the save.
    if (error?.code !== 'TIMEOUT') throw error;
    await new Promise(done => setTimeout(done, 1500));
    response = await send(45000);
  }
  let data;
  try { data = await readRecallResponse(response); } catch(error) {
    if ([400,404,413,415].includes(error.status)) {
      await chrome.storage.local.remove(key);
      return { saved: false, editable: true, error: error.message || 'Please check the recording.' };
    }
    throw error;
  }
  if (data.attempt?.id !== payload.requestId) throw new Error('Save was not confirmed. Retry with the same choices.');
  await chrome.storage.local.remove(key);
  await chrome.storage.local.remove(draftKey(problem.url,scope));
  // Remember this submitted run so an already-saved Accepted never re-opens the panel.
  if (typeof payload.submissionId==='string' && payload.submissionId) {
    const marks=seenKey(problem.url,scope);
    const seen=((await chrome.storage.local.get(marks))[marks]||[]).filter(item=>item!==payload.submissionId);
    seen.push(payload.submissionId);
    const queued=queueKey(problem.url,scope);
    const queue=((await chrome.storage.local.get(queued))[queued]||[]).filter(item=>item?.eventId!==payload.submissionId&&item?.submissionId!==payload.submissionId);
    if (queue.length) await chrome.storage.local.set({[queued]:queue}); else await chrome.storage.local.remove(queued);
    await chrome.storage.local.set({[marks]:seen.slice(-50)});
  }
  await notifyPracticeChanged(chrome,scope,payload.requestId);
  return { saved: true, practiceUnit:data.attempt.practiceUnit, websiteOrigin:recallRuntime.websiteOrigin };
}

// Pending recordings are already-persisted, idempotent payloads that failed to
// reach the API. Flush them whenever the worker wakes, so a closed dashboard or
// an offline spell never loses practice. Each attempt reuses the stored request
// ID and keeps the pending entry on any failure for the next retry.
const FLUSH_ALARM='recall-pending-flush',RETRY_ALARM='recall-pending-retry';
let flushing=null;
async function flushPending(){
  if(flushing)return flushing;
  flushing=(async()=>{
    const jobs=[];
    try{
      const data=await chrome.storage.local.get(null);
      for(const [key,value] of Object.entries(data)){
        const user=/^recall-user:([0-9a-f-]{36}):recall-pending:(.+)$/.exec(key),plain=/^recall-pending:(.+)$/.exec(key);
        if((!user&&!plain)||!value||typeof value!=='object'||Array.isArray(value))continue;
        const problem=DsaAdapters[0].getProblem(String(value.url||(user?user[2]:plain[1])));
        if(!problem)continue;
        const scope=user?user[1]:'local';
        const previous=active.get(key)||Promise.resolve();
        const next=previous.catch(()=>{}).then(async()=>{
          const stored=(await chrome.storage.local.get(key))[key];
          if(!stored)return;
          await recallAccount.assertScope(scope);
          await save({payload:stored},problem,scope);
        });
        active.set(key,next);
        next.catch(()=>{}).finally(()=>{if(active.get(key)===next)active.delete(key);});
        jobs.push(next);
      }
      await Promise.allSettled(jobs);
    }finally{flushing=null;}
  })();
  return flushing;
}
function enableSidePanel() {
  try {
    void chrome.sidePanel?.setPanelBehavior?.({ openPanelOnActionClick: true })?.catch?.(() => {});
  } catch { /* Side panel behavior is unavailable in older Chrome or test harnesses. */ }
}
enableSidePanel();
chrome.runtime.onStartup?.addListener(()=>{enableSidePanel();void flushPending();});
chrome.runtime.onInstalled?.addListener(details=>{enableSidePanel();if(details?.reason==='install')void openRecallWebsite(chrome,recallRuntime.websiteOrigin);void flushPending();void chrome.alarms?.create(FLUSH_ALARM,{periodInMinutes:30});});
chrome.alarms?.onAlarm?.addListener(alarm=>{if(alarm?.name===FLUSH_ALARM||alarm?.name===RETRY_ALARM)void flushPending();});
const CATALOG_CACHE_KEY = 'recall-catalog-units';
const CATALOG_MAX_AGE_MS = 24 * 60 * 60 * 1000;
let catalogMemory = null;
async function readCachedUnits() {
  if (catalogMemory?.units?.length && Date.now() - catalogMemory.savedAt < CATALOG_MAX_AGE_MS) return catalogMemory.units;
  try {
    const stored = (await chrome.storage.local.get(CATALOG_CACHE_KEY))[CATALOG_CACHE_KEY];
    if (Array.isArray(stored?.units) && stored.units.length && Date.now() - Number(stored.savedAt || 0) < CATALOG_MAX_AGE_MS) {
      catalogMemory = stored;
      return stored.units;
    }
  } catch { /* Storage fallback uses network fetch. */ }
  return null;
}
async function writeCachedUnits(units) {
  if (!Array.isArray(units) || !units.length) return;
  const entry = { units, savedAt: Date.now() };
  catalogMemory = entry;
  try { await chrome.storage.local.set({ [CATALOG_CACHE_KEY]: entry }); } catch { /* Non-fatal cache write. */ }
}
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'PING') { sendResponse({ status: 'worker-ready', version: chrome.runtime.getManifest().version }); return; }
  if (message?.type === 'LIST_RECORDINGS') {
    if (!trustedPage(sender) || sender.url?.split('#')[0] !== chrome.runtime.getURL('setup.html')) { sendResponse({error:'Invalid settings sender'}); return; }
    (async()=>{const scope=await recallAccount.localScope(),prefix=scope==='local'?'':`recall-user:${scope}:`,data=await chrome.storage.local.get(null);return {records:Object.entries(data).filter(([key])=>key.startsWith(prefix)&&/^recall-(pending|draft|queue|conflict):/.test(key.slice(prefix.length))).map(([key,value])=>{key=key.slice(prefix.length);return {kind:key.split(':')[0].replace('recall-',''),url:key.startsWith('recall-conflict:')?value?.url:key.slice(key.indexOf(':')+1),value};})};})().then(sendResponse,error=>sendResponse({error:error.message}));
    return true;
  }
  if (message?.type === 'FLUSH_PENDING') {
    if (!trustedPage(sender)) { sendResponse({error:'Invalid flush sender'}); return; }
    flushPending().then(()=>sendResponse({kept:true}),error=>sendResponse({error:error.message}));return;
  }
  if (!['SAVE_CAPTURE','GET_PENDING_CAPTURE','GET_PRACTICE_CONTEXT','SAVE_EDITABLE_DRAFT','QUEUE_CAPTURE','SHIFT_CAPTURE','RECONCILE_CAPTURE','RELEASE_CONFLICT'].includes(message?.type)) return;
  let problem;
  try { problem = identity(message,sender); } catch (error) { sendResponse({ saved: false, error: error.message }); return; }
  const run = async () => {
    const localMessage=['GET_PENDING_CAPTURE','SAVE_EDITABLE_DRAFT','QUEUE_CAPTURE','SHIFT_CAPTURE'].includes(message.type)||(message.type==='SAVE_CAPTURE'&&message.background===true);
    const scope=await (localMessage?recallAccount.localScope():recallAccount.scope());
    if(message.type!=='GET_PENDING_CAPTURE'&&message.workspaceScope!==scope&&(scope!=='local'||message.workspaceScope!==undefined))throw new Error('Recall account changed. Refresh LeetCode before continuing.');
    if (message.type === 'GET_PRACTICE_CONTEXT') {
      const cachedUnits = !message.forceRefresh ? await readCachedUnits() : null;
      const fetchContext = async () => {
        const response=await recallAccount.request('/practice-context',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:problem.url,title:message.problem.title,topics:message.topics}),credentials:'omit',redirect:'error'},scope);
        const data = await readRecallResponse(response);
        if (data?.units?.length) await writeCachedUnits(data.units);
        return data;
      };
      if (cachedUnits) {
        if (Date.now() - (catalogMemory?.savedAt || 0) > 3600000) void fetchContext().catch(() => {});
        return { units: cachedUnits, cached: true };
      }
      return fetchContext();
    }
    if (message.type === 'GET_PENDING_CAPTURE') {
      const read = async key => (await chrome.storage.local.get(key))[key];
      const pKey = pendingKey(problem.url, scope);
      const [pending,draft,queue,seen,units]=await Promise.all([...[pKey,draftKey(problem.url,scope),queueKey(problem.url,scope),seenKey(problem.url,scope)].map(read),readCachedUnits()]);
      const activeSave = inFlightSaves.get(pKey);
      const effectivePending = activeSave && pending?.requestId === activeSave.requestId ? null : (pending || null);
      const busy=[effectivePending?.submissionId,draft?.submissionId,...(Array.isArray(queue)?queue:[]).flatMap(item=>[item?.eventId,item?.submissionId])].filter(Boolean);
      const seenHit = Boolean(message.submissionId && ((Array.isArray(seen) && seen.includes(message.submissionId)) || activeSave?.submissionId === message.submissionId) && !busy.includes(message.submissionId));
      return {workspaceScope:scope,pending:effectivePending,draft:draft||null,queue:Array.isArray(queue)?queue:[],...(units?{units}:{}),
        recorded:seenHit};
    }
    if (message.type === 'SAVE_CAPTURE' && message.background === true && !inFlightSaves.has(pendingKey(problem.url, scope))) {
      const payload = message.payload;
      if (!payload || payload.url !== problem.url || typeof payload.requestId !== 'string') throw new Error('Invalid recording. Refresh the LeetCode page.');
      const key = pendingKey(problem.url, scope), dKey = draftKey(problem.url, scope), qKey = queueKey(problem.url, scope);
      const previous = active.get(key) || Promise.resolve();
      let queuedResult;
      const queuedWrite = previous.catch(() => {}).then(async () => {
        await recallAccount.localScope(scope);
        const [stored, queue] = await Promise.all([
          chrome.storage.local.get(key).then(result => result[key]),
          chrome.storage.local.get(qKey).then(result => result[qKey]),
        ]);
        if (stored && JSON.stringify(stored) !== JSON.stringify(payload)) {
          throw new Error('An unfinished recording exists. Refresh the page to retry that recording first.');
        }
        await Promise.all([
          chrome.storage.local.set({ [key]: payload }),
          chrome.storage.local.remove(dKey),
        ]);
        queuedResult = { saved: true, queued: true, requestId: payload.requestId, hasQueue: Array.isArray(queue) && queue.length > 0 };
      });
      const backgroundUpload = queuedWrite.then(async () => {
        try {
          await recallAccount.assertScope(scope);
          const syncResult = await save({ payload }, problem, scope, { persisted: true });
          notifyTabCaptureResult(sender.tab?.id, payload.requestId, syncResult);
          return syncResult;
        } catch (error) {
          chrome.alarms?.create(RETRY_ALARM, { delayInMinutes: 5 });
          notifyTabCaptureResult(sender.tab?.id, payload.requestId, { saved: false, error: error.message || 'Could not confirm the save.' });
        } finally {
          if (inFlightSaves.get(key)?.promise === backgroundUpload) inFlightSaves.delete(key);
          if (active.get(key) === backgroundUpload) active.delete(key);
        }
      });
      active.set(key, backgroundUpload);
      inFlightSaves.set(key, { requestId: payload.requestId, submissionId: payload.submissionId || null, promise: backgroundUpload });
      try {
        await queuedWrite;
        return queuedResult;
      } catch (error) {
        if (inFlightSaves.get(key)?.promise === backgroundUpload) inFlightSaves.delete(key);
        if (active.get(key) === backgroundUpload) active.delete(key);
        throw error;
      }
    }
    // Serialize same-problem messages even when two LeetCode tabs save concurrently.
    const previous = active.get(pendingKey(problem.url,scope)) || Promise.resolve();
    const next = previous.catch(() => {}).then(async () => {
      await (localMessage?recallAccount.localScope(scope):recallAccount.assertScope(scope));
      if (message.type === 'SAVE_EDITABLE_DRAFT') {
        if (!message.draft || JSON.stringify(message.draft).length > 16000) throw new Error('Draft is too large.');
        await chrome.storage.local.set({[draftKey(problem.url,scope)]:message.draft}); return {kept:true};
      }
      if (['QUEUE_CAPTURE','SHIFT_CAPTURE'].includes(message.type)) {
        const key=queueKey(problem.url,scope), queue=(await chrome.storage.local.get(key))[key]||[];
        if(!Array.isArray(queue))throw new Error('Stored submission queue is invalid. Open Recall Settings to inspect saved recordings.');
        if (message.type === 'QUEUE_CAPTURE') {
          const evidence=message.evidence;
          if (!evidence || evidence.captureSource!=='accepted' || typeof evidence.eventId!=='string'||!evidence.eventId||evidence.eventId.length>100||JSON.stringify(evidence).length>16000||!Number.isFinite(Date.parse(evidence.attemptedAt))) throw new Error('Invalid submission evidence.');
          if (!queue.some(item=>item.eventId===evidence.eventId)) {if(queue.length>=100)throw new Error('Finish your queued recordings before adding more. Your existing queue is kept.');queue.push(evidence);}
        } else if(queue.length){
          const draft=draftKey(problem.url,scope);
          if((await chrome.storage.local.get(draft))[draft])throw new Error('An editable recording is already open. Save or reopen it before taking the next queued submission.');
          // Persist the next event before removing it from the queue. A tab
          // closed during panel creation must not lose the accepted evidence.
          const evidence=queue.shift();await chrome.storage.local.set({[draft]:{...evidence,url:problem.url},[key]:queue});
        }
        if (queue.length) await chrome.storage.local.set({[key]:queue}); else await chrome.storage.local.remove(key);
        return {queue};
      }
      if (['RECONCILE_CAPTURE','RELEASE_CONFLICT'].includes(message.type)) {
        const key=pendingKey(problem.url,scope),payload=(await chrome.storage.local.get(key))[key];
        if (!payload) return {status:'missing'};
        const response=await recallAccount.request('/capture/reconcile',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),credentials:'omit',redirect:'error'},scope);
        const data=await readRecallResponse(response);
        if(message.type==='RELEASE_CONFLICT'){
          if(!['conflict','removed'].includes(data.status))throw new Error('The save remains uncertain. Retry or check its status first.');
          await chrome.storage.local.set({[recallAccount.key(scope,'recall-conflict:'+payload.requestId)]:payload});
          await chrome.storage.local.remove(key);return {released:true};
        }
        if(data.status==='saved'){await chrome.storage.local.remove(key);await chrome.storage.local.remove(draftKey(problem.url,scope));await notifyPracticeChanged(chrome,scope,payload.requestId);}
        return data;
      }
      return save(message,problem,scope);
    });
    active.set(pendingKey(problem.url,scope),next);
    try { return await next; } finally { if (active.get(pendingKey(problem.url,scope)) === next) active.delete(pendingKey(problem.url,scope)); }
  };
  run().then(sendResponse, error => {
    // The payload is already persisted locally; schedule a background retry.
    chrome.alarms?.create(RETRY_ALARM,{delayInMinutes:5});
    sendResponse({ saved: false, error: error.message || 'Could not save. Try again.' });
  });
  return true;
});
