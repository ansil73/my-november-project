import {timingSafeEqual} from 'node:crypto';
import {SignJWT,jwtVerify} from 'jose';

export type OwnerLoginEnv = {OWNER_LOGIN_KEY?:string; DB:D1Database};
const cookieName='__Host-marketscope-session';
const lifetime=2*60*60;
const encoder=new TextEncoder();
const validKey=(key:unknown):key is string=>typeof key==='string'&&/^[a-f0-9]{64}$/.test(key);
const cookie=(token:string,age=lifetime)=>`${cookieName}=${token}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${age}`;
function page(message='',status=200,loggedIn=false){
 const body=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>MarketScope | Private sign-in</title><style>body{margin:0;background:#111e18;color:#eef4ef;font:16px Arial,sans-serif;min-height:100vh;display:grid;place-items:center}main{width:min(380px,80vw);padding:36px;background:#1c2c23;border:1px solid #3a5142;border-radius:16px}h1{font-size:27px}p{line-height:1.6;color:#bfd0c3}label{display:block;margin:25px 0 9px}input,button{box-sizing:border-box;width:100%;padding:14px;border-radius:7px;font:inherit}input{border:1px solid #91ad9a;background:#f8faf8}button{margin-top:16px;background:#a1d7b5;color:#15281d;border:0;cursor:pointer}a{color:#b7e4c7}.error{color:#ffcbad}small{display:block;margin-top:24px;line-height:1.5;color:#adc0b2}</style><main><h1>MarketScope India</h1><p>Your private research workspace.</p>${message?`<p role="alert" class="error">${message}</p>`:''}${loggedIn?'<p>You are signed in.</p><a href="/">Open dashboard</a><form method="post" action="/logout"><button>Sign out</button></form>':'<form method="post" action="/login"><label for="key">Owner access key</label><input id="key" name="key" type="password" autocomplete="current-password" required minlength="64" maxlength="64"><button>Sign in</button></form><small>Use the private key you generated during setup. No payment account or Cloudflare Access subscription is needed for this login.</small>'}</main></html>`;
 return new Response(body,{status,headers:{'Content-Type':'text/html; charset=utf-8'}});
}
export async function readSession(request:Request,key:string){
 if(!validKey(key))return false;
 const token=request.headers.get('cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1);
 if(!token)return false;
 try{const {payload}=await jwtVerify(token,encoder.encode(key),{algorithms:['HS256'],issuer:'marketscope-owner',audience:new URL(request.url).origin,requiredClaims:['sub','iat','exp'],maxTokenAge:'2h'});return payload.sub==='owner'}catch{return false}
}
async function readForm(request:Request){
 const reader=request.body?.getReader();if(!reader)throw Error('body');let size=0;const chunks:Uint8Array[]=[];
 for(;;){const r=await reader.read();if(r.done)break;size+=r.value.length;if(size>1024){await reader.cancel();throw Error('size')}chunks.push(r.value)}
 const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length}
 return new URLSearchParams(new TextDecoder().decode(bytes));
}
export async function ownerLogin(request:Request,env:OwnerLoginEnv):Promise<Response|{userId:string;email:string}>{
 const key=env.OWNER_LOGIN_KEY;
 if(!validKey(key))return new Response('Owner login is not configured. Set OWNER_LOGIN_KEY to a generated 64-character hexadecimal key.',{status:503});
 const url=new URL(request.url);
 if(url.protocol!=='https:')return new Response('HTTPS required',{status:400});
 const signedIn=await readSession(request,key);
 if(url.pathname==='/login'||url.pathname==='/logout'){
  if(request.method==='GET')return page('',200,signedIn);
  if(request.method!=='POST')return new Response('Method not allowed',{status:405,headers:{Allow:'GET, POST'}});
  if(request.headers.get('origin')!==url.origin)return new Response('Cross-origin request rejected',{status:403});
  if(url.pathname==='/logout')return new Response(null,{status:303,headers:{Location:'/login','Set-Cookie':cookie('',0)}});
  if(!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded'))return new Response('Form required',{status:415});
  // One bounded counter: no attacker-controlled keys and no growing IP-address table.
  try{
   const window=Math.floor(Date.now()/60000);
   const row=await env.DB.prepare('INSERT INTO request_limits (user_id, window, count) VALUES (?, ?, 1) ON CONFLICT(user_id) DO UPDATE SET count = CASE WHEN window = excluded.window THEN count + 1 ELSE 1 END, window = excluded.window RETURNING count').bind('__owner_login__',window).first<{count:number}>();
   if(!row||row.count>10){const r=page('Too many sign-in attempts. Try again in one minute.',429);r.headers.set('Retry-After','60');return r}
  }catch{return page('Sign-in is temporarily unavailable. Try again later.',503)}
  let candidate:string|null;
  try{const form=await readForm(request);candidate=form.get('key');if(form.getAll('key').length!==1)throw Error('duplicate')}catch{return page('Invalid sign-in request.',400)}
  if(!validKey(candidate)||!timingSafeEqual(encoder.encode(candidate),encoder.encode(key)))return page('The access key is incorrect.',401);
  const token=await new SignJWT({}).setProtectedHeader({alg:'HS256'}).setSubject('owner').setIssuer('marketscope-owner').setAudience(url.origin).setIssuedAt().setExpirationTime('2h').sign(encoder.encode(key));
  return new Response(null,{status:303,headers:{Location:'/','Set-Cookie':cookie(token)}});
 }
 if(signedIn)return {userId:'owner',email:'owner@marketscope.local'};
 if(request.method==='GET'&&request.headers.get('accept')?.includes('text/html')&&!url.pathname.startsWith('/api/'))return new Response(null,{status:303,headers:{Location:'/login'}});
 return Response.json({error:'Sign in required'},{status:401});
}
