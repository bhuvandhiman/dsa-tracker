import { useState } from 'react';
import '@fontsource/silkscreen/400.css';
import '@fontsource/silkscreen/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/ibm-plex-mono/600.css';
import '@fontsource/ibm-plex-mono/700.css';
import { DifficultyMetrics, FocusBadge, StrengthBar } from './PatternMetrics.jsx';
import './public.css';

// Illustrative product data stays separate from the user's API and workspace.
const rawExamples=[
  {slug:'dynamic-programming',name:'Dynamic programming',strength:48,experienceScore:32,distinctSolved:22,reason:'Build balanced coverage',deepReason:'Complete Hard subpattern goals',tier:'high',deepTier:'high',practiceBlock:{required:4,earned:2,distinct:2,minimumDistinct:4}},
  {slug:'graphs',name:'Graphs',strength:64,experienceScore:43,distinctSolved:28,reason:'Refresh recent practice',deepReason:'Steady depth review across traversals',tier:'high',deepTier:'medium'},
  {slug:'arrays-hashing',name:'Arrays & hashing',strength:81,experienceScore:55,distinctSolved:41,reason:'Keep your foundation strong',deepReason:'Round out Hard coverage before moving on',tier:'medium',deepTier:'medium'},
];
function buildQueueExamples(mode){
  const ordered=mode==='deep'?[rawExamples[0],rawExamples[2],rawExamples[1]]:rawExamples;
  const profileName=mode==='deep'?'Deep Understanding':'Interview Focused';
  return ordered.map(item=>{
    const tier=mode==='deep'?item.deepTier:item.tier;
    return {
      ...item,
      reason:mode==='deep'?item.deepReason:item.reason,
      assessed:true,
      emphasis:{tier,label:`${tier} focus`,profileName},
    };
  });
}
const examples=buildQueueExamples('interview');
const exampleGoal={difficulty:{easy:{target:8,credited:6,actual:6},medium:{target:16,credited:9,actual:9},hard:{target:6,credited:2,actual:2}}};
const questions=[
  ['What does Recall track?','Accepted LeetCode problems organized into patterns and subpatterns, combining goal coverage by difficulty with recency-weighted practice strength.'],
  ['Can I import existing LeetCode solves?','Yes. The Chrome extension imports your accepted submissions automatically. Older solves without practice dates count toward experience without faking recent recall.'],
  ['How are problems classified?','Imported solves map by topic tags with specialized patterns taking priority. After practicing, you confirm the pattern and how much help you needed.'],
  ['Is practice strength a memory test?','No. It estimates readiness from your recorded experience, recency, and level of independence (solo, hints, or solution).'],
  ['Will one problem scramble my queue?','Individual solves update your progress bar right away, while queue priority waits for a full practice block so your plan stays steady.'],
  ['What do I need to get started?','Install the Recall Chrome extension and connect your account. Recall never asks for your LeetCode password.'],
];

function Arrow(){return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>;}

function PixelMascot(){
  return <svg className="lp-mascot" viewBox="0 0 16 14" shapeRendering="crispEdges" aria-hidden="true">
    <rect x="3" y="0" width="2" height="2" fill="currentColor" />
    <rect x="11" y="0" width="2" height="2" fill="currentColor" />
    <rect x="2" y="2" width="12" height="2" fill="currentColor" />
    <rect x="1" y="4" width="14" height="6" fill="currentColor" />
    <rect x="4" y="5" width="2" height="2" fill="#FF3E9D" />
    <rect x="10" y="5" width="2" height="2" fill="#FF3E9D" />
    <rect x="7" y="7" width="2" height="1" fill="#F6D934" />
    <rect x="2" y="10" width="12" height="2" fill="currentColor" />
    <rect x="4" y="12" width="2" height="2" fill="currentColor" />
    <rect x="10" y="12" width="2" height="2" fill="currentColor" />
  </svg>;
}

