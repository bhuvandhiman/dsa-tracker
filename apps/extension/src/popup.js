import { api, connection } from './account-page.js';
import { recallRuntime } from './runtime-config.js';

const worker = document.querySelector('#worker');
const problem = document.querySelector('#problem');
const refresh = document.querySelector('#refresh');
const record = document.querySelector('#record');
const settings = document.querySelector('#settings');
const launchStatus = document.querySelector('#launch-status');
const accountBanner = document.querySelector('#recall-account');
const trackerSummary = document.querySelector('#tracker-summary');
const trackerProfile = document.querySelector('#tracker-profile');
const trackerGoalText = document.querySelector('#tracker-goal-text');
const trackerFill = document.querySelector('#tracker-fill');
const trackerActive = document.querySelector('#tracker-active');
const trackerFocusCount = document.querySelector('#tracker-focus-count');
const tabButtons = [...(document.querySelectorAll?.('.tab-btn') || [])];
const viewFocus = document.querySelector('#view-focus');
const viewPatterns = document.querySelector('#view-patterns');
const patternsCount = document.querySelector('#patterns-count');
const patternSearch = document.querySelector('#pattern-search');
const allPatternsList = document.querySelector('#all-patterns-list');
const problemTitle = document.querySelector('#problem-title');
const problemHistory = document.querySelector('#problem-history');
const problemDiff = document.querySelector('#problem-difficulty');
const problemMeta = document.querySelector('#problem-meta');
const problemPattern = document.querySelector('#problem-pattern');
const problemTags = document.querySelector('#problem-tags');
const openLeetcode = document.querySelector('#open-leetcode');
const queueProfile = document.querySelector('#queue-profile');
const queueList = document.querySelector('#queue-list');
const diagSummary = document.querySelector('#diag-summary');

const POPUP_CACHE_KEY = 'recall-sidepanel-cache';
const CATALOG_CACHE_KEY = 'recall-catalog-units';
const LEETCODE_ACCOUNT_KEY = 'recall-leetcode-account';
const RETENTION_FRESH_MS = 15000;

let checking = false;
let opening = false;
let currentProblem = null;
let recallReady = false;
let latestRetention = null;
let lastRetentionAt = 0;
let lastReadyAt = 0;
let lastAutoUrl = null;
let lastAutoAt = 0;
let activeTab = 'focus';
let tabRefreshTimer = null;
let activeScope = null;
let cachedSnapshot = null;

async function readLocalCache(key) {
  try {
    return (await chrome.storage?.local?.get?.(key))?.[key] || null;
  } catch { return null; }
}

async function writeLocalCache(key, value) {
  try { await chrome.storage?.local?.set?.({ [key]: value }); } catch { /* Non-fatal cache write. */ }
}

function formatSlug(slug) {
  return String(slug || '').split('-').filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
}

function relativePracticeAge(isoDate) {
  const ts = Date.parse(isoDate || '');
  if (!Number.isFinite(ts)) return '';
  const days = Math.max(0, Math.floor((Date.now() - ts) / 86400000));
  if (days === 0) return 'Solved today';
  if (days === 1) return 'Solved 1d ago';
  if (days < 30) return `Solved ${days}d ago`;
  return `Solved ${Math.floor(days / 30)}mo ago`;
}

function switchTab(nextTab) {
  activeTab = nextTab === 'patterns' ? 'patterns' : 'focus';
  for (const button of tabButtons) {
    button.setAttribute('aria-selected', String(button.dataset.tab === activeTab));
  }
  if (viewFocus) viewFocus.hidden = activeTab !== 'focus';
  if (viewPatterns) viewPatterns.hidden = activeTab !== 'patterns';
}

