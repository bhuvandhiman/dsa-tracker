import { useId, useState } from 'react';
import { difficultyCoverage, percent, retentionOverview, recommendationReason } from './dashboard-model.js';
import { StrengthBar, FocusBadge, FocusLegend } from './PatternMetrics.jsx';
import { patternLink } from './navigation.js';

export function DifficultyBar({ goal, bucket }) {
  const coverage = difficultyCoverage(goal, bucket);
  const [activeSlug, setActive] = useState(null);
  const active=coverage.patterns.find(pattern=>pattern.slug===activeSlug)||null;
  const [focusedSlug,setFocusedSlug]=useState(null);
  const tooltipId = useId();
  const label = bucket[0].toUpperCase() + bucket.slice(1);
  return <div className={`difficulty-coverage difficulty-coverage-${bucket}`} onKeyDown={event => { if (event.key === 'Escape') setActive(null); }}>
    <div className="difficulty-coverage-label"><strong>{label}</strong><span>{coverage.actual} <span className="data-note">/ {coverage.target} target</span></span></div>
    <div className="pattern-segments" role="group" aria-label={`${label} coverage by pattern. Use Left and Right arrows to move between patterns.`} onKeyDown={event=>{
      const buttons=[...event.currentTarget.querySelectorAll('button')],index=buttons.indexOf(document.activeElement);
      if(index<0||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
      event.preventDefault();
      const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;
      buttons[next]?.focus();
    }} onMouseLeave={event => { if (!event.currentTarget.contains(document.activeElement)) setActive(null); }}>
      {coverage.patterns.map((pattern,index) => <button type="button" key={pattern.slug} className="pattern-segment" tabIndex={coverage.patterns.some(item=>item.slug===focusedSlug)?focusedSlug===pattern.slug?0:-1:index===0?0:-1} style={{ flexGrow:pattern.target }} aria-label={`${pattern.name}: ${pattern.actual} ${bucket} problems solved, target ${pattern.target}; ${pattern.credited} goal credits, ${Math.round(pattern.fill)}% goal coverage`} aria-describedby={active?.slug === pattern.slug ? tooltipId : undefined} onMouseEnter={() => setActive(pattern.slug)} onFocus={() => {setFocusedSlug(pattern.slug);setActive(pattern.slug);}} onBlur={() => setActive(null)} onClick={() => {setFocusedSlug(pattern.slug);setActive(pattern.slug);}}>
        <span style={{ width:`${pattern.fill}%` }} />
      </button>)}
    </div>
    {active && <div className="coverage-tooltip" id={tooltipId} role="tooltip"><strong>{active.name} · {label}</strong><span>{active.actual} solved / {active.target} target{active.actual!==active.credited?` · ${active.credited} credited`:''} · {Math.round(active.fill)}% goal coverage</span></div>}
    {coverage.patterns.length>0&&<details className="coverage-breakdown"><summary>View {label.toLowerCase()} breakdown</summary><ul>{coverage.patterns.map(pattern=><li key={pattern.slug}><strong>{pattern.name}</strong><span>{pattern.actual} solved / {pattern.target} target · {pattern.credited} credits</span></li>)}</ul></details>}
  </div>;
}

export default function PatternOverview({ data }) {
  const retention = retentionOverview(data.categories);
  const priorities = data.categories.filter(item => item.slug !== 'other').slice(0,3);
  return <>
    <section className="retention-tracker" aria-labelledby="retention-title">
      <div className="retention-heading">
        <div>
          <h2 id="retention-title">Pattern retention.</h2>
          <p>Coverage builds your base. Dated repeats raise practice strength.</p>
        </div>
        <div className="retention-score">
          <strong>{retention.score === null ? '—' : Math.round(retention.score)}<span>{retention.score === null ? '' : '%'}</span></strong>
          <span>{retention.score === null ? 'Waiting for dated practice' : 'Average practice strength'}</span>
        </div>
      </div>
      <div className="retention-main-bar" role="progressbar" aria-label="Average pattern practice strength" aria-valuemin={0} aria-valuemax={100} aria-valuenow={retention.score === null ? undefined : Math.round(retention.score)} aria-valuetext={retention.score === null ? 'Not assessed: no dated pattern practice' : `${Math.round(retention.score)} percent, across ${retention.dated} dated patterns`}><span style={{ width:`${percent(retention.score)}%` }} /></div>
      <div className="retention-meta-row">
        <div className="retention-context"><span><strong>{retention.dated} / {retention.total}</strong> dated patterns</span><span><strong>{retention.undated}</strong> undated patterns</span></div>
        <details className="retention-explanation"><summary>What does this mean?</summary><p>Equal-weight average of practice strength across dated patterns (breadth, repeat work, and recency). Undated patterns are excluded rather than treated as zero. This is an estimate, not a test score.</p></details>
      </div>
      {retention.score === null && <p className="data-note">Record practice through the extension to track retention. Imported solves still count toward coverage.</p>}
    </section>
    <div className="pattern-dashboard-grid">
      <section className="priority-patterns" aria-labelledby="priority-title">
        <div className="section-heading">
          <div>
            <h2 id="priority-title">Next in queue.</h2>
            <p className="data-note">{data.goal.configured ? 'Ordered by focus priority and practice strength.' : 'Choose a goal below to reveal coverage gaps.'}</p>
          </div>
          <a className="secondary-button" href={patternLink(null)}>All patterns</a>
        </div>
        <FocusLegend goal={data.goal} />
        <div className="priority-pattern-list">
          {priorities.map((category,index) => <a className={`priority-pattern priority-pattern-${index}`} key={category.slug} href={patternLink(category.slug)}>
            <span className="priority-number">{String(index+1).padStart(2,'0')}</span>
            <div className="priority-pattern-content">
              <div><h3>{category.name} <FocusBadge item={category} /></h3></div>
              <StrengthBar item={category} name={category.name} showLegend={false} />
              <p>{recommendationReason(category)}</p>
            </div>
            <span className="priority-open" aria-hidden="true">Open</span>
          </a>)}
        </div>
      </section>
      <section className="pattern-coverage" aria-labelledby="coverage-title">
        <div className="section-heading">
          <div>
            <h2 id="coverage-title">Coverage by difficulty.</h2>
            {data.goal.configured && <p className="data-note">{data.goal.credited} / {data.goal.target} goal credits · {data.goal.profileName}</p>}
          </div>
        </div>
        {data.goal.configured ? <>
          <div className="difficulty-coverage-list">{['easy','medium','hard'].map(bucket => <DifficultyBar key={bucket} goal={data.goal} bucket={bucket} />)}</div>
          <p className="coverage-help">Hover, focus, or use arrow keys on segments to inspect subpattern credit fill.</p>
        </> : <p className="data-note">Choose a goal below to see Easy, Medium, and Hard coverage across your patterns.</p>}
      </section>
    </div>
  </>;
}
