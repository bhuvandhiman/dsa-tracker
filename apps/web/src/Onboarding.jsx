import { useRef,useState } from 'react';
import { useWorkspaceRequest } from './workspace-context.js';
import { installationLink } from './installation-model.js';
import { accountDestination, onboardingStep } from './auth-navigation.js';
import { practiceCache } from './practice-cache.js';
import './accounts.css';
import ProfileForm from './ProfileForm.jsx';
import SupportLink from './SupportLink.jsx';

export function Installation({auth,embedded=false}){
  const config=auth.config?.installation||{},store=installationLink(config.storeUrl,{store:true}),video=installationLink(config.videoUrl),download=installationLink(config.downloadUrl)||'/downloads/recall-extension.zip';
  const steps=store?[['Add Recall to Chrome','Open Chrome Web Store and click Add to Chrome.'],['Return to Recall','Refresh this tab to connect your workspace login.']]:[['Download & unzip','Extract into a permanent folder.'],['Extensions page','Open chrome://extensions & Developer mode.'],['Load unpacked','Pick the extracted folder with manifest.json.'],['Refresh this tab','Reload Recall to connect your login.']];
  const ctaProps=store?{target:'_blank',rel:'noopener noreferrer'}:{download:'recall-extension.zip'};
  if(embedded){
    return <section className="installation-page installation-embedded" aria-labelledby="install-title">
      <div className="installation-heading">
        <div>
          <h2 id="install-title">{store?'Add Recall to Chrome':'Chrome unpacked steps'}</h2>
          <p className="page-description">Same Chrome profile as LeetCode.</p>
        </div>
        <div className="row-actions">
          <a className="primary-button" href={store||download} {...ctaProps}>{store?'Add to Chrome':'Download extension'}</a>
          <a className="secondary-button" href="#/install-extension" target="_blank" rel="noopener noreferrer">Full guide</a>
          <SupportLink className="secondary-button">Need help?</SupportLink>
        </div>
      </div>
      <div className={`installation-body ${video?'':'installation-without-video'}`}>
        {video&&<div className="installation-video"><video controls preload="metadata" src={video}><a href={video}>Watch walkthrough</a></video></div>}
        <div className="installation-instructions">
          <ol>{steps.map(([title,description],index)=><li key={title}><span className="inst-step-num">{String(index+1).padStart(2,'0')}</span><div><h3>{title}</h3><p>{description}</p></div></li>)}</ol>
          <p className="installation-note">{store?'Chrome updates automatically.':'Keep the extracted folder; replace files and click Reload in Chrome to update.'}</p>
        </div>
      </div>
    </section>;
  }
  return <section className="installation-page installation-standalone" aria-labelledby="install-title">
    <div className="inst-hero">
      <div className="inst-hero-inner">
        <div className="inst-hero-copy">
          <span className="inst-stage-tag">Desktop Chrome · Same profile as LeetCode</span>
          <h1 id="install-title">Bring Recall to Chrome.</h1>
          <p className="inst-lead">Capture accepted LeetCode solves right from Chrome.</p>
          <div className="inst-hero-actions">
            <a className="primary-button inst-hero-cta" href={store||download} {...ctaProps}>{store?'Add to Chrome':'Download extension'}</a>
            <a className="secondary-button" href="#/connect">Check connection</a>
            <a className="secondary-button" href={auth.user?'#/dashboard':'#/signup'}>{auth.user?'Dashboard':'Create account'}</a>
          </div>
        </div>
        <aside className="inst-bridge-card" aria-label="How the extension connects LeetCode to Recall">
          <div className="inst-bridge-head">
            <span className="inst-bridge-dot" aria-hidden="true" />
            <strong>How the bridge works</strong>
          </div>
          <ol className="inst-bridge-flow">
            <li>
              <span className="inst-flow-idx">01</span>
              <div><strong>LeetCode tab</strong><span>Detects a fresh Accepted verdict</span></div>
            </li>
            <li>
              <span className="inst-flow-idx">02</span>
              <div><strong>Recall extension</strong><span>You choose pattern, approach &amp; notes</span></div>
            </li>
            <li>
              <span className="inst-flow-idx">03</span>
              <div><strong>Practice queue</strong><span>Updates coverage &amp; strength</span></div>
            </li>
          </ol>
          <p className="inst-bridge-foot">Source code stays on LeetCode · Opens only after Accepted</p>
        </aside>
      </div>
    </div>
    <div className="inst-body-band">
      <div className={`installation-body ${video?'':'installation-without-video'}`}>
        {video&&<div className="installation-video"><video controls preload="metadata" src={video}><a href={video}>Watch walkthrough</a></video></div>}
        <div className="installation-instructions">
          <div className="inst-section-head">
            <h2>{store?'Two steps to connect':'Four steps to load unpacked'}</h2>
            <p>Works in desktop Chrome and Chromium browsers.</p>
          </div>
          <ol className="inst-steps-grid">{steps.map(([title,description],index)=><li key={title} className="inst-step-card"><span className="inst-step-num">{String(index+1).padStart(2,'0')}</span><div><h3>{title}</h3><p>{description}</p></div></li>)}</ol>
          <p className="installation-note">{store?'Chrome updates the extension automatically.':'Keep the extracted folder. To update, replace files and click Reload in Chrome Extensions.'} Refresh Recall and LeetCode after updates.</p>
        </div>
      </div>
      <div className="installation-footer">
        <div>
          <h3>Ready to sync?</h3>
          <p>Check connection status and import past LeetCode solves.</p>
        </div>
        <div className="row-actions">
          <a className="primary-button" href="#/connect">Check connection</a>
          <a className="secondary-button" href={auth.user?'#/dashboard':'#/signup'}>{auth.user?'Set up later':'Create account'}</a>
          <SupportLink className="secondary-button">Need help?</SupportLink>
        </div>
      </div>
    </div>
  </section>;
}

