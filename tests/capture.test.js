import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { captureInput } from '../apps/api/src/domain.js';
import { readRecallResponse } from '../apps/extension/src/import-request.js';
import { recallRuntime } from '../apps/extension/src/runtime-config.js';
import {notifyPracticeChanged} from '../apps/extension/src/practice-notifications.js';
const read = path => readFileSync(new URL('../apps/extension/src/'+path,import.meta.url),'utf8');
const problem={url:'https://leetcode.com/problems/two-sum/',platform:'leetcode',problemId:'two-sum'};
const payload={requestId:'00000000-0000-4000-8000-000000000001',url:problem.url,title:'Two Sum',difficulty:'easy',topics:['Array','Hash Table'],selectedTopics:[],assistance:'hint',attemptedAt:'2025-01-01T00:00:00.000Z'};
function worker(fetcher,storage={},account) {
  let listener;
  const notifications=[];
  const context=vm.createContext({URL,AbortSignal,readRecallResponse,recallRuntime,notifyPracticeChanged,fetch:fetcher,trustedPage:sender=>sender.id==='test',recallAccount:account||{scope:async()=>'local',assertScope:async()=>'local',key:(_scope,key)=>key,request:(path,options)=>fetcher('http://127.0.0.1:3001/api'+path,options)},chrome:{
    tabs:{async query(){return [{id:3,url:recallRuntime.websiteOrigin+'/#/dashboard'}];},async sendMessage(id,message){notifications.push({id,message});}},
    storage:{local:{async get(key){return key===null?{...storage}:Object.fromEntries((Array.isArray(key)?key:[key]).map(k=>[k,storage[k]]));},async set(data){Object.assign(storage,data);},async remove(key){delete storage[key];}}},
    runtime:{id:'test',getURL:path=>'chrome-extension://test/'+path,onMessage:{addListener(fn){listener=fn;}}},
  }});
  context.recallAccount.localScope=async expected=>expected===undefined?context.recallAccount.scope():context.recallAccount.assertScope(expected);
  vm.runInContext(read('adapters/leetcode.js'),context);
  vm.runInContext(read('service-worker.js').replace(/^import .*;\r?$/gm,''),context);
  return {context,storage,notifications,send(message,sender={id:'test',frameId:0,tab:{id:1},url:problem.url}) {return new Promise(resolve=>listener(message,sender,resolve));}};
}

