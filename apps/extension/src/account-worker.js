import { createAccountClient } from './account-client.js';
import { recallRuntime } from './runtime-config.js';
import { connectionAction, openRecallWebsite } from './connection-flow.js';
import { readRecallResponse } from './import-request.js';
import { createImportController } from './import-controller.js';
import { notifyPracticeChanged } from './practice-notifications.js';
export const recallAccount=createAccountClient(chrome,undefined,undefined,{persistConfig:true});
const importer=createImportController({account:recallAccount,chromeApi:chrome,onChanged:scope=>notifyPracticeChanged(chrome,scope)});
export function trustedPage(sender){return sender.id===chrome.runtime.id&&['setup.html','popup.html'].some(page=>sender.url?.split('#')[0]===chrome.runtime.getURL(page));}
function trustedWebsite(sender){
  if(sender.id!==chrome.runtime.id||sender.frameId!==0||!Number.isInteger(sender.tab?.id))return false;
  try{return new URL(sender.url).origin===recallRuntime.websiteOrigin;}catch{return false;}
}
chrome.runtime.onMessage.addListener((message,sender,respond)=>{
  if(message?.type==='RECALL_WEBSITE_ACTION'){
    if(!trustedWebsite(sender)){respond({error:'Connect from the configured Recall website.'});return;}
    if(!['STATUS','START_IMPORT','PAUSE_IMPORT','CHECK_LEETCODE'].includes(message.action)||typeof message.owner!=='string'){respond({error:'Sign into Recall to connect.'});return;}
    connectionAction({action:message.action,owner:message.owner,account:recallAccount,chromeApi:chrome,importer}).then(data=>respond({data}),error=>respond({error:error.message}));return true;
  }
  if(message?.type==='RECALL_IMPORT_ACTION'){
    if(!trustedPage(sender)||!['STATUS','START_IMPORT','PAUSE_IMPORT'].includes(message.action)){respond({error:'Open Recall to manage imports.'});return;}
    connectionAction({action:message.action,owner:message.workspaceScope,account:recallAccount,chromeApi:chrome,importer}).then(data=>respond({data}),error=>respond({error:error.message}));return true;
  }
  if(message?.type==='RECALL_WEBSITE_SESSION'){
    if(!trustedWebsite(sender)){respond({error:'Connect from the configured Recall website.'});return;}
    const operation=message.accessToken===null?recallAccount.disconnectWebsite(message.owner):recallAccount.connectWebsite(message.accessToken,message.owner,message.refreshToken);
    operation.then(respond,error=>respond({error:error.message||'Website connection failed.'}));return true;
  }
  if(!['RECALL_ACCOUNT_STATUS','RECALL_OPEN_WEBSITE','RECALL_API'].includes(message?.type))return;
  if(!trustedPage(sender)){respond({error:'Open Recall extension Settings to manage your account.'});return;}
  const run=async()=>{
    if(message.type==='RECALL_ACCOUNT_STATUS')return recallAccount.status();
    if(message.type==='RECALL_OPEN_WEBSITE')return openRecallWebsite(chrome,recallRuntime.websiteOrigin);
    const scope=await recallAccount.assertScope(message.workspaceScope);
    const allowedRead=(/^\/(ready|retention)$/.test(message.path||'')||/^\/pattern-problems\?q=[a-z0-9-]+&limit=5$/.test(message.path||''))&&message.method==='GET';
    const allowedContext=message.path==='/practice-context'&&message.method==='POST';
    const allowedImport=/^\/imports\/(legacy|recent)(\/[a-f0-9-]{36})?$/.test(message.path||'')&&['GET','POST'].includes(message.method);
    if(!allowedRead&&!allowedContext&&!allowedImport)throw new Error('Invalid extension request.');
    const response=await recallAccount.request(message.path,{method:message.method,headers:{'Content-Type':'application/json'},...(message.body!==undefined?{body:JSON.stringify(message.body)}:{})},scope),data=await readRecallResponse(response);
    await recallAccount.localScope(scope);return {data};
  };
  run().then(respond,error=>respond({error:error.message||'Recall account connection failed.',code:error.code,status:error.status,retryable:error.retryable===true,retryAfter:error.retryAfter||0}));return true;
});