const STEP_LIST=[['profile','Profile'],['goal','Practice goal'],['extension','Extension']];
const MODES=[['interview','Interview focused','Prioritizes interview patterns and recent recall.','Interview'],['deep','Deep understanding','Balanced coverage across all patterns and difficulties.','Foundation']];
const TARGETS=[300,500,1000];
function navigateToHash(destination){window.location.hash=destination;}

export default function Onboarding({auth,extension}){
  const request=useWorkspaceRequest();
  const [step,setStep]=useState(()=>onboardingStep(auth.user,auth.setup));
  const heading=useRef(null);
  const [profile,setProfile]=useState(auth.setup?.goal?.profile||'interview'),[target,setTarget]=useState(auth.setup?.goal?.target||300),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const state=extension.state,connected=state.detected&&!state.outdated&&state.connected;
  const profileOnly=auth.setup?.goal?.configured&&auth.setup?.completed!==false;
  const activeStepIndex=STEP_LIST.findIndex(([key])=>key===step);
  function showStep(next){setError('');setStep(next);requestAnimationFrame(()=>{heading.current?.focus({preventScroll:true});window.scrollTo(0,0);});}
  async function saveProfile(name){
    const {user}=await request('/account/profile',{method:'PUT',body:JSON.stringify({name})});
    auth.applyProfile(user);
    if(profileOnly)navigateToHash(accountDestination({...auth.setup,profileConfigured:true}));
    else showStep('goal');
  }
  async function saveGoal(){
    setBusy(true);setError('');
    try{const setup=await request('/setup',{method:'PUT',body:JSON.stringify({profile,target,completed:false})});auth.applySetup?.(setup);showStep('extension');}
    catch(e){setError(e.message);}finally{setBusy(false);}
  }
  async function finish(skip=false){
    if(busy||!skip&&!connected)return;
    setBusy(true);setError('');
    try{
      const setup=await request('/setup',{method:'PUT',body:JSON.stringify({completed:true,extensionAcknowledged:!skip&&connected})});
      auth.applySetup?.(setup);practiceCache.clear();
      const destination=accountDestination(setup);
      navigateToHash(skip?destination:'/connect');
    }catch(e){setError(e.message);}finally{setBusy(false);}
  }
  return <section className={`goal-onboarding ${step==='extension'?'setup-extension':''}`} aria-labelledby="setup-title">
    {(!profileOnly||step!=='profile')&&<ol className="profile-setup-steps" aria-label="Your setup">{STEP_LIST.map(([key,label],index)=>{
      const done=index<activeStepIndex;
      const content=<><span>{done?'✓':String(index+1).padStart(2,'0')}</span>{label}</>;
      return <li key={key} className={done?'is-done':''} aria-current={step===key?'step':undefined}>{done?<button type="button" className="setup-stepper-btn" disabled={busy} onClick={()=>showStep(key)}>{content}</button>:content}</li>;
    })}</ol>}
    <div className="setup-card">
      {step==='profile'?<>
        <div className="setup-card-head">
          <div>
            {!profileOnly&&<span className="setup-step-tag">Step 1 of 3</span>}
            <h1 id="setup-title" ref={heading} tabIndex={-1}>Set your display name.</h1>
          </div>
          <p className="page-description">Personalize your workspace identity.</p>
        </div>
        <ProfileForm user={auth.user} onSave={saveProfile} submitLabel={profileOnly?'Open workspace':'Continue to goal'} />
      </>:step==='goal'?<>
        <div className="setup-card-head">
          <div>
            <span className="setup-step-tag">{auth.user?.name?`Step 2 of 3 · ${auth.user.name}`:'Step 2 of 3'}</span>
            <h1 id="setup-title" ref={heading} tabIndex={-1}>Pick your practice goal.</h1>
          </div>
          <p className="page-description">Adjust anytime on your dashboard.</p>
        </div>
        <form onSubmit={event=>{event.preventDefault();if(!busy)void saveGoal();}}>
          <fieldset disabled={busy}><legend>Preparation mode</legend><div className="setup-mode-grid">{MODES.map(([value,title,description,tag])=><label className={`setup-mode-option ${profile===value?'setup-mode-selected':''}`} key={value}><input type="radio" name="profile" value={value} checked={profile===value} onChange={()=>setProfile(value)} /><span><strong>{title}</strong><span>{description}</span></span><em className="setup-mode-tag">{tag}</em></label>)}</div></fieldset>
          <div className="setup-goal-bar">
            <div className="setup-target-group" role="group" aria-labelledby="setup-target-label">
              <span id="setup-target-label" className="setup-target-label">Balanced coverage target <small>(not a daily quota)</small></span>
              <div className="setup-target-options">{TARGETS.map(value=><button key={value} type="button" className={`setup-target-btn ${target===value?'is-selected':''}`} aria-pressed={target===value} disabled={busy} onClick={()=>setTarget(value)}>{value} problems</button>)}</div>
            </div>
            <div className="row-actions">
              <button type="button" className="secondary-button" disabled={busy} onClick={()=>showStep('profile')}>Back to profile</button>
              <button type="submit" className="primary-button" disabled={busy}>{busy?'Saving…':'Continue to extension'}</button>
            </div>
          </div>
        </form>
      </>:<>
        <div className="setup-card-head">
          <div>
            <span className="setup-step-tag">Step 3 of 3</span>
            <h1 id="setup-title" ref={heading} tabIndex={-1}>Install Chrome extension.</h1>
          </div>
          <p className="page-description">Auto-capture accepted solves and import history.</p>
        </div>
        <Installation auth={auth} embedded />
        <div className={`account-notice ${connected?'is-connected':''}`} role="status">{connected?'Extension connected. Ready to import your LeetCode solves.':state.outdated?'Update Recall above, then click Check connection.':state.detected?'Recall detected — connecting to your account…':'After loading the extension, click Check connection. Saved profile and goal are ready.'}</div>
        {state.error&&<p className="account-error" role="alert">{state.error}</p>}
        <div className="row-actions setup-extension-actions">
          <button type="button" className="primary-button" disabled={busy||!connected} onClick={()=>finish()}>{busy?'Saving…':'Continue to import'}</button>
          {!connected&&<button type="button" className="secondary-button" disabled={busy} onClick={()=>window.location.reload()}>Check connection</button>}
          <button type="button" className="secondary-button" disabled={busy} onClick={()=>finish(true)}>Skip for now</button>
          <button type="button" className="secondary-button" disabled={busy} onClick={()=>showStep('goal')}>Back to goal</button>
        </div>
      </>}
      <p className="account-error" role="alert">{error}</p>
    </div>
  </section>;
}