test('only confirmed capture saves and reconciliations notify Recall tabs',async()=>{
  const failed=worker(async()=>{throw new Error('offline');});
  assert.equal((await failed.send({type:'SAVE_CAPTURE',problem,payload})).saved,false);
  assert.deepEqual(failed.notifications,[]);
  const saved=worker(async()=>Response.json({attempt:{id:payload.requestId}}));
  assert.equal((await saved.send({type:'SAVE_CAPTURE',problem,payload})).saved,true);
  assert.deepEqual(saved.notifications,[{id:3,message:{type:'RECALL_PRACTICE_CHANGED',owner:'local',changeId:payload.requestId}}]);
  const reconciled=worker(async()=>Response.json({status:'saved'}),{['recall-pending:'+problem.url]:payload});
  assert.equal((await reconciled.send({type:'RECONCILE_CAPTURE',problem})).status,'saved');
  assert.equal(reconciled.notifications.length,1);
  const missing=worker(async()=>Response.json({status:'missing'}),{['recall-pending:'+problem.url]:payload});
  assert.equal((await missing.send({type:'RECONCILE_CAPTURE',problem})).status,'missing');
  assert.deepEqual(missing.notifications,[]);
});
test('worker isolates pending recordings and rejects stale account captures',async()=>{
  let scope='a';let requests=0;const storage={['recall-pending:'+problem.url]:payload};
  const account={scope:async()=>scope,assertScope:async expected=>{if(expected!==scope)throw new Error('Account changed');return scope;},key:(owner,key)=>`recall-user:${owner}:${key}`,request:async()=>{requests++;throw new Error('offline');}};
  const ui=worker(()=>assert.fail('Unexpected request'),storage,account);
  await ui.send({type:'SAVE_CAPTURE',problem,payload,workspaceScope:'a'});
  assert.equal(requests,1);assert.equal((await ui.send({type:'GET_PENDING_CAPTURE',problem})).pending.requestId,payload.requestId);
  scope='b';assert.equal((await ui.send({type:'GET_PENDING_CAPTURE',problem})).pending,null);
  assert.match((await ui.send({type:'SAVE_CAPTURE',problem,payload,workspaceScope:'a'})).error,/account changed/i);assert.equal(requests,1);
  const page={id:'test',url:'chrome-extension://test/setup.html'};
  assert.equal((await ui.send({type:'LIST_RECORDINGS'},page)).records.length,0);
  scope='a';assert.equal((await ui.send({type:'LIST_RECORDINGS'},page)).records.length,1);
  assert.ok(storage['recall-pending:'+problem.url]);
});
test('capture maps only problem topics; skipped selections use inferred defaults',()=>{
  const input=captureInput(payload);
  assert.deepEqual(input.providerTopics,['Array','Hash Table']);
  assert.deepEqual(input.attempt.patternSlugs,['arrays-hashing','hash-table']);
  assert.equal(input.attempt.patternSource,'inferred');
  assert.equal(input.problem.difficulty,'easy');
  const selectedHash=captureInput({...payload,selectedTopics:['Hash Table']});
  assert.equal(selectedHash.attempt.patternSource,'explicit');
  assert.deepEqual(selectedHash.attempt.patternSlugs,['hash-table']);
  assert.deepEqual(captureInput({...payload,topics:[]}).problem.patternSlugs,['uncategorized']);
  assert.throws(()=>captureInput({...payload,selectedTopics:['Trees']}),{status:400});
  assert.throws(()=>captureInput({...payload,url:'https://evil.test/'}),{status:400});
  assert.throws(()=>captureInput({...payload,assistance:''}),{status:400});
});
test('worker uses a fixed API destination and persists the exact draft before sending',async()=>{
  let ui;
  ui=worker(async(url,options)=>{
    assert.equal(url,'http://127.0.0.1:3001/api/capture');assert.equal(options.credentials,'omit');
    assert.deepEqual(ui.storage['recall-pending:'+problem.url],payload);
    return {ok:true,json:async()=>({attempt:{id:payload.requestId}})};
  });
  assert.equal((await ui.send({type:'SAVE_CAPTURE',problem,payload})).saved,true);
  assert.equal(Object.keys(ui.storage).length,0);
});
test('offline draft survives worker restart and retries without a new request ID',async()=>{
  const storage={};const failed=worker(async()=>{throw new Error('offline');},storage);
  assert.equal((await failed.send({type:'SAVE_CAPTURE',problem,payload})).saved,false);
  const restarted=worker(async(_url,options)=>{
    assert.equal(JSON.parse(options.body).requestId,payload.requestId);
    return {ok:true,json:async()=>({attempt:{id:payload.requestId}})};
  },storage);
  assert.equal((await restarted.send({type:'GET_PENDING_CAPTURE',problem})).pending.requestId,payload.requestId);
  const changed=await restarted.send({type:'SAVE_CAPTURE',problem,payload:{...payload,assistance:'solution'}});
  assert.equal(changed.saved,false);
  assert.equal((await restarted.send({type:'SAVE_CAPTURE',problem,payload})).saved,true);
});
test('invalid senders cannot read drafts or ask the worker to write',async()=>{
  const ui=worker(()=>assert.fail('No fetch expected'));
  for(const sender of [{},{id:'other',frameId:0,tab:{id:1},url:problem.url},{id:'test',frameId:1,tab:{id:1},url:problem.url},{id:'test',frameId:0,tab:{id:1},url:'https://leetcode.com/problems/3sum/'}]) {
    assert.equal((await ui.send({type:'SAVE_CAPTURE',problem,payload},sender)).saved,false);
  }
});
test('editable choices and distinct Accepted events persist across worker restarts',async()=>{
  const storage={},ui=worker(()=>assert.fail('Drafts do not use the network'),storage);
  const draft={assistance:'hint',practiceUnit:'hashing',attemptedAt:payload.attemptedAt};
  assert.equal((await ui.send({type:'SAVE_EDITABLE_DRAFT',problem,draft})).kept,true);
  const evidence={captureSource:'accepted',eventId:'123',submissionId:'123',attemptedAt:payload.attemptedAt};
  await ui.send({type:'QUEUE_CAPTURE',problem,evidence});await ui.send({type:'QUEUE_CAPTURE',problem,evidence});
  await ui.send({type:'QUEUE_CAPTURE',problem,evidence:{...evidence,eventId:'124',submissionId:'124'}});
  const restarted=worker(()=>assert.fail('No network'),storage),state=await restarted.send({type:'GET_PENDING_CAPTURE',problem});
  assert.equal(state.draft.assistance,'hint');assert.equal(state.queue.length,2);
  assert.match((await restarted.send({type:'SHIFT_CAPTURE',problem})).error,/editable recording is already open/);
  delete storage['recall-draft:'+problem.url];
  assert.equal((await restarted.send({type:'SHIFT_CAPTURE',problem})).queue[0].submissionId,'124');
  const transferred=await restarted.send({type:'GET_PENDING_CAPTURE',problem});assert.equal(transferred.draft.submissionId,'123');assert.equal(transferred.draft.attemptedAt,payload.attemptedAt);
});
test('queues reject malformed evidence and storage without dropping saved events',async()=>{
  const ui=worker(()=>assert.fail('No network'));
  assert.match((await ui.send({type:'QUEUE_CAPTURE',problem,evidence:{captureSource:'accepted',attemptedAt:payload.attemptedAt}})).error,/Invalid submission evidence/);
  ui.storage['recall-queue:'+problem.url]={bad:true};assert.match((await ui.send({type:'SHIFT_CAPTURE',problem})).error,/queue is invalid/);assert.deepEqual(ui.storage['recall-queue:'+problem.url],{bad:true});
});
test('background flush replays a pending recording with its stored request ID',async()=>{
  const owner='fa631c58-72ad-4a67-89d8-f6a4ae5d1641',key=`recall-user:${owner}:recall-pending:${problem.url}`,storage={[key]:{...payload,submissionId:'777'}},requests=[];
  const account={scope:async()=>owner,assertScope:async expected=>{if(expected!==owner)throw new Error('Account changed');return owner;},key:(owned,name)=>`recall-user:${owned}:${name}`,request:async(path,options)=>{requests.push({path,body:JSON.parse(options.body)});return Response.json({attempt:{id:payload.requestId}});}};
  const ui=worker(()=>assert.fail('Unexpected fetch'),storage,account);
  assert.equal((await ui.send({type:'FLUSH_PENDING'},{id:'test',url:'chrome-extension://test/setup.html'})).kept,true);
  assert.equal(requests.length,1);assert.equal(requests[0].path,'/capture');assert.equal(requests[0].body.requestId,payload.requestId);
  assert.equal(storage[key],undefined);
  assert.deepEqual([...storage[`recall-user:${owner}:recall-seen:${problem.url}`]],['777']);
  assert.equal((await ui.send({type:'FLUSH_PENDING'},{id:'test',url:'chrome-extension://test/setup.html'})).kept,true);
});
test('flush keeps recordings when the API is down or the account changed',async()=>{
  const key=`recall-pending:${problem.url}`,storage={[key]:payload};
  const offline=worker(async()=>{throw new TypeError('offline');},storage);
  await offline.send({type:'FLUSH_PENDING'},{id:'test',url:'chrome-extension://test/setup.html'});
  assert.deepEqual(storage[key],payload);
  const ownerKey=`recall-user:fa631c58-72ad-4a67-89d8-f6a4ae5d1641:recall-pending:${problem.url}`;
  const changed=worker(()=>assert.fail('No fetch expected'),{[ownerKey]:payload},{scope:async()=>'local',assertScope:async expected=>{if(expected!==undefined&&expected!=='local')throw new Error('Recall account changed. Refresh this page before continuing.');return 'local';},key:(owned,name)=>owned==='local'?name:`recall-user:${owned}:${name}`,request:async()=>assert.fail('No fetch expected')});
  await changed.send({type:'FLUSH_PENDING'},{id:'test',url:'chrome-extension://test/setup.html'});
  assert.deepEqual(changed.storage[ownerKey],payload);
  assert.match((await changed.send({type:'FLUSH_PENDING'},{})).error,/Invalid flush sender/);
});
test('confirmed saves record the submission and mark it recorded for content scripts',async()=>{
  const storage={},saved=worker(async()=>Response.json({attempt:{id:payload.requestId}}),storage);
  assert.equal((await saved.send({type:'SAVE_CAPTURE',problem,payload:{...payload,submissionId:'777'}})).saved,true);
  assert.deepEqual([...storage['recall-seen:'+problem.url]],['777']);
  assert.equal((await saved.send({type:'GET_PENDING_CAPTURE',problem,submissionId:'777'})).recorded,true);
  assert.equal((await saved.send({type:'GET_PENDING_CAPTURE',problem,submissionId:'778'})).recorded,false);
  const old=await saved.send({type:'GET_PENDING_CAPTURE',problem});
  assert.equal(old.recorded,false);
});
test('unfinished or queued submissions stay eligible for a recording panel',async()=>{
  const storage={},ui=worker(async()=>{throw new Error('offline');},storage);
  const evidence={captureSource:'accepted',eventId:'777',submissionId:'777',attemptedAt:payload.attemptedAt};
  await ui.send({type:'QUEUE_CAPTURE',problem,evidence});
  assert.equal((await ui.send({type:'GET_PENDING_CAPTURE',problem,submissionId:'777'})).recorded,false);
  assert.equal((await ui.send({type:'SAVE_CAPTURE',problem,payload:{...payload,submissionId:'777'}})).saved,false);
  assert.equal((await ui.send({type:'GET_PENDING_CAPTURE',problem,submissionId:'777'})).recorded,false);
  const finished=worker(async()=>Response.json({attempt:{id:payload.requestId}}),storage);
  assert.equal((await finished.send({type:'SAVE_CAPTURE',problem,payload:{...payload,submissionId:'777'}})).saved,true);
  assert.equal((await finished.send({type:'GET_PENDING_CAPTURE',problem,submissionId:'777'})).recorded,true);
  assert.equal((storage['recall-queue:'+problem.url]||[]).length,0);
});
test('reconciliation clears only a confirmed identical saved request',async()=>{
  for(const status of ['saved','conflict','removed','missing']){
    const storage={['recall-pending:'+problem.url]:payload};
    const ui=worker(async(url)=>{assert.equal(url,'http://127.0.0.1:3001/api/capture/reconcile');return {ok:true,json:async()=>({status})};},storage);
    assert.equal((await ui.send({type:'RECONCILE_CAPTURE',problem})).status,status);
    assert.equal(Boolean(storage['recall-pending:'+problem.url]),status!=='saved');
  }
});
test('starting a separate recording requires a confirmed conflict and retains the old choices',async()=>{
  for(const status of ['saved','missing','conflict']){
    const storage={['recall-pending:'+problem.url]:payload};
    const ui=worker(async()=>({ok:true,json:async()=>({status})}),storage);
    const result=await ui.send({type:'RELEASE_CONFLICT',problem});
    assert.equal(Boolean(result.released),status==='conflict');
    assert.equal(Boolean(storage['recall-conflict:'+payload.requestId]),status==='conflict');
    assert.equal(Boolean(storage['recall-pending:'+problem.url]),status!=='conflict');
  }
});
test('definitive validation failures unlock editing; uncertain failures retain the draft',async()=>{
  for(const status of [400,503,409]) {
    const ui=worker(async()=>({ok:false,status,json:async()=>({error:'test failure'})}));
    const result=await ui.send({type:'SAVE_CAPTURE',problem,payload});
    assert.equal(result.saved,false);assert.equal(Boolean(result.editable),status===400);
    assert.equal(Object.keys(ui.storage).length,status===400?0:1);
  }
});

