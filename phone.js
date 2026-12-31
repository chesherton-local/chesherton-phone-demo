'use strict'
const el=id=>document.getElementById(id),btn=el('action'),link=el('download'),say=s=>el('status').textContent=s
let fragment=location.hash.slice(1),reg,sub
const badURL=location.protocol!=='https:'||location.search||window.top!==window
history.replaceState(null,'',location.pathname)
function clean(){
 if(link.hasAttribute('href'))URL.revokeObjectURL(link.href)
 link.removeAttribute('href');link.hidden=true;el('code').textContent=''
}
addEventListener('pagehide',clean)
function detach(){
 btn.disabled=false;btn.textContent='Отвязать телефон';el('label').hidden=true
 btn.onclick=async()=>{
  btn.disabled=true
  try{
   if(!await sub.unsubscribe()&&await reg.pushManager.getSubscription())throw Error()
   clean();await reg.unregister();say('Подписка удалена. Для повторной привязки нужна новая ссылка.')
  }catch{say('Проверьте разрешение уведомлений в настройках сайта.');btn.disabled=false}
 }
}
async function init(){
 if(badURL||!isSecureContext||!window.Notification||!window.PushManager||!navigator.serviceWorker||!crypto.subtle){
   say('Нужны HTTPS, уведомления и Web Push. Проверьте Яндекс Браузер или Chrome.');return
 }
 reg=await navigator.serviceWorker.getRegistration('./')
 if(reg&&reg.scope!==new URL('./',location.href).href)throw Error()
 if(reg&&(sub=await reg.pushManager.getSubscription())){say('Подписка уже существует. Для новой проверки сначала отвяжите телефон.');detach();return}
 const info=await Pair35.invite(fragment)
 say('Сравните код с экраном ПК до привязки.')
 el('code').textContent=info.code;el('label').hidden=false
 el('consent').onchange=()=>btn.disabled=!el('consent').checked
 btn.onclick=async()=>{
  if(!el('consent').checked||Date.now()>=info.exp){say('Нужна новая ссылка.');return}
  btn.disabled=true;el('consent').disabled=true
  try{
   if(await Notification.requestPermission()!=='granted')throw Error()
   await navigator.serviceWorker.register('./sw.js',{scope:'./'})
   reg=await navigator.serviceWorker.ready
   if(Date.now()>=info.exp||reg.scope!==new URL('./',location.href).href||await reg.pushManager.getSubscription())throw Error()
   sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:info.vapid})
   const result=await Pair35.seal(fragment,sub)
   fragment=''
   link.href=URL.createObjectURL(new Blob([result.file],{type:'application/octet-stream'}))
   link.hidden=false;el('code').textContent=result.code
   say('Перенесите файл на ПК и введите там этот новый код. Доставка не подключена.')
   detach()
  }catch{
   clean()
   if(sub){try{if(!await sub.unsubscribe())detach()}catch{detach()}}
   say('Привязка не завершена. Проверьте разрешение и поддержку службы браузера. Нужна новая ссылка.')
  }
 }
}
init().catch(()=>say('Ссылка отсутствует, повреждена или устарела. Создайте её на ПК.'))