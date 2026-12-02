import './public.css';
import SupportLink from './SupportLink.jsx';

function FlowArrow() {
  return (
    <span className="pr-flow-arrow" aria-hidden="true">
      <svg viewBox="0 0 24 16" fill="none">
        <path d="M2 8h16M13 3l5 5-5 5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" />
      </svg>
    </span>
  );
}

export default function Privacy() {
  return (
    <div className="privacy-page">
      <section className="pr-hero" aria-labelledby="privacy-title">
        <div className="pr-hero-grid">
          <div className="pr-hero-copy">
            <span className="pr-date-tag">Updated 10 October 2026</span>
            <h1 id="privacy-title" className="pr-hero-title">Privacy, in<br />plain words.</h1>
            <p className="pr-lead">What Recall saves, what never leaves LeetCode, and how your data stays under your control.</p>
          </div>

          <div className="pr-boundary-card" aria-label="Data collection summary">
            <div className="pr-boundary-col pr-boundary-yes">
              <span className="lp-pill lp-pill-lime">Stored by Recall</span>
              <ul>
                <li>Account email &amp; password (Supabase Auth)</li>
                <li>Goal, prep mode &amp; LeetCode username</li>
                <li>Solved problem metadata, pattern &amp; date</li>
                <li>Help level (solo, hints, or solution) &amp; notes</li>
              </ul>
            </div>
            <div className="pr-boundary-col pr-boundary-no">
              <span className="lp-pill lp-pill-pink">Never collected</span>
              <ul>
                <li>Your LeetCode password</li>
                <li>Your solution source code</li>
                <li>Ad networks or analytics trackers</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <nav className="pr-section-nav" aria-label="Privacy sections">
        <a href="#pr-flow" onClick={e => { e.preventDefault(); document.getElementById('pr-flow')?.scrollIntoView({ behavior: 'smooth' }); }}>01 Data flow</a>
        <a href="#pr-storage" onClick={e => { e.preventDefault(); document.getElementById('pr-storage')?.scrollIntoView({ behavior: 'smooth' }); }}>02 Storage</a>
        <a href="#pr-operations" onClick={e => { e.preventDefault(); document.getElementById('pr-operations')?.scrollIntoView({ behavior: 'smooth' }); }}>03 Operations</a>
        <a href="#pr-controls" onClick={e => { e.preventDefault(); document.getElementById('pr-controls')?.scrollIntoView({ behavior: 'smooth' }); }}>04 Controls</a>
      </nav>

      <div className="pr-world">
        <section className="pr-section" id="pr-flow" aria-labelledby="pr-flow-title">
          <div className="pr-section-head">
            <span className="lp-step-num lp-num-pink">01</span>
            <div>
              <h2 id="pr-flow-title">How practice data flows</h2>
              <p className="pr-prose">The Chrome extension reads accepted-submission status from your active LeetCode tab, never your code or login credentials.</p>
            </div>
          </div>

          <div className="pr-flow-diagram" role="region" aria-label="Extension to workspace data flow">
            <div className="pr-flow-node">
              <span className="pr-node-step">Step A</span>
              <h3>LeetCode tab</h3>
              <p>Reads problem title, difficulty, topic tags, and recent accepted solves.</p>
            </div>
            <FlowArrow />
            <div className="pr-flow-node">
              <span className="pr-node-step">Step B</span>
              <h3>Chrome extension</h3>
              <p>Holds drafts, queues, and import checkpoints on your device across restarts.</p>
            </div>
            <FlowArrow />
            <div className="pr-flow-node pr-flow-node-final">
              <span className="pr-node-step">Step C</span>
              <h3>Your workspace</h3>
              <p>Saves your chosen pattern, help level, practice date, and optional notes.</p>
            </div>
          </div>

          <div className="pr-example-card" aria-label="Example saved problem record">
            <div className="pr-example-header">
              <strong>Example record</strong>
              <span>Two Sum</span>
              <span className="pr-diff-badge">Easy</span>
            </div>
            <div className="pr-example-cols">
              <div className="pr-example-group pr-ex-saved">
                <span className="pr-ex-label">Saved to Recall</span>
                <code>pattern: &quot;Arrays &amp; hashing&quot;</code>
                <code>helpLevel: &quot;Solo&quot;</code>
                <code>practicedAt: &quot;2026-10-10&quot;</code>
              </div>
              <div className="pr-example-group pr-ex-skipped">
                <span className="pr-ex-label">Stays off Recall</span>
                <code>solutionCode: not collected</code>
                <code>leetcodePassword: never asked</code>
              </div>
            </div>
          </div>
        </section>

        <section className="pr-section" id="pr-storage" aria-labelledby="pr-storage-title">
          <div className="pr-section-head">
            <span className="lp-step-num lp-num-yellow">02</span>
            <div>
              <h2 id="pr-storage-title">Where everything lives</h2>
              <p className="pr-prose">Device state, authentication, and workspace practice records stay isolated across three layers.</p>
            </div>
          </div>

          <div className="pr-storage-grid">
            <article className="pr-card">
              <span className="pr-chip pr-chip-blue">On your device</span>
              <h3>Chrome profile &amp; browser</h3>
              <p>Browser storage holds your web session. Extension storage keeps tokens, drafts, queues, and import checkpoints—cleared on sign-out or uninstall.</p>
            </article>
            <article className="pr-card">
              <span className="pr-chip pr-chip-yellow">Hosted services</span>
              <h3>Render &amp; Supabase Auth</h3>
              <p>Render serves the website and API; Supabase handles email login and password recovery. Providers may retain standard operational server logs.</p>
            </article>
            <article className="pr-card">
              <span className="pr-chip pr-chip-lime">Data isolation</span>
              <h3>Separated DB workspaces</h3>
              <p>Each verified account uses a dedicated database workspace. Local development runs in local PostgreSQL, completely separate from hosted accounts.</p>
            </article>
          </div>
        </section>

        <section className="pr-section" id="pr-operations" aria-labelledby="pr-ops-title">
          <div className="pr-section-head">
            <span className="lp-step-num lp-num-lime">03</span>
            <div>
              <h2 id="pr-ops-title">Why it is used &amp; retention limits</h2>
              <p className="pr-prose">Practice logs build your pattern coverage and queue estimates—while operational logs auto-expire on strict schedules.</p>
            </div>
          </div>

          <div className="pr-ops-grid">
            <article className="pr-card">
              <h3>Queue signals &amp; deduplication</h3>
              <ul className="pr-list">
                <li><strong>Coverage &amp; strength:</strong> Combines experience, recency, and independence to estimate readiness (not a tested memory score).</li>
                <li><strong>No double-counting:</strong> Import checkpoints and request IDs recover interrupted saves cleanly.</li>
              </ul>
            </article>
            <article className="pr-card">
              <h3>Diagnostics &amp; owner guardrails</h3>
              <div className="pr-retention-table">
                <div><span>API diagnostics (timing, status)</span><code>30 days</code></div>
                <div><span>Owner access logs</span><code>90 days</code></div>
                <div><span>Owner email view example</span><code>a***@domain.com</code></div>
              </div>
              <p className="pr-card-note">The private owner dashboard requires MFA, masks emails by default, logs a support reason before any reveal, and never exposes notes or solution code.</p>
            </article>
          </div>
        </section>

        <section className="pr-section" id="pr-controls" aria-labelledby="pr-controls-title">
          <div className="pr-section-head">
            <span className="lp-step-num lp-num-pink">04</span>
            <div>
              <h2 id="pr-controls-title">Your controls &amp; deletion</h2>
              <p className="pr-prose">Export a restorable JSON backup anytime, or permanently delete your workspace from Settings.</p>
            </div>
          </div>

          <div className="pr-controls-grid">
            <div className="pr-card">
              <h3>Export, backup &amp; sign-out</h3>
              <p>Download restorable backups, export account data, or fix recordings in Settings. Signing out clears that browser session without erasing saved practice.</p>
              <a className="lp-pixel-btn pr-btn" href="#/settings"><span className="lp-play-tri" aria-hidden="true">&#9654;</span>Open data controls</a>
            </div>
            <div className="pr-card">
              <h3>Account deletion flow</h3>
              <ol className="pr-mini-steps">
                <li><strong>1. Confirm</strong><span>Enter password and typed confirmation</span></li>
                <li><strong>2. Wipe</strong><span>Removes Recall DB workspace, diagnostics &amp; Supabase login</span></li>
                <li><strong>3. Block reuse</strong><span>Keeps minimal block ID so deleted accounts cannot recreate</span></li>
              </ol>
              <p className="pr-card-note">Downloaded JSON backups and other Chrome profiles must be cleared separately. Failed cleanups queue and block workspace access until retry completes.</p>
            </div>
          </div>
        </section>

        <section className="pr-support-card" aria-labelledby="pr-support-title">
          <div>
            <h2 id="pr-support-title">Support &amp; preview notice</h2>
            <p>Recall is an independent project and is not affiliated with LeetCode. During this preview, keep a downloaded backup of practice you want to preserve—a formal operational backup retention policy will be published before wider launch.</p>
          </div>
          <div className="pr-support-links">
            <SupportLink className="lp-secondary-link">Email bhuvandhiman.pvt@gmail.com</SupportLink>
            <a className="lp-secondary-link" href="#/home">Back to Recall</a>
          </div>
        </section>
      </div>
    </div>
  );
}