function buildPatternRow(cat, rankNumber, goalCategory) {
  const link = document.createElement('a');
  link.className = 'queue-item';
  link.href = `${recallRuntime.websiteOrigin}/#/patterns/${encodeURIComponent(cat.slug)}`;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';

  const top = document.createElement('div');
  top.className = 'queue-row-top';
  const rank = document.createElement('span');
  rank.className = 'queue-rank';
  rank.textContent = String(rankNumber).padStart(2, '0');
  const name = document.createElement('span');
  name.className = 'queue-name';
  name.textContent = cat.name;
  const pct = document.createElement('span');
  pct.className = 'queue-pct';
  const strength = Math.max(0, Math.min(100, Math.round(cat.summary?.displayStrength || 0)));
  pct.textContent = `${strength}%`;
  top.append(rank, name, pct);

  const bar = document.createElement('div');
  bar.className = 'queue-bar';
  const exp = Math.max(0, Math.min(100, cat.summary?.strengthComponents?.experience || 0));
  const rec = Math.max(0, Math.min(100 - exp, cat.summary?.strengthComponents?.recentPractice || 0));
  if (exp > 0) {
    const expEl = document.createElement('span');
    expEl.className = 'queue-bar-exp';
    expEl.style.width = `${exp}%`;
    bar.append(expEl);
  }
  if (rec > 0) {
    const recEl = document.createElement('span');
    recEl.className = 'queue-bar-rec';
    recEl.style.width = `${rec}%`;
    bar.append(recEl);
  }

  const foot = document.createElement('div');
  foot.className = 'queue-row-foot';
  const focusChild = cat.children?.find(child => child.slug === cat.attention);
  const sub = document.createElement('span');
  sub.className = 'queue-sub';
  sub.textContent = focusChild ? `Focus: ${focusChild.name}` : (cat.summary?.reason || '');
  foot.append(sub);
  if (goalCategory?.target) {
    const goal = document.createElement('span');
    goal.className = 'queue-goal';
    goal.textContent = `${goalCategory.credited ?? 0}/${goalCategory.target}`;
    foot.append(goal);
  }

  link.append(top, bar, foot);
  return link;
}

function renderTrackerOverview(retention) {
  if (!trackerSummary) return;
  const categories = Array.isArray(retention?.categories) ? retention.categories.filter(cat => cat.slug !== 'other') : [];
  if (!categories.length) {
    trackerSummary.hidden = true;
    return;
  }
  const goal = retention?.goal;
  const activeCount = categories.filter(cat => (cat.summary?.distinctSolved || 0) > 0).length;
  const fadingCount = categories.filter(cat => Number.isFinite(cat.priority) && (cat.summary?.displayStrength || 0) < 55).length;
  const coverage = goal?.configured ? Math.max(0, Math.min(100, Math.round(goal.coverage || 0))) : Math.round((activeCount / categories.length) * 100);
  if (trackerProfile) trackerProfile.textContent = goal?.configured ? (goal.profile === 'deep' ? 'Deep' : 'Interview') : 'Tracker';
  if (trackerGoalText) trackerGoalText.textContent = goal?.configured ? `${goal.credited ?? 0}/${goal.target ?? 0} solves (${coverage}%)` : `${activeCount}/${categories.length} patterns`;
  if (trackerFill) trackerFill.style.width = `${coverage}%`;
  if (trackerActive) trackerActive.textContent = `${activeCount}/${categories.length} active`;
  if (trackerFocusCount) trackerFocusCount.textContent = fadingCount ? `${fadingCount} below 55%` : 'All above 55%';
  trackerSummary.hidden = false;
}

