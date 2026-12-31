'use strict'
const Pair35=(()=>{
 const c=crypto.subtle,enc=s=>new TextEncoder().encode(s),rnd=n=>crypto.getRandomValues(new Uint8Array(n))
 const b64=a=>btoa(String.fromCharCode(...new Uint8Array(a))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
 function ok(v){if(!v)throw Error('invalid')}
 function raw(s,n){
  ok(typeof s==='string'&&s.length<10000&&/^[A-Za-z0-9_-]+$/.test(s))
  const a=Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),v=>v.charCodeAt(0))
  ok(b64(a)===s&&(!n||a.length===n));return a
 }
 function parse(s,keys){
  const x=JSON.parse(s);ok(x&&JSON.stringify(x)===s&&Object.keys(x).join()===keys);return x
 }
 const decode=a=>new TextDecoder('utf8',{fatal:true}).decode(a)
 const rsa={name:'RSA-OAEP',hash:'SHA-256'}
 const code=async s=>Array.from(new Uint8Array(await c.digest('SHA-256',enc(s))).slice(0,8),v=>v.toString(16).padStart(2,'0')).join('').toUpperCase()
 async function point(s){
  const p=raw(s,65);ok(p[0]===4);await c.importKey('raw',p,{name:'ECDH',namedCurve:'P-256'},false,[]);return p
 }
 async function invite(f){
  const h=parse(decode(raw(f)),'v,nonce,exp,vapid,rsa')
  ok(h.v===1&&Number.isSafeInteger(h.exp)&&h.exp>Date.now()&&h.exp<=Date.now()+300000)
  raw(h.nonce,32)
  const pub=await c.importKey('spki',raw(h.rsa),rsa,false,['encrypt'])
  ok(pub.algorithm.modulusLength===3072&&b64(pub.algorithm.publicExponent)==='AQAB')
  return {pub,vapid:await point(h.vapid),exp:h.exp,code:await code(f)}
 }
 async function check(s){
  ok(typeof s.endpoint==='string'&&/^https:\/\/fcm\.googleapis\.com\/fcm\/send\/[A-Za-z0-9_:-]{32,1024}$/.test(s.endpoint))
  ok(s.expirationTime===null||Number.isSafeInteger(s.expirationTime)&&s.expirationTime>Date.now())
  raw(s.auth,16);await point(s.p256dh)
 }
 async function seal(f,sub){
  const {pub,vapid,exp}=await invite(f)
  ok(b64(sub.options.applicationServerKey)===b64(vapid))
  const {endpoint,expirationTime,keys}=sub.toJSON()
  const body={endpoint,expirationTime:expirationTime??null,auth:keys.auth,p256dh:keys.p256dh}
  await check(body)
  const k=rnd(32),iv=rnd(12)
  try{
   const aes=await c.importKey('raw',k,'AES-GCM',false,['encrypt'])
   const wrapped=b64(await c.encrypt({name:rsa.name,label:enc(f)},pub,k))
   const ct=b64(await c.encrypt({name:'AES-GCM',iv,additionalData:enc(f)},aes,enc(JSON.stringify(body))))
   ok(Date.now()<exp)
   const file=JSON.stringify({v:1,iv:b64(iv),wrapped,ct})
   return {file,code:await code(file)}
  }finally{k.fill(0)}
 }
 async function create(now=Date.now){
  const v=await c.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify'])
  const r=await c.generateKey({...rsa,modulusLength:3072,publicExponent:new Uint8Array([1,0,1])},false,['decrypt','encrypt'])
  const exp=now()+300000
  const fragment=b64(enc(JSON.stringify({v:1,nonce:b64(rnd(32)),exp,vapid:b64(await c.exportKey('raw',v.publicKey)),rsa:b64(await c.exportKey('spki',r.publicKey))})))
  let key=r.privateKey,signer=v.privateKey,used=false,busy=false
  return {fragment,exp,code:await code(fragment),close(){used=true;key=signer=null},
   async confirm(file,phone,consent){
    ok(!used&&!busy&&signer&&key&&consent===true&&now()<exp&&typeof file==='string'&&file.length<8192)
    busy=true
    let k
    try{
     ok(phone===await code(file))
     const x=parse(file,'v,iv,wrapped,ct');ok(x.v===1)
     k=new Uint8Array(await c.decrypt({name:rsa.name,label:enc(fragment)},key,raw(x.wrapped,384)))
     ok(k.length===32)
     const aes=await c.importKey('raw',k,'AES-GCM',false,['decrypt'])
     const clear=await c.decrypt({name:'AES-GCM',iv:raw(x.iv,12),additionalData:enc(fragment)},aes,raw(x.ct))
     await check(parse(decode(clear),'endpoint,expirationTime,auth,p256dh'))
     ok(!used&&now()<exp);used=true;key=signer=null
     return true
    }finally{busy=false;k?.fill(0)}
   }}
 }
 return {create,invite,seal,b64}
})()
if(typeof module!=='undefined')module.exports=Pair35