'use strict'
self.addEventListener('push',e=>{
 try{
  if(!e.data||e.data.arrayBuffer().byteLength>256)return
  const x=e.data.json()
  if(Object.keys(x).sort().join()!=='expires,id'||typeof x.id!=='string'||!/^[a-f0-9]{32}$/.test(x.id)||!Number.isSafeInteger(x.expires)||x.expires<=Date.now()||x.expires>Date.now()+300000)return
  e.waitUntil(self.registration.showNotification('Чешертон Local',{body:'Откройте Чешертон Local.',tag:x.id,renotify:false}))
 }catch{}
})
self.addEventListener('notificationclick',e=>e.notification.close())