function renderQuestionDetails(item, { matchInfo = null, historyStatus = null } = {}) {
  if (!problemTitle) return;
  if (!item) {
    problemTitle.hidden = true;
    problemTitle.textContent = '';
    if (problemHistory) problemHistory.hidden = true;
    if (problemDiff) problemDiff.hidden = true;
    if (problemMeta) problemMeta.hidden = true;
    if (problemPattern) problemPattern.hidden = true;
    if (problemTags) problemTags.hidden = true;
    if (openLeetcode) openLeetcode.hidden = false;
    return;
  }
  problemTitle.hidden = false;
  problemTitle.textContent = item.title || formatSlug(item.problemId);
  if (openLeetcode) openLeetcode.hidden = true;
  if (problemHistory) {
    if (historyStatus) {
      problemHistory.dataset.status = historyStatus.kind;
      problemHistory.textContent = historyStatus.label;
      problemHistory.hidden = false;
    } else {
      problemHistory.hidden = true;
    }
  }
  if (problemDiff) {
    if (item.difficulty) {
      problemDiff.dataset.difficulty = item.difficulty;
      problemDiff.textContent = item.difficulty;
      problemDiff.hidden = false;
    } else {
      problemDiff.hidden = true;
    }
  }
  const hasTopics = Array.isArray(item.topics) && item.topics.length > 0;
  if (problemTags) {
    problemTags.replaceChildren();
    if (hasTopics) {
      for (const topic of item.topics) {
        const chip = document.createElement('span');
        chip.className = 'topic-tag';
        chip.textContent = topic;
        problemTags.append(chip);
      }
      problemTags.hidden = false;
    } else {
      problemTags.hidden = true;
    }
  }
  if (problemPattern) {
    if (matchInfo) {
      problemPattern.textContent = matchInfo;
      problemPattern.hidden = false;
    } else {
      problemPattern.hidden = true;
    }
  }
  if (problemMeta) problemMeta.hidden = !hasTopics && !matchInfo;
}

function renderAllPatterns(retention) {
  if (!allPatternsList) return;
  allPatternsList.replaceChildren();
  const categories = Array.isArray(retention?.categories) ? retention.categories.filter(cat => cat.slug !== 'other') : [];
  if (patternsCount) patternsCount.textContent = categories.length ? String(categories.length) : '';
  const term = String(patternSearch?.value || '').trim().toLowerCase();
  const goalBySlug = new Map((retention?.goal?.categories || []).map(item => [item.slug, item]));
  const matches = term
    ? categories.filter(cat => cat.name.toLowerCase().includes(term) || cat.children?.some(child => child.name.toLowerCase().includes(term)))
    : categories;
  if (!matches.length) {
    const empty = document.createElement('p');
    empty.className = 'queue-empty';
    empty.textContent = categories.length ? 'No matching patterns.' : 'Connect Recall to browse patterns.';
    allPatternsList.append(empty);
    return;
  }
  categories.forEach((cat, idx) => {
    if (!matches.includes(cat)) return;
    allPatternsList.append(buildPatternRow(cat, idx + 1, goalBySlug.get(cat.slug)));
  });
}

function renderQueue(retention, connected) {
  if (!queueList) return;
  queueList.replaceChildren();
  if (queueProfile) {
    const profile = retention?.goal?.configured ? retention.goal.profile : '';
    queueProfile.textContent = profile === 'deep' ? 'Deep' : profile === 'interview' ? 'Interview' : '';
    queueProfile.hidden = !profile;
  }
  const categories = Array.isArray(retention?.categories)
    ? retention.categories.filter(cat => cat.slug !== 'other').slice(0, 4)
    : [];
  if (!categories.length) {
    const empty = document.createElement('p');
    empty.className = 'queue-empty';
    empty.textContent = connected
      ? 'Import or record solves to rank your pattern queue.'
      : 'Connect Recall to see your priority patterns.';
    queueList.append(empty);
    return;
  }
  const goalBySlug = new Map((retention?.goal?.categories || []).map(item => [item.slug, item]));
  categories.forEach((cat, index) => {
    queueList.append(buildPatternRow(cat, index + 1, goalBySlug.get(cat.slug)));
  });
}

