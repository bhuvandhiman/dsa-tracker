import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
function fixture({fallbackButtons=false,fallbackVerdict=false,detail=null}={}) {
  const listeners={},pageEvents={},jobs=[];let observe,calls=[],href='https://leetcode.com/problems/two-sum/',detailLink=detail;
  let result={textContent:'Accepted',className:fallbackVerdict?'font-medium text-green-s':''};const root={};
  const doc={documentElement:root,
    querySelectorAll:selector=>selector==='span, div'&&fallbackVerdict?[result]:[],
    querySelector:selector=>{
      if(selector.includes('submission-result')&&!fallbackVerdict)return result;
      if(selector.includes('/submissions/detail'))return detailLink?{getAttribute:key=>key==='href'?detailLink:null}:null;
      return null;
    },
    addEventListener:(event,fn)=>listeners[event]=fn};
  const page={get location(){return {href};},setTimeout:fn=>{jobs.push(fn);return jobs.length;},clearTimeout:()=>{},addEventListener:(event,fn)=>pageEvents[event]=fn};
  const runtime={sendMessage:message=>{calls.push(message.type);return new Promise(()=>{});}};
  const context=vm.createContext({URL,Date,MutationObserver:class {constructor(fn){observe=fn;}observe(){}disconnect(){}}});
  for(const name of ['adapters/leetcode.js','capture.js'])vm.runInContext(readFileSync(new URL('../apps/extension/src/'+name,import.meta.url),'utf8'),context);
  context.DsaCapture.start(doc,page,runtime);
  const flush=()=>{while(jobs.length)jobs.shift()();};
  return {get opens(){return calls.length;},calls,
    mutate(submissionId){detailLink=submissionId?`https://leetcode.com/submissions/detail/${submissionId}/`:null;observe([{addedNodes:[{nodeType:1,getAttribute:key=>key==='data-e2e-locator'?'submission-result':null,matches:()=>false}]}]);flush();},
    click(kind){const label=kind==='submit'?'Submit':'Run';const button={textContent:label,disabled:false};listeners.click({isTrusted:true,target:{closest:selector=>{
    if(fallbackButtons)return selector==='button'?button:null;
    return selector.includes('console-'+kind+'-button')?button:null;
  }}});flush();},result(text,{replace=false}={}){if(replace)result={textContent:text,className:fallbackVerdict?'font-medium text-green-s':''};else result.textContent=text;observe();flush();},navigate(){href='https://leetcode.com/problems/3sum/';observe();flush();},history(){pageEvents.popstate();flush();},shortcut(repeat=false){listeners.keydown({isTrusted:true,key:'Enter',ctrlKey:true,repeat});flush();}};
}
test('stale Accepted, Run and navigation never trigger recording',()=>{
  const f=fixture();f.result('Accepted');f.click('run');f.result('Accepted');f.history();assert.equal(f.opens,0);
  f.click('submit');f.result('Pending');f.navigate();f.result('Accepted');assert.equal(f.opens,0);
});
test('only a fresh submit transition to Accepted opens once',()=>{
  const f=fixture();f.click('submit');f.result('Accepted');assert.equal(f.opens,0);
  f.result('Pending');f.result('Accepted');assert.equal(f.opens,1);f.result('Accepted');assert.equal(f.opens,1);
});
test('failed verdicts, repeated shortcuts and Run during judging are ignored',()=>{
  for(const verdict of ['Wrong Answer','Runtime Error','Time Limit Exceeded']){const f=fixture();f.click('submit');f.result('Judging');f.result(verdict);f.result('Accepted');assert.equal(f.opens,0);}
  const f=fixture();f.shortcut(true);f.result('Pending');f.result('Accepted');assert.equal(f.opens,0);
  f.shortcut();f.result('Pending');f.click('run');f.result('Accepted');assert.equal(f.opens,0);
});
test('current LeetCode fallbacks detect a fresh Accepted result without visible judging',()=>{
  const f=fixture({fallbackButtons:true,fallbackVerdict:true});
  f.click('submit');f.result('Accepted',{replace:true});assert.equal(f.opens,1);
});
test('fallback verdict text alone never opens a stale Accepted result',()=>{
  const f=fixture({fallbackButtons:true,fallbackVerdict:true});
  f.result('Accepted');assert.equal(f.opens,0);
});
test('an inserted result record reaches Accepted even when Submit was never recognized',()=>{
  const f=fixture();f.result('Accepted');f.mutate(777);assert.equal(f.opens,1);
  f.mutate(777);assert.equal(f.opens,1);
});
test('inserted records without acceptance or identity never open the recorder',()=>{
  let f=fixture();f.result('Wrong Answer');f.mutate(777);assert.equal(f.opens,0);
  f=fixture();f.result('Accepted');f.mutate(null);assert.equal(f.opens,0);
});
test('a submission whose identity predates the page stays suppressed',()=>{
  const f=fixture({detail:'https://leetcode.com/submissions/detail/999/'});
  f.result('Accepted');f.mutate(999);assert.equal(f.opens,0);
});
test('records arriving while the panel build is in flight cannot double-build',()=>{
  const f=fixture();f.result('Accepted');f.mutate(777);f.mutate(778);assert.equal(f.opens,1);
});
test('modern /submissions/<id>/ URLs and deep-nested verdict insertions still open cleanly',()=>{
  let currentHref='https://leetcode.com/problems/two-sum/description/';
  let observe,calls=[],resultNode={textContent:'Accepted',className:'text-sd-green-600 font-semibold',getAttribute:()=>null,matches:()=>false};
  let subLinkHref=null;
  const doc={
    get location(){return {href:currentHref};},
    documentElement:{},
    querySelectorAll:selector=>selector==='span, div'?[resultNode]:[],
    querySelector:selector=>{
      if(selector.includes('/submissions/detail/'))return null;
      if(selector.includes('/submissions/'))return subLinkHref?{getAttribute:key=>key==='href'?subLinkHref:null}:null;
      return null;
    },
    addEventListener(){},
  };
  const jobs=[];
  const page={get location(){return {href:currentHref};},setTimeout:fn=>{jobs.push(fn);return jobs.length;},clearTimeout(){},addEventListener(){}};
  const runtime={sendMessage:msg=>{calls.push(msg.type);return new Promise(()=>{});}};
  const context=vm.createContext({URL,Date,MutationObserver:class{constructor(fn){observe=fn;}observe(){}disconnect(){}}});
  for(const name of ['adapters/leetcode.js','capture.js'])vm.runInContext(readFileSync(new URL('../apps/extension/src/'+name,import.meta.url),'utf8'),context);
  context.DsaCapture.start(doc,page,runtime);
  currentHref='https://leetcode.com/problems/two-sum/submissions/1482938123/';
  subLinkHref='/problems/two-sum/submissions/1482938123/';
  observe([{addedNodes:[{nodeType:1,getAttribute:()=>null,matches:()=>false,querySelector:()=>null,contains:node=>node===resultNode}]}]);
  while(jobs.length)jobs.shift()();
  assert.equal(calls.length,1);
});
