/* QA-only Chrome and API simulation. These pages never contact LeetCode or PostgreSQL. */
const fixtureChanges=new Set();
const initialSetup={installationId:'00000000-0000-4000-8000-000000000001',decision:'pending',offset:0};
let fixtureImporter;
const fixtureStorage={
  async get(keys){const result={};for(const key of Array.isArray(keys)?keys:[keys]){const raw=localStorage.getItem(key);result[key]=raw?JSON.parse(raw):key==='legacySetup'?initialSetup:undefined;}return result;},
  async set(values){for(const [key,value] of Object.entries(values)){localStorage.setItem(key,JSON.stringify(value));for(const listener of fixtureChanges)listener({[key]:{newValue:value}},'local');}},
  async remove(key){localStorage.removeItem(key);},
};
globalThis.chrome={storage:{local:fixtureStorage,onChanged:{addListener:listener=>fixtureChanges.add(listener),removeListener:listener=>fixtureChanges.delete(listener)}},
  runtime:{getURL:path=>location.origin+'/'+path,async sendMessage(message){
    if(message.type==='PING')return {status:'worker-ready',version:'UI fixture'};
    const account=JSON.parse(sessionStorage.getItem('fixture-account')||'null');
    if(message.type==='RECALL_ACCOUNT_STATUS')return {mode:'supabase',connected:Boolean(account),scope:account?.id||null,email:account?.email||''};
    if(message.type==='RECALL_OPEN_WEBSITE'){
      const next={id:'fa631c58-72ad-4a67-89d8-f6a4ae5d1641',email:'fixture@example.test'};
      sessionStorage.setItem('fixture-account',JSON.stringify(next));
      setTimeout(()=>{for(const listener of fixtureChanges)listener({'recall-account-session':{newValue:{user:next}}},'session');},0);return {opened:true};
    }
    if(!account)return {error:'Sign into your Recall account in extension Settings, then retry.'};
    if(message.workspaceScope!==undefined&&message.workspaceScope!==account.id)return {error:'Recall account changed. Refresh this page.'};
    if(message.type==='RECALL_IMPORT_ACTION'){
      const [{createImportController},{connectionAction}]=await Promise.all([import('/src/import-controller.js'),import('/src/connection-flow.js')]);
      const fixtureAccount={key:(scope,name)=>'fixture-user:'+scope+':'+name,async assertScope(owner){if(JSON.parse(sessionStorage.getItem('fixture-account')||'null')?.id!==owner)throw new Error('Recall account changed. Refresh this page.');return owner;},async localScope(owner){return this.assertScope(owner);},async request(path,options,owner){await this.assertScope(owner);const body=options.body?JSON.parse(options.body):null;return Response.json({completed:body?path==='/imports/recent'||body.complete===true:false,added:body?.problems?.length||0});}};
      fixtureImporter??=createImportController({account:fixtureAccount,chromeApi:globalThis.chrome});
      try{return {data:await connectionAction({action:message.action,owner:message.workspaceScope,account:fixtureAccount,chromeApi:globalThis.chrome,importer:fixtureImporter})};}catch(error){return {error:error.message};}
    }
    if(message.type==='RECALL_API'){
      if(message.path==='/ready')return {data:{status:'ready',account:'fixture-account'}};
      if(message.path==='/retention')return {data:{
        goal:{configured:true,profile:'interview',profileName:'Interview Focused',target:112,credited:45,actual:45,coverage:40.2,categories:[
          {slug:'dynamic-programming',target:16,credited:5},
          {slug:'graphs',target:14,credited:8},
          {slug:'arrays-hashing',target:14,credited:12},
          {slug:'trees',target:12,credited:5},
          {slug:'binary-search',target:8,credited:6},
        ]},
        categories:[
          {slug:'dynamic-programming',name:'Dynamic Programming',priority:52,summary:{displayStrength:48,strengthComponents:{experience:26,recentPractice:22},distinctSolved:5,reason:'Most practice here was one-time solves'},attention:'knapsack',children:[{slug:'knapsack',name:'0/1 Knapsack & subsets'}]},
          {slug:'graphs',name:'Graphs',priority:36,summary:{displayStrength:64,strengthComponents:{experience:40,recentPractice:24},distinctSolved:8,reason:'No practice here for 3 weeks'},attention:'topological-sort',children:[{slug:'topological-sort',name:'Topological sort'}]},
          {slug:'arrays-hashing',name:'Arrays & Hashing',priority:19,summary:{displayStrength:81,strengthComponents:{experience:46,recentPractice:35},distinctSolved:12,reason:'Practiced recently with repeat work'},attention:'hashing',children:[{slug:'hashing',name:'Hash maps & sets'}]},
          {slug:'trees',name:'Trees',priority:46,summary:{displayStrength:54,strengthComponents:{experience:34,recentPractice:20},distinctSolved:5,reason:'Build balanced coverage'},attention:'tree-dfs',children:[{slug:'tree-dfs',name:'Depth-first search'}]},
          {slug:'binary-search',name:'Binary Search',summary:{displayStrength:72,strengthComponents:{experience:42,recentPractice:30},distinctSolved:6,reason:'Practiced recently with repeat work'},attention:'binary-search-answer',children:[{slug:'binary-search-answer',name:'Search on answer'}]},
        ],
      }};
      if(message.path.startsWith('/pattern-problems'))return {data:{total:1,problems:[{externalId:'two-sum',title:'Two Sum',difficulty:'easy',practiced:true,historical:false,lastPracticedAt:new Date(Date.now()-2*86400000).toISOString()}]}};
      if(message.path==='/practice-context'&&message.method==='POST'&&message.body?.url)return {data:{practiceUnit:'hashing',units:[{slug:'hashing',category:'arrays-hashing',categoryName:'Arrays & Hashing',name:'Hash maps & sets'}]}};
      return {data:message.method==='POST'?{completed:message.path==='/imports/recent'||message.body.complete===true,added:1,alreadyPresent:0,excluded:0}:{completed:false}};
    }
    if(message.type==='LIST_RECORDINGS')return {records:[]};
    return {};
  }},
  tabs:{async query(){return [{id:1,active:true}];},async create({url}){location.href=url;},async sendMessage(_id,message){
    if(message.type==='GET_CURRENT_PROBLEM')return {status:'content-script-ready',problem:{platform:'leetcode',problemId:'two-sum',url:'https://leetcode.com/problems/two-sum/',title:'Two Sum',difficulty:'easy',topics:['Array','Hash Table']}};
    if(message.type==='READ_IMPORT_ACCOUNT')return {data:{username:'fixture-account'}};
    if(message.type==='GET_ACCOUNT_STATUS')return {username:'fixture-account'};
    if(message.type==='SHOW_RECORDER')return {opened:true};
    if(message.type==='SCAN_LEGACY_PROBLEMS')return {data:{username:'fixture-account',problems:[{slug:'two-sum'}]}};
    if(message.type==='READ_LEGACY_TOPICS')return {data:[{url:'https://leetcode.com/problems/two-sum/',title:'Two Sum',difficulty:'easy',topics:['Array','Hash Table']}]};
    if(message.type==='READ_RECENT_SUBMISSIONS')return {data:{username:'fixture-account',submissions:[]}};
    return {};
  }},
};
globalThis.fetch=async(url,options={})=>{
  const path=new URL(url,location.href).pathname;
  let data={completed:false};
  if(path.endsWith('/ready'))data={status:'ready',account:'fixture-account'};
  if(options.method==='POST')data={added:1,alreadyPresent:0,excluded:0};
  return {ok:true,json:async()=>data};
};
