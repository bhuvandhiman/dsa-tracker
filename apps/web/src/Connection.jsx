import {useCallback,useEffect,useRef,useState} from 'react';
import {Installation} from './Onboarding.jsx';
import {importView} from '../../extension/src/import-view.js';
import './accounts.css';
import {practiceCache} from './practice-cache.js';
import SupportLink from './SupportLink.jsx';

export default function Connection({auth,extension}){
  const [status,setStatus]=useState(null),[error,setError]=useState(''),[statusError,setStatusError]=useState(''),[busy,setBusy]=useState(false),[username,setUsername]=useState(''),[showInstall,setShowInstall]=useState(false);
  const {state,request}=extension,version=useRef(0);
  const [verification,setVerification]=useState('idle');
  // Extension imports bypass the website API client. Refresh practice when
  // returning from this screen, retaining the previous snapshot while loading.
  useEffect(()=>{practiceCache.invalidate();},[]);
  const refresh=useCallback(async(shouldApply=()=>true)=>{
    const current=++version.current,result=await request('STATUS');
    if(current===version.current&&shouldApply())setStatus(result);
    return result;
  },[request]);
  useEffect(()=>{
    if(!state.detected||state.outdated||(!state.connected&&auth.config?.mode!=='local'))return;
    let active=true,timer;
    async function poll(){
      try{await refresh(()=>active);if(active)setStatusError('');}
      catch(failure){if(active)setStatusError(failure.message);}
      finally{if(active)timer=setTimeout(poll,1000);}
    }
    void poll();return()=>{active=false;clearTimeout(timer);};
  },[state.detected,state.connected,state.outdated,refresh,auth.config?.mode]);
  async function act(action){
    if(busy)return;setBusy(true);setError('');
    if(action==='CHECK_LEETCODE'){setUsername('');setVerification('checking');}
    try{const result=await request(action);if(action==='CHECK_LEETCODE'){if(!result.username)throw new Error('Could not verify LeetCode. Open LeetCode and sign in, then retry.');setUsername(result.username);setVerification('verified');}else await refresh();}
    catch(failure){if(action==='CHECK_LEETCODE')setVerification('unavailable');setError(failure.message);}finally{setBusy(false);}
  }
  const stepOneReady = state.detected && !state.outdated;
  const connected=!state.outdated&&(state.connected||auth.config?.mode==='local')&&status?.connected;
  const view=importView(connected?status.import:undefined);
  const importPercent = view.total > 0 ? Math.min(100, Math.round((view.saved / view.total) * 100)) : 0;
  const extensionBadge = state.outdated ? 'Update needed' : stepOneReady ? 'Detected' : 'Not detected';
  const accountBadge = connected ? 'Connected' : state.outdated ? 'Blocked' : state.detected ? 'Connecting' : 'Waiting';
  const importBadge = view.running ? 'Importing' : view.ready ? 'Ready' : view.complete ? 'Dates pending' : view.total > 0 ? 'Paused' : 'Not started';
  return <section className="connection-page" aria-labelledby="connect-title">
    <div className="connect-header">
      <div>
        <h1 id="connect-title">Connect LeetCode.</h1>
        <p className="page-description">Connect once to import previous solves and capture new accepted practice.</p>
      </div>
      <div className="row-actions">
        <a className="secondary-button" href="#/dashboard">Back to dashboard</a>
      </div>
    </div>

    <div className="connect-status-strip" aria-label="Connection readiness summary">
      <div className={`connect-status-pill ${stepOneReady ? 'is-ready' : 'is-pending'}`}>
        <span className="connect-status-index">01</span>
        <div>
          <strong>Extension</strong>
          <span>{extensionBadge}</span>
        </div>
      </div>
      <div className={`connect-status-pill ${connected ? 'is-ready' : 'is-pending'}`}>
        <span className="connect-status-index">02</span>
        <div>
          <strong>Recall account</strong>
          <span>{accountBadge}</span>
        </div>
      </div>
      <div className={`connect-status-pill ${view.ready ? 'is-ready' : view.running ? 'is-active' : 'is-pending'}`}>
        <span className="connect-status-index">03</span>
        <div>
          <strong>LeetCode sync</strong>
          <span>{view.total > 0 ? `${view.saved}/${view.total} · ${importBadge}` : importBadge}</span>
        </div>
      </div>
    </div>

    <ol className="connection-steps">
      <li className={`connect-step-card ${stepOneReady ? 'is-done' : ''} ${showInstall ? 'is-expanded' : ''}`}>
        <div className="connect-step-head">
          <span className={`connection-check ${stepOneReady?'is-complete':''}`} aria-hidden="true">{stepOneReady?'✓':'01'}</span>
          <div>
            <div className="connect-step-title-row">
              <h2>Install extension</h2>
              <span className={`connect-badge ${stepOneReady ? 'is-ready' : 'is-pending'}`}>{extensionBadge}</span>
            </div>
            <p>{state.outdated?'Update Recall to import here. Replace its files, reload it in Chrome Extensions, then refresh this tab.':state.detected?'Recall is active in this browser profile.':'Use desktop Chrome in the same profile as your LeetCode account. You can finish this later on your computer.'}</p>
          </div>
        </div>
        {(!state.detected||state.outdated)&&<div className="connect-step-actions"><div className="row-actions"><button className="secondary-button" type="button" aria-expanded={showInstall} aria-controls="connection-installation" onClick={()=>setShowInstall(value=>!value)}>{showInstall ? 'Hide install steps' : 'Installation steps'}</button><button className="secondary-button" type="button" onClick={()=>window.location.reload()}>Refresh connection</button></div>
        {showInstall&&<div id="connection-installation" className="connection-installation" role="region" aria-label="Extension installation instructions"><Installation auth={auth} embedded /></div>}</div>}
      </li>

      <li className={`connect-step-card ${connected ? 'is-done' : ''}`}>
        <div className="connect-step-head">
          <span className={`connection-check ${connected?'is-complete':''}`} aria-hidden="true">{connected?'✓':'02'}</span>
          <div>
            <div className="connect-step-title-row">
              <h2>Connect Recall account</h2>
              <span className={`connect-badge ${connected ? 'is-ready' : 'is-pending'}`}>{accountBadge}</span>
            </div>
            <p>{connected?'Connected. Your practice will sync to this workspace.':state.outdated?'Update the extension above to continue.':state.detected?'Connecting your website login…':'Your website login connects automatically after installation and a page refresh.'}</p>
            {state.error&&<p className="account-error" role="alert">{state.error}</p>}
            {state.detected&&!connected&&<div className="row-actions"><button className="secondary-button" type="button" onClick={()=>window.location.reload()}>Retry connection</button></div>}
          </div>
        </div>
      </li>

      <li className={`connect-step-card connect-step-sync ${view.ready ? 'is-done' : view.running ? 'is-active' : ''}`}>
        <div className="connect-sync-top">
          <div className="connect-step-head">
            <span className={`connection-check ${view.ready?'is-complete':''}`} aria-hidden="true">{view.ready?'✓':'03'}</span>
            <div>
              <div className="connect-step-title-row">
                <h2>{view.ready?'Your patterns are ready':'Bring your previous solves'}</h2>
                <span className={`connect-badge ${view.ready ? 'is-ready' : view.running ? 'is-active' : 'is-pending'}`}>{importBadge}</span>
              </div>
              <p>Keep a signed-in LeetCode tab open in this Chrome profile, then start or resume your import right here.</p>
            </div>
          </div>
          <div className="row-actions connect-verify-actions">
            <a className="secondary-button" href="https://leetcode.com/problemset/" target="_blank" rel="noopener noreferrer">Open LeetCode</a>
            <button className="secondary-button" type="button" disabled={!connected||busy||view.running} onClick={()=>act('CHECK_LEETCODE')}>Check LeetCode account</button>
          </div>
        </div>

        {connected&&verification!=='idle'&&<p className={`connect-verify-status ${verification === 'verified' ? 'is-verified' : verification === 'unavailable' ? 'is-unavailable' : ''}`} role="status">{verification==='checking'?'Checking your LeetCode account…':verification==='unavailable'?'LeetCode could not be verified. Sign in on LeetCode and retry.':`LeetCode verified as ${username}.`}</p>}

        <div className="connect-sync-panel">
          <div className="connect-sync-header" role="status" aria-live="polite">
            <div className="connection-import-status">
              <p className="connect-sync-summary">{view.summary}</p>
              {view.phaseText&&<p className="connect-sync-phase">{view.phaseText}</p>}
            </div>
            {view.total>0&&<div className="connect-progress-meta"><strong>{importPercent}%</strong><span>{view.saved} / {view.total} saved</span></div>}
          </div>
          {view.total>0&&<progress className="connect-progress-bar" aria-label="Accepted problems saved" value={view.saved} max={view.total} />}
          {(error||statusError||view.error)&&<p className="account-error" role="alert">{error||statusError||view.error}</p>}
          <div className="connect-sync-actions">
            <div className="row-actions">
              <button className={view.ready?'secondary-button':'primary-button'} type="button" disabled={!connected||busy||view.running} onClick={()=>act('START_IMPORT')}>{busy?'Please wait…':view.actionLabel}</button>
              {view.running&&<button className="secondary-button" type="button" disabled={busy||view.pausing} onClick={()=>act('PAUSE_IMPORT')}>{view.pausing?'Pausing…':'Pause import'}</button>}
              {view.complete&&<a className="primary-button" href="#/dashboard">Open dashboard</a>}
            </div>
            <p className="data-note">Progress is saved as problems import. Unknown dates count toward experience and coverage, not dated retention.</p>
          </div>
        </div>
      </li>
    </ol>

    <div className="connect-footer-actions">
      <SupportLink className="secondary-button">Need help with installation or import?</SupportLink>
      <a className="inline-link" href="#/dashboard">{view.ready?'Return to dashboard':'Continue to my workspace; set up later'}</a>
    </div>
  </section>;
}
