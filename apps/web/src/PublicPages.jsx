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
  ['What does Recall track?','Recall organizes solved problems into patterns and subpatterns. Goal coverage shows where you have built breadth. Practice strength combines experience with dated recent practice to help you decide what needs attention.'],
  ['Can I bring my existing LeetCode solves?','Yes. The extension imports accepted problems from the LeetCode account signed into your Chrome profile. Each problem counts once. Imported solves without a known practice date build experience, but do not establish retention.'],
  ['How are problems classified?','Imported problems use their topic tags, with specialized techniques taking precedence. When you record practice, the topics you select determine one primary pattern. Other lets you search and choose a pattern directly, and you can correct placement later.'],
  ['Is the retention bar a measured recall score?','No. It is an estimate based on recorded experience, recency and assistance. It does not test your memory. Recent-practice strength fades after its hold, and recorded practice can build it again.'],
  ['Will one problem shuffle my whole queue?','Individual practice can grow the bar immediately. Queue reassessment waits for a meaningful practice block or enough new coverage, so switching topics after one problem does not repeatedly shuffle recommendations.'],
  ['What do I need to use it today?','Install the Recall Chrome extension using the installation guide. The local workspace supports practice today. Account sign-in is available once configured; sign in on the Recall website to connect your extension automatically. Recall never asks for your LeetCode password.'],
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
        <h2 id="preview-title">NEXT IN QUEUE</h2>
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
    <p className="lp-console-note">Illustrative queue preview (not your personal workspace)</p>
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
      <a href="#how-it-works" onClick={event=>jumpTo(event,'how-it-works')}>How it works</a>
      <a href="#signals" onClick={event=>jumpTo(event,'signals')}>Signals</a>
      <a href="#modes" onClick={event=>jumpTo(event,'modes')}>Modes</a>
      <a href="#questions" onClick={event=>jumpTo(event,'questions')}>Questions</a>
    </nav>
  </div>;
}