function HeroPatternQueue(){
  const [mode,setMode]=useState('interview');
  const [selectedSlug,setSelectedSlug]=useState('dynamic-programming');
  const items=buildQueueExamples(mode);
  const selected=items.find(item=>item.slug===selectedSlug)||items[0];
  return <figure className="lp-console" aria-labelledby="preview-title">
    <figcaption className="lp-console-bar">
      <div className="lp-console-title-group">
        <span className="lp-console-dots" aria-hidden="true"><i /><i /><i /></span>
        <h2 id="preview-title">Next in queue</h2>
      </div>
      <div className="lp-mode-switch" role="group" aria-label="Preparation mode preview">
        <button type="button" className={mode==='interview'?'active':''} aria-pressed={mode==='interview'} onClick={()=>setMode('interview')}>Interview</button>
        <button type="button" className={mode==='deep'?'active':''} aria-pressed={mode==='deep'} onClick={()=>setMode('deep')}>Deep</button>
      </div>
    </figcaption>
    <ol className="lp-queue-list">
      {items.map((item,index)=>{
        const isActive=item.slug===selected.slug;
        const isUpNext=index===0;
        return <li key={item.slug} className={`lp-queue-row ${isUpNext?'is-next':''} ${isActive?'is-selected':''}`}>
          <button type="button" className="lp-queue-trigger" aria-pressed={isActive} onClick={()=>setSelectedSlug(item.slug)}>
            <span className="lp-rank">{String(index+1).padStart(2,'0')}</span>
            <span className="lp-row-copy">
              <strong>{item.name}</strong>
              <span>{item.reason}</span>
            </span>
            <span className="lp-row-score">{Math.round(item.strength)}%</span>
          </button>
        </li>;
      })}
    </ol>
    <div className="lp-console-detail" aria-live="polite">
      <div className="lp-console-detail-head">
        <div>
          <h3>{selected.name}</h3>
          <p>{selected.distinctSolved} distinct solves recorded</p>
        </div>
        <FocusBadge item={selected} />
      </div>
      <StrengthBar item={selected} name={selected.name} />
    </div>
    <p className="lp-console-note">Sample queue preview (not your personal workspace)</p>
  </figure>;
}

function HorizonSeam(){
  const jumpTo=(event,id)=>{
    event.preventDefault();
    const target=document.getElementById(id);
    if(target){
      target.scrollIntoView({behavior:'smooth',block:'start'});
      target.focus({preventScroll:true});
    }
  };
  return <div className="lp-horizon">
    <div className="lp-skyline" aria-hidden="true">
      <span className="b b1" /><span className="b b2" /><span className="b b3" /><span className="b b4" /><span className="b b5" /><span className="b b6" /><span className="b b7" /><span className="b b8" /><span className="b b9" /><span className="b b10" /><span className="b b11" /><span className="b b12" />
    </div>
    <nav className="lp-horizon-nav" aria-label="Landing page sections">
      <a href="#difference" onClick={event=>jumpTo(event,'difference')}>Why Recall</a>
      <a href="#how-it-works" onClick={event=>jumpTo(event,'how-it-works')}>How it works</a>
      <a href="#signals" onClick={event=>jumpTo(event,'signals')}>Live signals</a>
      <a href="#questions" onClick={event=>jumpTo(event,'questions')}>Questions</a>
    </nav>
  </div>;
}