async function readProblem() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) throw new Error('Open a LeetCode problem tab first.');
  const response = await chrome.tabs.sendMessage(tab.id, { type: 'GET_CURRENT_PROBLEM' });
  if (response?.status !== 'content-script-ready') throw new Error('Unexpected reply. Reload the extension and refresh this page.');
  if (response.problem === null) return null;
  const identity = DsaAdapters.map((adapter) => adapter.getProblem(response.problem?.url)).find(Boolean);
  if (!identity || identity.platform !== response.problem.platform || identity.problemId !== response.problem.problemId) {
    throw new Error('Unexpected reply. Reload the extension and refresh this page.');
  }
  return {
    ...identity,
    title: typeof response.problem.title === 'string' ? response.problem.title : undefined,
    difficulty: typeof response.problem.difficulty === 'string' ? response.problem.difficulty : undefined,
    topics: Array.isArray(response.problem.topics) ? response.problem.topics.filter(t => typeof t === 'string') : undefined,
  };
}

async function syncTrackerPanels(problemItem, scopeValue, { force = false } = {}) {
  const slug = problemItem?.problemId;
  const needRetention = Boolean(queueList || trackerSummary) && (force || !latestRetention || Date.now() - lastRetentionAt > RETENTION_FRESH_MS);
  const cachedProblem = slug ? cachedSnapshot?.problems?.[slug] : null;
  const needProblemRefresh = Boolean(problemItem && (force || !cachedProblem || Date.now() - Number(cachedProblem.savedAt || 0) > RETENTION_FRESH_MS));
  if (!needRetention && !needProblemRefresh) return;
  const [retData, ctxData, libData] = await Promise.all([
    needRetention ? api('/retention').catch(() => null) : Promise.resolve(null),
    needProblemRefresh && problemItem && problemPattern
      ? api('/practice-context', {
          method: 'POST',
          body: { url: problemItem.url, title: problemItem.title || slug, topics: problemItem.topics || [] },
        }).catch(() => null)
      : Promise.resolve(null),
    needProblemRefresh && problemItem && problemHistory && /^[a-z0-9-]+$/.test(slug || '')
      ? api(`/pattern-problems?q=${encodeURIComponent(slug)}&limit=5`).catch(() => null)
      : Promise.resolve(null),
  ]);
  if (retData) lastRetentionAt = Date.now();
  if (ctxData?.units?.length) {
    void writeLocalCache(CATALOG_CACHE_KEY, { units: ctxData.units, savedAt: Date.now() });
  }
  const retention = retData || latestRetention;
  if (retention) {
    latestRetention = retention;
    renderTrackerOverview(retention);
    renderQueue(retention, true);
    renderAllPatterns(retention);
  }
  if (problemItem && (ctxData || libData)) {
    const unit = ctxData?.units?.find(item => item.slug === ctxData.practiceUnit);
    let matchInfo = null;
    if (unit && unit.slug !== 'other') {
      const cat = retention?.categories?.find(item => item.slug === unit.category);
      const pct = Number.isFinite(cat?.summary?.displayStrength) ? ` · ${Math.round(cat.summary.displayStrength)}%` : '';
      matchInfo = `${unit.categoryName} · ${unit.name}${pct}`;
    }
    const match = libData?.problems?.find(row => row.externalId === slug);
    let historyStatus = null;
    if (match?.practiced) historyStatus = { kind: 'practiced', label: relativePracticeAge(match.lastPracticedAt) || 'Practiced' };
    else if (match?.historical) historyStatus = { kind: 'imported', label: 'Imported solve' };
    else if (libData?.problems) historyStatus = { kind: 'new', label: 'New to Recall' };
    renderQuestionDetails(problemItem, { matchInfo, historyStatus });

    const nextProblems = { ...(cachedSnapshot?.problems || {}) };
    nextProblems[slug] = { matchInfo, historyStatus, savedAt: Date.now() };
    const keys = Object.keys(nextProblems);
    if (keys.length > 20) delete nextProblems[keys[0]];
    cachedSnapshot = { scope: scopeValue, retention, problems: nextProblems, savedAt: Date.now() };
    void writeLocalCache(POPUP_CACHE_KEY, cachedSnapshot);
  } else if (retention) {
    cachedSnapshot = { ...(cachedSnapshot || {}), scope: scopeValue, retention, savedAt: Date.now() };
    void writeLocalCache(POPUP_CACHE_KEY, cachedSnapshot);
  }
}