function Home({signedIn,localMode,hosted}){
  const start=signedIn?'#/dashboard':'#/signup';
  const startLabel=signedIn?'Open your dashboard':'Get started';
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
            <span className="lp-speech-bubble">PATTERN QUEUE READY</span>
          </div>
          <h1 id="home-title" className="lp-hero-title">You solved it.<br />Now keep it.</h1>
          <p className="lp-lead">Know which DSA pattern to practice next. Turn raw LeetCode solves into balanced coverage and steady recall, without guessing what to review tomorrow.</p>
          <div className="lp-hero-actions">
            <a className="lp-pixel-btn" href={start}><span className="lp-play-tri" aria-hidden="true">&#9654;</span>{startLabel}</a>
            <a className="lp-secondary-link" href="#/home?section=how-it-works">See how it works</a>
          </div>
          {localMode&&<a className="lp-local-link" href="#/dashboard">Open existing local workspace</a>}
        </div>
        <HeroPatternQueue />
      </div>
    </section>

    <HorizonSeam />

    <div className="lp-obsidian-world">
      <div className="lp-stars" aria-hidden="true">
        <span className="s s1">+</span>
        <span className="s s2">+</span>
        <span className="s s3" />
        <span className="s s4">+</span>
        <span className="s s5" />
      </div>

      <section className="lp-section lp-how" id="how-it-works" tabIndex={-1} aria-labelledby="how-title">
        <div className="lp-how-intro">
          <h2 id="how-title">Less guessing.<br />More practice that sticks.</h2>
          <p className="lp-prose">Keep solving on LeetCode where you already work. Recall reads your accepted submissions and puts <mark className="lp-hl-pink">coverage gaps</mark> beside <mark className="lp-hl-yellow">practice recency</mark>, so every session targets what actually needs attention.</p>
        </div>
        <ol className="lp-step-grid">
          <li className="lp-tile">
            <span className="lp-step-num lp-num-pink">01</span>
            <h3>Bring your solves</h3>
            <p>Import accepted problems through the Chrome extension. Each problem lands in a pattern and reveals Easy, Medium, and Hard gaps.</p>
          </li>
          <li className="lp-tile">
            <span className="lp-step-num lp-num-yellow">02</span>
            <h3>Log how it went</h3>
            <p>After an accepted submission, pick the topics you used and record whether you solved independently, took hints, or read the solution.</p>
          </li>
          <li className="lp-tile">
            <span className="lp-step-num lp-num-lime">03</span>
            <h3>Return on cadence</h3>
            <p>Experience and dated practice grow side by side. As freshness fades, your queue pulls older patterns back before they slip.</p>
          </li>
        </ol>
      </section>

      <section className="lp-section lp-signals" id="signals" tabIndex={-1} aria-labelledby="signals-title">
        <div className="lp-section-head">
          <h2 id="signals-title">Have you covered it?<br />Have you kept it?</h2>
          <p className="lp-prose">A total solved count hides lopsided prep. Recall splits practice evidence from goal breadth so neither masks the other.</p>
        </div>
        <div className="lp-signal-grid">
          <article className="lp-signal-card lp-signal-retention">
            <div className="lp-signal-head">
              <span className="lp-square-badge lp-badge-pink" aria-hidden="true" />
              <h3>Experience meets recent practice</h3>
            </div>
            <StrengthBar item={examples[1]} name="Example Graphs pattern" />
            <p>Pink reflects accumulated problem experience. Yellow adds dated recent practice. Together they estimate practice strength rather than testing your memory.</p>
          </article>
          <article className="lp-signal-card lp-signal-coverage">
            <div className="lp-signal-head">
              <span className="lp-square-badge lp-badge-lime" aria-hidden="true" />
              <h3>Every difficulty gap stays visible</h3>
            </div>
            <DifficultyMetrics goal={exampleGoal} name="Example pattern" goalConfigured />
            <p>Extra Easy solves still count toward experience, but they never fill an empty Medium or Hard target inside a subpattern goal.</p>
          </article>
        </div>
      </section>

      <section className="lp-section lp-modes" id="modes" tabIndex={-1} aria-labelledby="modes-title">
        <div className="lp-modes-copy">
          <h2 id="modes-title">Interview coming up,<br />or going deep?</h2>
          <p className="lp-prose">Switch between <mark className="lp-hl-pink">Interview Focused</mark> and <mark className="lp-hl-lime">Deep Understanding</mark>. Your underlying history stays intact while the queue shifts emphasis toward breadth or depth.</p>
          <a className="lp-link-bracket" href="#/about">[ Read the thinking behind Recall ]</a>
        </div>
        <div className="lp-mode-cards" aria-label="Preparation modes">
          <div className="lp-mode-box lp-mode-interview">
            <span className="lp-mode-icon" aria-hidden="true">01</span>
            <h3>Interview focused</h3>
            <p>Prioritizes breadth across core patterns and flags fading retention ahead of upcoming loops.</p>
          </div>
          <div className="lp-mode-box lp-mode-deep">
            <span className="lp-mode-icon" aria-hidden="true">02</span>
            <h3>Deep understanding</h3>
            <p>Pushes harder subpattern targets and keeps you inside a topic through full practice blocks.</p>
          </div>
        </div>
      </section>

      <section className="lp-section lp-faq" id="questions" tabIndex={-1} aria-labelledby="faq-title">
        <div className="lp-faq-head">
          <h2 id="faq-title">Good questions.</h2>
          <p className="lp-prose">Clear answers about how solves, retention estimates, and the Chrome extension work.</p>
        </div>
        <div className="lp-faq-list">
          {questions.map(([question,answer],index)=><details key={question}>
            <summary>
              <span>{question}</span>
              <span className="lp-faq-toggle" aria-hidden="true">+</span>
            </summary>
            <p>{hosted&&index===questions.length-1?"Create a Recall account, install the extension from this website, and return here to connect automatically. Follow Connect LeetCode to import your solves. Recall never asks for your LeetCode password.":answer}</p>
          </details>)}
        </div>
      </section>
    </div>

    <section className="lp-closing" aria-labelledby="closing-title">
      <div className="lp-closing-box">
        <h2 id="closing-title">More direction.<br />Less starting over.</h2>
        <p>Keep your practice rhythm steady, one pattern block at a time.</p>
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