function Home({signedIn,localMode,hosted}){
  const start=signedIn?'#/dashboard':'#/signup';
  const startLabel=signedIn?'Open dashboard':'Get started';
  return <div className="landing-page">
    <section className="lp-hero" aria-labelledby="home-title">
      <div className="lp-clouds" aria-hidden="true">
        <span className="lp-cloud lp-cloud-a" />
        <span className="lp-cloud lp-cloud-b" />
        <span className="lp-pixel-dot lp-dot-1" />
        <span className="lp-pixel-dot lp-dot-2" />
      </div>
      <div className="lp-hero-inner">
        <div className="lp-hero-copy">
          <div className="lp-mascot-row">
            <PixelMascot />
            <span className="lp-speech-bubble">FOR LEETCODE PRACTICE</span>
          </div>
          <h1 id="home-title" className="lp-hero-title">Train patterns.<br />Not solve counts.</h1>
          <p className="lp-lead">See which DSA patterns are fading, where difficulty gaps sit, and what to practice next.</p>
          <div className="lp-hero-actions">
            <a className="lp-pixel-btn" href={start}><span className="lp-play-tri" aria-hidden="true">&#9654;</span>{startLabel}</a>
            <a className="lp-secondary-link" href="#/home?section=how-it-works">See how it works</a>
          </div>
          {localMode&&<a className="lp-local-link" href="#/dashboard">Open local workspace</a>}
        </div>
        <HeroPatternQueue />
      </div>
    </section>

    <HorizonSeam />

    <div className="lp-obsidian-world">
      <section className="lp-section lp-usp" id="difference" tabIndex={-1} aria-labelledby="usp-title">
        <div className="lp-section-head">
          <h2 id="usp-title">Why Recall is different</h2>
          <p className="lp-prose">A green checkmark doesn&apos;t tell you if you&apos;ll still recognize the pattern in an interview. Recall tracks three signals raw counters ignore.</p>
        </div>
        <div className="lp-usp-grid">
          <article className="lp-tile lp-usp-card">
            <span className="lp-pill lp-pill-pink">Experience vs. recency</span>
            <h3>Separates old solves from fresh recall</h3>
            <p>A DP problem solved three months ago builds experience, not current readiness.</p>
          </article>
          <article className="lp-tile lp-usp-card">
            <span className="lp-pill lp-pill-lime">Difficulty balance</span>
            <h3>Keeps Easy, Medium, and Hard honest</h3>
            <p>Extra Easy problems never disguise an empty Medium or Hard subpattern goal.</p>
          </article>
          <article className="lp-tile lp-usp-card">
            <span className="lp-pill lp-pill-yellow">Guided independence</span>
            <h3>Weights solo solves above hints</h3>
            <p>Record whether you solved alone, needed a hint, or read the solution to earn real credit.</p>
          </article>
        </div>
      </section>

      <section className="lp-section lp-how" id="how-it-works" tabIndex={-1} aria-labelledby="how-title">
        <div className="lp-how-intro">
          <h2 id="how-title">How it works</h2>
          <p className="lp-prose">Keep solving on LeetCode. Recall organizes the rest in three steps.</p>
        </div>
        <ol className="lp-step-grid">
          <li className="lp-tile">
            <span className="lp-step-num lp-num-pink">01</span>
            <h3>Sync accepted solves</h3>
            <p>The Chrome extension imports your LeetCode history into pattern buckets without asking for your password.</p>
          </li>
          <li className="lp-tile">
            <span className="lp-step-num lp-num-yellow">02</span>
            <h3>Log how you solved</h3>
            <p>Confirm the primary pattern and whether you solved solo, used hints, or read the editorial.</p>
          </li>
          <li className="lp-tile">
            <span className="lp-step-num lp-num-lime">03</span>
            <h3>Pick your pace</h3>
            <p>Switch cleanly between Interview Focused breadth and Deep Understanding mastery whenever goals change.</p>
          </li>
        </ol>
      </section>

      <section className="lp-section lp-signals" id="signals" tabIndex={-1} aria-labelledby="signals-title">
        <div className="lp-section-head">
          <h2 id="signals-title">Two clear signals, side by side</h2>
          <p className="lp-prose">Coverage shows what you&apos;ve explored. Practice strength shows what stayed fresh.</p>
        </div>
        <div className="lp-signal-grid">
          <article className="lp-signal-card lp-signal-retention">
            <div className="lp-signal-head">
              <span className="lp-square-badge lp-badge-pink" aria-hidden="true" />
              <h3>Practice strength</h3>
            </div>
            <StrengthBar item={examples[1]} name="Example Graphs pattern" />
            <p>Pink reflects accumulated solves; yellow shows dated recent practice.</p>
          </article>
          <article className="lp-signal-card lp-signal-coverage">
            <div className="lp-signal-head">
              <span className="lp-square-badge lp-badge-lime" aria-hidden="true" />
              <h3>Goal coverage by difficulty</h3>
            </div>
            <DifficultyMetrics goal={exampleGoal} name="Example pattern" goalConfigured />
            <p>Each difficulty tier tracks its own target inside the pattern.</p>
          </article>
        </div>
      </section>

      <section className="lp-section lp-faq" id="questions" tabIndex={-1} aria-labelledby="faq-title">
        <div className="lp-faq-head">
          <h2 id="faq-title">Questions</h2>
          <p className="lp-prose">Quick answers about syncing, tracking, and privacy.</p>
          <a className="lp-link-bracket" href="#/about">Read why we built Recall</a>
        </div>
        <div className="lp-faq-list">
          {questions.map(([question,answer],index)=><details key={question}>
            <summary>
              <span>{question}</span>
              <span className="lp-faq-toggle" aria-hidden="true">+</span>
            </summary>
            <p>{hosted&&index===questions.length-1?"Create a Recall account, install the Chrome extension, and return here to connect automatically. Recall never asks for your LeetCode password.":answer}</p>
          </details>)}
        </div>
      </section>
    </div>

    <section className="lp-closing" aria-labelledby="closing-title">
      <div className="lp-closing-box">
        <h2 id="closing-title">Ready to practice with direction?</h2>
        <p>Start with the pattern that needs attention today.</p>
        <a className="lp-pixel-btn lp-pixel-btn-dark" href={start}><span className="lp-play-tri" aria-hidden="true">&#9654;</span>{startLabel}</a>
      </div>
    </section>
  </div>;
}