async function checkExtension({ force = false } = {}) {
  if (checking || opening) return;
  checking = true;
  refresh.disabled = true;
  record.disabled = true;
  currentProblem = null;
  recallReady = false;
  launchStatus.textContent = '';
  worker.textContent = 'Checking extension…';
  problem.textContent = 'Checking this tab…';
  renderQuestionDetails(null);
  if (openLeetcode) openLeetcode.hidden = true;
  if (diagSummary) diagSummary.textContent = 'Checking status…';

  // Render cached tracker snapshot immediately so reopening the Side Panel never blinks empty.
  if (!cachedSnapshot && (queueList || trackerSummary)) {
    cachedSnapshot = await readLocalCache(POPUP_CACHE_KEY);
    if (cachedSnapshot?.retention) {
      latestRetention = cachedSnapshot.retention;
      renderTrackerOverview(cachedSnapshot.retention);
      renderQueue(cachedSnapshot.retention, true);
      renderAllPatterns(cachedSnapshot.retention);
    }
  }

  const apiStatus = document.querySelector('#api');
  const accountStatus = document.querySelector('#account');
  if (accountStatus) {
    const cachedAccount = await readLocalCache(LEETCODE_ACCOUNT_KEY);
    if (cachedAccount?.username && Date.now() - Number(cachedAccount.savedAt || 0) < 300000 && !force) {
      accountStatus.textContent = 'LeetCode signed in as ' + cachedAccount.username;
    } else {
      accountStatus.textContent = cachedAccount?.username ? 'LeetCode signed in as ' + cachedAccount.username : 'Checking LeetCode sign-in…';
      chrome.tabs.query({ url: 'https://leetcode.com/*' }).then(async tabs => {
        const tab = tabs.find(item => item.active) || tabs[0]; if (!tab) throw new Error('Open a signed-in LeetCode tab.');
        const data = await chrome.tabs.sendMessage(tab.id, { type: 'GET_ACCOUNT_STATUS' });
        if (!data?.username) throw new Error(data?.error || 'Refresh LeetCode after reloading Recall.');
        accountStatus.textContent = 'LeetCode signed in as ' + data.username;
        void writeLocalCache(LEETCODE_ACCOUNT_KEY, { username: data.username, savedAt: Date.now() });
      }).catch(error => { if (!cachedAccount?.username) accountStatus.textContent = error.message; });
    }
  }
  const readiness = apiStatus ? (async () => {
    if (!force && recallReady && Date.now() - lastReadyAt < RETENTION_FRESH_MS) {
      apiStatus.textContent = 'Recall is ready to save your practice.';
      return;
    }
    apiStatus.textContent = recallRuntime.apiOrigin.startsWith('https:') ? 'Checking Recall connection…' : 'Checking local API and database…';
    await connection().then(async accountState => {
      activeScope = accountState?.scope || null;
      if (cachedSnapshot?.scope && activeScope && cachedSnapshot.scope !== activeScope) {
        cachedSnapshot = null;
        latestRetention = null;
        lastRetentionAt = 0;
      }
      const data = await api('/ready');
      if (data?.status !== 'ready') throw new Error('Database is not ready.');
      recallReady = true;
      lastReadyAt = Date.now();
      apiStatus.textContent = 'Recall is ready to save your practice.';
    }).catch(error => { recallReady = false; lastReadyAt = 0; apiStatus.textContent = error.message; });
  })() : Promise.resolve();
  try {
    const response = await chrome.runtime.sendMessage({ type: 'PING' });
    worker.textContent = response?.status === 'worker-ready' ? `Extension loaded · v${response.version}` : 'Service worker did not respond as expected.';
  } catch {
    worker.textContent = 'Could not reach the service worker. Reload the extension.';
  }
  try {
    currentProblem = await readProblem();
    problem.textContent = currentProblem ? currentProblem.problemId : 'Content script ready. Open a LeetCode problem to identify it.';
    const cachedProblem = currentProblem && cachedSnapshot?.problems?.[currentProblem.problemId];
    renderQuestionDetails(currentProblem, cachedProblem || {});
  } catch (error) {
    problem.textContent = error.message.startsWith('Unexpected reply') ? error.message : 'Open a problem on leetcode.com, then refresh that page if the extension was just loaded.';
  } finally {
    await readiness;
    if (accountBanner) accountBanner.hidden = recallReady;
    if (diagSummary) diagSummary.textContent = recallReady ? 'System: Ready' : 'System: Action needed';

    checking = false;
    refresh.disabled = false;
    record.disabled = !currentProblem || !recallReady;

    if (recallReady && (queueList || trackerSummary || (currentProblem && (problemPattern || problemHistory)))) {
      void syncTrackerPanels(currentProblem, activeScope, { force });
    } else if (!recallReady && !latestRetention) {
      renderTrackerOverview(null);
      renderQueue(null, false);
      renderAllPatterns(null);
    }
  }
}