test('non-JSON server failures keep the pending recording and give usable recovery text',async()=>{
  const ui=worker(async()=>new Response('<html>gateway unavailable</html>',{status:502}));
  const result=await ui.send({type:'SAVE_CAPTURE',problem,payload});
  assert.equal(result.saved,false);assert.match(result.error,/temporarily unavailable/);assert.ok(!result.error.includes('<html>'));
  assert.deepEqual(ui.storage['recall-pending:'+problem.url],payload);
  const checked=await ui.send({type:'RECONCILE_CAPTURE',problem});assert.match(checked.error,/temporarily unavailable/);assert.ok(ui.storage['recall-pending:'+problem.url]);
});

test('a damaged conflict entry does not hide valid saved recordings',async()=>{
  const ui=worker(()=>assert.fail('Listing drafts must not use the API'),{['recall-conflict:broken']:null,['recall-pending:'+problem.url]:payload});
  const result=await ui.send({type:'LIST_RECORDINGS'},{id:'test',url:'chrome-extension://test/setup.html'});
  assert.equal(result.error,undefined);assert.equal(result.records.length,2);
  assert.ok(result.records.some(record=>record.url===problem.url));
});
test('topic extraction accepts LeetCode tag links only and deduplicates',()=>{
  const ui=worker(()=>{});const adapter=ui.context.DsaAdapters[0];
  const parentElement={firstElementChild:{textContent:'Topics'}};
  const doc={querySelectorAll:()=>[
    {href:'https://leetcode.com/tag/array/',textContent:'Array',parentElement},
    {href:'https://leetcode.com/tag/hash-table/',textContent:'Hash Table',parentElement},
    {href:'https://evil.test/tag/trees/',textContent:'Trees',parentElement},
    {href:'https://leetcode.com/tag/array/',textContent:'Array'},
  ]};
  assert.deepEqual(Array.from(adapter.getTopics(doc)),['Array','Hash Table']);
});
test('adapter recognizes Submit but excludes Run and repeated shortcuts',()=>{
  const adapter=worker(()=>{}).context.DsaAdapters[0];
  assert.equal(adapter.isSubmitShortcut({key:'Enter',ctrlKey:true}),true);
  assert.equal(adapter.isSubmitShortcut({key:'Enter',ctrlKey:true,repeat:true}),false);
  assert.equal(adapter.isSubmit({closest:()=>null}),false);
});


