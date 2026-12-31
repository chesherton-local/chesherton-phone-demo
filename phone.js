'use strict'
const el=id=>document.getElementById(id),btn=el('action'),link=el('download'),say=s=>el('status').textContent=s
let fragment=location.hash.slice(1),reg,sub,stage='I01 · Ссылка отсутствует или повреждена.',closed=false
const badURL=location.protocol!=='https:'||location.search||window.top!==window
history.replaceState(null,'',location.pathname)
const scope=new URL('./',location.href).href
const expired='I02 · Приглашение устарело. Создайте новое на ПК.'
const denied='N01 · Уведомления запрещены. Проверьте разрешения сайта и браузера в Android.'
const manual=' Если отвязка недоступна, запретите уведомления сайта и очистите его данные в браузере.'
function fail(s){stage=s;throw Error()}
function fresh(info){
 if(closed)fail('I03 · Страница закрыта.')
 if(Date.now()>=info.exp)fail(expired)
}
async function wait(p,code){
 let t
 try{return await Promise.race([p,new Promise((_,reject)=>{
  t=setTimeout(()=>{stage=code+' · Время ожидания истекло.';reject(Error())},15000)
 })])}finally{clearTimeout(t)}
}
function clean(){
 if(link.hasAttribute('href'))URL.revokeObjectURL(link.href)
 link.removeAttribute('href');link.hidden=true;el('code').textContent=''
}
addEventListener('pagehide',()=>{closed=true;fragment='';clean()})
function detach(reason=''){
 btn.disabled=false;btn.textContent='Отвязать телефон';el('label').hidden=true
 btn.onclick=async()=>{
  btn.disabled=true
  try{
   if(!await wait(sub.unsubscribe(),'R01')&&await wait(reg.pushManager.getSubscription(),'R01'))throw Error()
   clean();say(reason+' R00 · Подписка удалена. Для повторной привязки нужна новая ссылка.')
   try{await wait(reg.unregister(),'R02')}catch{say(reason+' R02 · Подписка удалена. Остановка обработчика не подтверждена.')}
  }catch{say(reason+' R01 · Отвязка не подтверждена.'+manual);btn.disabled=false}
 }
}
function check(r){
 if(!r||r.scope!==scope)fail('W03 · Область действия обработчика не совпадает.')
}
async function existing(){
 check(reg)
 stage='P00 · Не удалось проверить подписку.'
 sub=await wait(reg.pushManager.getSubscription(),'P00T')
 if(sub){say('P01 · Подписка уже существует. Для новой проверки сначала отвяжите телефон.');detach();return true}
}
async function init(){
 if(badURL||!isSecureContext||!window.Notification||!window.PushManager||!navigator.serviceWorker||!crypto.subtle){
  say('B01 · Нужны HTTPS, уведомления и Web Push. Проверьте Яндекс Браузер или Chrome.');return
 }
 stage='W00 · Не удалось проверить обработчик сайта.'
 reg=await wait(navigator.serviceWorker.getRegistration('./'),'W00T')
 if(reg&&await existing())return
 stage='I01 · Ссылка отсутствует или повреждена. Создайте новую на ПК.'
 if(fragment.length>2000)throw Error()
 let info
 try{info=await Pair35.invite(fragment)}catch{
  let exp
  try{exp=JSON.parse(atob(fragment.replaceAll('-','+').replaceAll('_','/'))).exp}catch{}
  if(Number.isSafeInteger(exp)&&exp<=Date.now())fail(expired)
  throw Error()
 }
 say('Сравните код с экраном ПК до привязки.')
 el('code').textContent=info.code;el('label').hidden=false
 el('consent').onchange=()=>btn.disabled=!el('consent').checked
 btn.onclick=async()=>{
  if(btn.disabled||!el('consent').checked)return
  btn.disabled=true;btn.onclick=null;el('consent').disabled=true
  try{
   fresh(info)
   stage='N03 · Браузер не смог запросить разрешение.'
   if(Notification.permission==='denied')fail(denied)
   const perm=await Notification.requestPermission()
   if(perm==='denied')fail(denied)
   if(perm==='default')fail('N02 · Разрешение не выбрано. Запрос мог быть закрыт.')
   if(perm!=='granted')throw Error()
   fresh(info)
   stage='W01 · Не удалось зарегистрировать обработчик уведомлений.'
   say('W01 · Регистрация обработчика…')
   check(await wait(navigator.serviceWorker.register('./sw.js',{scope:'./'}),'W01T'))
   stage='W02 · Обработчик уведомлений не готов.'
   say('W02 · Ожидание готовности…')
   reg=await wait(navigator.serviceWorker.ready,'W02T')
   fresh(info)
   if(await existing())return
   fresh(info)
   say('P02 · Создание подписки…')
   try{sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:info.vapid})}
   catch(e){
    if(e?.name==='NotAllowedError')fail('P03 · Браузер запретил подписку. Проверьте разрешения.')
    if(e?.name==='AbortError')fail('P04 · Создание подписки прервано браузером.')
    if(e?.name==='NotSupportedError')fail('P05 · Этот браузер не поддерживает такую подписку.')
    fail('P06 · Служба браузера не создала подписку.')
   }
   if(!sub)fail('P07 · Браузер не вернул подписку.')
   fresh(info)
   stage='F01 · Некорректный адрес службы подписки.'
   const endpoint=sub.toJSON().endpoint
   if(typeof endpoint!=='string')throw Error()
   if(new URL(endpoint).hostname!=='fcm.googleapis.com')fail('F02 · Браузер выбрал несовместимую службу уведомлений.')
   if(!/^https:\/\/fcm\.googleapis\.com\/fcm\/send\/[A-Za-z0-9_:-]{32,1024}$/.test(endpoint))fail('F03 · Формат адреса FCM несовместим.')
   stage='K01 · Ключ подписки не совпадает с приглашением или недоступен.'
   if(Pair35.b64(sub.options.applicationServerKey)!==Pair35.b64(info.vapid))throw Error()
   stage='K02 · Не удалось проверить или зашифровать подписку.'
   const result=await Pair35.seal(fragment,sub)
   fresh(info);fragment=''
   stage='D01 · Браузер не смог подготовить файл.'
   link.href=URL.createObjectURL(new Blob([result.file],{type:'application/octet-stream'}))
   link.hidden=false;el('code').textContent=result.code
   say('D00 · Файл создан. Сохраните его, перенесите на ПК и введите там новый код. Доставка не подключена.')
   detach()
  }catch{
   const reason=stage.startsWith('K02')&&Date.now()>=info.exp?expired:stage
   fragment='';clean();el('label').hidden=true;say(reason)
   if(sub){
    try{
     if(!await wait(sub.unsubscribe(),'R01'))throw Error()
     say(reason+' Подписка отменена.')
    }catch{say(reason+' R01 · Отвязка не подтверждена.'+manual);detach(reason)}
   }else if(reason.startsWith('P'))say(reason+manual)
  }
 }
}
init().catch(()=>say(stage))