async function openRecorder() {
  if (checking || opening || !currentProblem || !recallReady) return;
  opening = true;
  record.disabled = true;
  refresh.disabled = true;
  launchStatus.textContent = 'Opening recording panel…';
  try {
    // Recheck workspace readiness and live SPA problem in parallel before opening.
    const [, latestProblem] = await Promise.all([api('/ready'), readProblem()]);
    currentProblem = latestProblem;
    if (!currentProblem) throw new Error('Open a LeetCode problem, then check again.');
    problem.textContent = currentProblem.problemId;
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const result = await chrome.tabs.sendMessage(tab.id, { type: 'SHOW_RECORDER' });
    if (!result?.opened) throw new Error(result?.error || 'Panel unavailable');
    window.close();
  } catch (error) {
    currentProblem = null;
    launchStatus.textContent = error.message || 'Could not open the panel. Return to the LeetCode problem and click Check again.';
  } finally {
    opening = false;
    refresh.disabled = false;
    record.disabled = !currentProblem || !recallReady;
  }
}

for (const button of tabButtons) {
  button.addEventListener('click', () => switchTab(button.dataset.tab));
}
patternSearch?.addEventListener('input', () => renderAllPatterns(latestRetention));
refresh.addEventListener('click', () => checkExtension({ force: true }));
record.addEventListener('click', openRecorder);
settings.addEventListener('click', async () => {
  settings.disabled = true;
  try {
    const url = chrome.runtime.getURL('setup.html'), tabs = await chrome.tabs.query({});
    const existing = tabs.find(tab => tab.url?.split('#')[0] === url);
    if (existing) await chrome.tabs.update(existing.id, { active: true });
    else await chrome.tabs.create({ url });
    window.close();
  } catch {
    launchStatus.textContent = 'Could not open import controls. Reload Recall and try again.';
  } finally {
    settings.disabled = false;
  }
});

// Keep the open Chrome Side Panel synced when switching tabs or navigating on LeetCode.
function scheduleTabRefresh(tabUrl = null) {
  if (tabRefreshTimer) clearTimeout(tabRefreshTimer);
  tabRefreshTimer = setTimeout(() => {
    tabRefreshTimer = null;
    if (tabUrl && tabUrl === lastAutoUrl && Date.now() - lastAutoAt < 2500) return;
    lastAutoUrl = tabUrl;
    lastAutoAt = Date.now();
    void checkExtension();
  }, 180);
}
chrome.tabs?.onActivated?.addListener?.(() => scheduleTabRefresh());
chrome.tabs?.onUpdated?.addListener?.((_tabId, info, tab) => {
  if (tab?.active && (info?.status === 'complete' || info?.url)) scheduleTabRefresh(tab?.url || info?.url || null);
});

checkExtension();