test('required topic classification chooses specialized tags and preserves provider evidence',()=>{
  const classified=captureInput({...payload,classification:{mode:'topics'},selectedTopics:['Array','Hash Table']});
  assert.equal(classified.problem.placementOverride,'hashing');
  assert.equal(classified.attempt.practiceUnit,'hashing');
  assert.equal(classified.attempt.approachSource,'confirmed');
  assert.deepEqual(classified.providerTopics,['Array','Hash Table']);
  assert.throws(()=>captureInput({...payload,classification:{mode:'topics'},selectedTopics:[]}),{status:400});
  assert.throws(()=>captureInput({...payload,classification:{mode:'topics'},selectedTopics:['Hash Table'],practiceUnit:'two-pointers'}),{status:400});
  assert.throws(()=>captureInput({...payload,topics:['Unrecognized Topic'],selectedTopics:['Unrecognized Topic'],classification:{mode:'topics'}}),{status:400});
});
test('selected traversals keep Tree context and disambiguate Graph techniques',()=>{
  const base={...payload,url:'https://leetcode.com/problems/classification-fixture/',classification:{mode:'topics'}};
  assert.equal(captureInput({...base,topics:['Tree','Depth-First Search','Breadth-First Search'],selectedTopics:['Depth-First Search']}).attempt.practiceUnit,'tree-dfs');
  assert.equal(captureInput({...base,topics:['Graph','Depth-First Search','Breadth-First Search'],selectedTopics:['Depth-First Search']}).attempt.practiceUnit,'graph-dfs');
  assert.equal(captureInput({...base,topics:['Graph','Depth-First Search','Breadth-First Search'],selectedTopics:['Breadth-First Search']}).attempt.practiceUnit,'graph-bfs');
  assert.equal(captureInput({...base,topics:['Graph','Depth-First Search','Breadth-First Search'],selectedTopics:['Depth-First Search','Breadth-First Search']}).attempt.practiceUnit,'graphs-general');
});
test('Other allows any learning pattern but rejects nonexistent and unclassified choices',()=>{
  const manual=captureInput({...payload,classification:{mode:'manual',unit:'interval-dp'},selectedTopics:[]});
  assert.equal(manual.problem.placementOverride,'interval-dp');
  assert.equal(manual.attempt.practiceUnit,'interval-dp');
  assert.equal(manual.attempt.patternSource,'explicit');
  for(const unit of ['other','not-a-pattern',null,''])assert.throws(()=>captureInput({...payload,classification:{mode:'manual',unit}}),{status:400});
  assert.throws(()=>captureInput({...payload,classification:{mode:'topics',unit:'hashing'},selectedTopics:['Hash Table']}),{status:400});
});
test('background save persists immediately, returns without waiting on the network, and syncs the tab on completion',async()=>{
  let releaseApi,apiStarted;
  const started=new Promise(resolve=>{apiStarted=resolve;});
  const storage={};
  const ui=worker(async()=>{apiStarted();await new Promise(resolve=>{releaseApi=resolve;});return Response.json({attempt:{id:payload.requestId,practiceUnit:'hashing'}});},storage);
  const queued=await ui.send({type:'SAVE_CAPTURE',problem,payload:{...payload,submissionId:'888'},background:true});
  assert.deepEqual({...queued},{saved:true,queued:true,requestId:payload.requestId,hasQueue:false});
  assert.equal(storage['recall-pending:'+problem.url].requestId,payload.requestId);
  assert.equal((await ui.send({type:'GET_PENDING_CAPTURE',problem,submissionId:'888'})).pending,null);
  assert.equal((await ui.send({type:'GET_PENDING_CAPTURE',problem,submissionId:'888'})).recorded,true);
  await started;
  releaseApi();
  await new Promise(resolve=>setTimeout(resolve,20));
  assert.equal(storage['recall-pending:'+problem.url],undefined);
  assert.deepEqual([...storage['recall-seen:'+problem.url]],['888']);
  assert.ok(ui.notifications.some(entry=>entry.id===1&&entry.message.type==='CAPTURE_SYNC_RESULT'&&entry.message.saved&&entry.message.practiceUnit==='hashing'));
  assert.ok(ui.notifications.some(entry=>entry.id===3&&entry.message.type==='RECALL_PRACTICE_CHANGED'));
});