function About({signedIn,localMode,hosted}){
  return <div className="public-about">
    <section className="public-about-hero" aria-labelledby="about-title"><p className="eyebrow public-eyebrow"><span />The idea behind Recall</p><h1 id="about-title">A solved count<br />is only <span>the start.</span></h1><p className="public-lead">You can solve hundreds of problems and still be unsure what to practice tomorrow. Recall brings the patterns behind those problems into view.</p><div className="about-wordmark" aria-hidden="true">recall<span>.</span><span className="about-spark">✳</span></div></section>
    <section className="about-story public-section" aria-labelledby="story-title"><p className="eyebrow">Why it exists</p><div><h2 id="story-title">Progress should give<br />you direction.</h2><p>Recognizing a familiar problem is different from being able to use its pattern again. Solving more in a comfortable area can also hide gaps elsewhere.</p><p>Recall puts coverage and practice evidence beside each other. Patterns are the foundation: what you have explored, where your experience is uneven, and what deserves another session.</p></div></section>
    <section className="about-principles public-section" aria-labelledby="principles-title"><div className="public-section-heading"><p className="eyebrow">What we believe</p><h2 id="principles-title">Useful signals.<br />Honest limits.</h2></div><div className="about-principle-list">
      <article><span>01</span><div><h3>Patterns before totals.</h3><p>Each problem has one primary placement for coverage. Your recorded approach supplies practice evidence, so a raw count never has to pretend it tells the whole story.</p></div></article>
      <article><span>02</span><div><h3>Evidence before confidence.</h3><p>Previous solves matter. Unknown dates stay unknown. Practice strength is an estimate built from the evidence available—not a promise that you will recall a solution.</p></div></article>
      <article><span>03</span><div><h3>Consistency before constant switching.</h3><p>One problem can improve your bar. A meaningful block of work lets the queue reassess, encouraging you to spend enough time with an approach before moving on.</p></div></article>
    </div></section>
    <section className="about-connection public-section" aria-labelledby="connection-title"><div><p className="eyebrow">A companion, not another problem bank</p><h2 id="connection-title">Solve on LeetCode.<br />Reflect with Recall.</h2><p>The Chrome extension connects practice to your workspace. After an accepted submission, choose the topics you used and whether you solved independently, used hints, or read the solution.</p><p>Recall is an independent project and is not affiliated with LeetCode. It never asks for your LeetCode password.</p></div><aside><span aria-hidden="true">↗</span><h3>Where we are today.</h3><p>{hosted?"Create your account and install the Chrome extension. Your website login connects it automatically. Open Connect LeetCode to check connection and import your solves.":"Local practice works with the Chrome extension. Account setup is ready once sign-in is configured; sign in on this website to connect the extension."}</p><a className="primary-button" href={signedIn||localMode?'#/dashboard':'#/signup'}>{signedIn||localMode?'Explore your workspace':'Get started'} <Arrow /></a></aside></section>
  </div>;
}

export default function PublicPages({page,signedIn,localMode,hosted}){return page==='about'?<About signedIn={signedIn} localMode={localMode} hosted={hosted} />:<Home signedIn={signedIn} localMode={localMode} hosted={hosted} />;}

