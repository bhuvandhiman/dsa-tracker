import { requestError } from './import-request.js';
let workspaceScope=null;
export async function connection(){const result=await send({type:'RECALL_ACCOUNT_STATUS'});if(workspaceScope===null&&result.scope)workspaceScope=result.scope;return result;}
async function send(message){let result;try{result=await chrome.runtime.sendMessage({...message,workspaceScope});}catch{throw requestError('The extension connection was interrupted. Reload this import page to resume your checkpoint.',{code:'EXTENSION',retryable:false});}if(!result)throw requestError('The extension did not respond. Reload this page to resume.',{code:'EXTENSION'});if(result.error)throw requestError(result.error,result);return result;}
export async function api(path,options={}){return (await send({type:'RECALL_API',path,method:options.method||'GET',...(options.body!==undefined?{body:options.body}:{})})).data;}
