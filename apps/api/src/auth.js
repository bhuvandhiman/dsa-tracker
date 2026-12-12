import { createHash } from 'node:crypto';
import { DomainError } from './domain.js';
import {normalizeProfileName,hasProfileName} from '../../shared/profile.js';
import {rememberVerifiedSession} from './owner-policy.js';

export function authSettings(env=process.env){
  const mode=env.AUTH_MODE || (env.SUPABASE_URL || env.SUPABASE_PUBLISHABLE_KEY?'supabase':'local');
  if(!['local','supabase'].includes(mode))throw new Error('AUTH_MODE must be local or supabase.');
  if(mode==='local')return {mode,configured:false};
  let url;
  try{url=new URL(env.SUPABASE_URL);}catch{throw new Error('Set a valid SUPABASE_URL before enabling accounts.');}
  if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||url.pathname!=='/')throw new Error('SUPABASE_URL must be an HTTPS project origin.');
  const key=env.SUPABASE_PUBLISHABLE_KEY;
  if(typeof key!=='string'||!key||/\s/.test(key)||key.startsWith('sb_secret_'))throw new Error('Set a Supabase publishable key, never a secret/service-role key.');
  if(key.split('.').length===3){try{if(JSON.parse(Buffer.from(key.split('.')[1],'base64url')).role!=='anon')throw new Error();}catch{throw new Error('Use the public anon or publishable key.');}}
  return {mode,configured:true,url:url.origin,key};
}

function tokenExpiryMs(authorization){
  const parts=authorization.slice(7).split('.');
  if(parts.length!==3)return Infinity;
  try{const exp=JSON.parse(Buffer.from(parts[1],'base64url').toString()).exp;return Number.isFinite(exp)?exp*1000:Infinity;}catch{return Infinity;}
}

export function createAuthenticator(settings,fetchImpl=fetch,{cacheTtlMs=0}={}){
  const cache=cacheTtlMs>0?new Map():null;
  return async request=>{
    const authorization=request.get('Authorization');
    if(!/^Bearer [^\s]{1,8192}$/.test(authorization||''))throw new DomainError(401,'Sign in to access your Recall workspace.');
    let cacheKey=null;
    if(cache){
      cacheKey=createHash('sha256').update(`${settings.url}\0${authorization}`).digest('hex');
      const hit=cache.get(cacheKey);
      if(hit&&hit.expiresAt>Date.now()){cache.delete(cacheKey);cache.set(cacheKey,hit);return hit.verified;}
      if(hit)cache.delete(cacheKey);
    }
    let response;
    try{response=await fetchImpl(`${settings.url}/auth/v1/user`,{headers:{Authorization:authorization,apikey:settings.key},signal:AbortSignal.timeout(8000),redirect:'error'});}catch{throw new DomainError(503,'Sign-in verification is unavailable. Please retry.');}
    if(!response.ok)throw new DomainError(response.status===429?429:response.status>=500?503:401,response.status===429?'Sign-in verification is busy. Wait briefly, then retry.':response.status>=500?'Sign-in verification is unavailable. Please retry.':'Your session expired. Please sign in again.');
    let user;try{user=await response.json();}catch{throw new DomainError(503,'Sign-in verification is unavailable. Please retry.');}
    const verified=verifiedUser(user);
    rememberVerifiedSession(request,user,settings,authorization);
    if(cache){
      const expiresAt=Math.min(Date.now()+cacheTtlMs,tokenExpiryMs(authorization)-1000);
      if(expiresAt>Date.now()){
        cache.set(cacheKey,{verified,expiresAt});
        if(cache.size>500)cache.delete(cache.keys().next().value);
      }
    }
    return verified;
  };
}

export function verifiedUser(user){
  if(!user||typeof user!=='object'||Array.isArray(user)||typeof user.id!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(user.id))throw new DomainError(503,'Sign-in verification returned an invalid account. Please retry.');
  if(!user.email_confirmed_at)throw new DomainError(401,'Verify your email before opening your workspace.');
  const name=typeof user.user_metadata?.full_name==='string'?normalizeProfileName(user.user_metadata.full_name.slice(0,100)):'';
  return {id:user.id.toLowerCase(),email:typeof user.email==='string'?user.email.slice(0,320):'',name:hasProfileName(name)?name:'',emailVerified:true,createdAt:typeof user.created_at==='string'&&Number.isFinite(Date.parse(user.created_at))?new Date(user.created_at).toISOString():null};
}
