'use strict'
const $=id=>document.getElementById(id)
const page=$('page'),sheet=$('sheet'),box=$('inside')
const el=(tag,text='',cls='')=>{const e=document.createElement(tag);e.className=cls;e.textContent=text;return e}
const add=(root,tag,text,cls)=>root.appendChild(el(tag,text,cls))
function button(root,label,click,cls){const b=add(root,'button',label,cls);b.type='button';b.onclick=click;return b}
function link(root,label,url){const a=add(root,'a',label);a.href=url;a.rel='noreferrer noopener';return a}
const day=()=>new Date(Date.now()+10800000).toISOString().slice(0,10)
const shift=(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10)
const monday=d=>shift(d,-((new Date(d).getUTCDay()+6)%7))
const short=d=>d.slice(5,10).split('-').reverse().join('.')
const stamp=d=>new Date(d).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})
let pack,current,week,filter='all',started=false
const intro='Ассаляму алейкум! Отправляем вам еженедельный отчёт школы «Шарифа»'
const message=s=>intro+' за '+short(pack.start)+' – '+short(pack.end)+'. Ученик — '+s.name+' В отчёте вы найдёте оценки и посещаемость по датам.'
const chatLink=s=>'https://wa.me/'+s.contact+'?text='+encodeURIComponent(message(s))
const modeKey='sharifa-send-method'
const android=/Android/i.test(navigator.userAgent)||navigator.userAgentData?.platform==='Android'
function viaChat(){return !android&&localStorage.getItem(modeKey)==='chat'}
function directTicket(s){return directTicketFor(current,s)}
const handedOff=new Set()
function launchBusiness(uri){location.href=uri}
function directChat(s,inQueue=false){
 if(s.hold||sent(s)||needsCheck(s)||!android||!/^7\d{10}$/.test(s.contact))return false
 const ticket=directTicket(s)
 const fallback=new URL('./install.html',location.href)
 const uri=ticket
  ?'intent://send#Intent;scheme=sharifa-report;package=ru.sharifa.feedback;S.ticket='+ticket+';S.client=business;S.browser_fallback_url='+encodeURIComponent(fallback.href)+';end'
  :'intent://send?phone='+s.contact+'#Intent;scheme=whatsapp;package=com.whatsapp.w4b;end'
 if(sheet.open)sheet.close()
 launchBusiness(uri)
 if(!inQueue&&ticket&&!sent(s)&&!handedOff.has(sentKey(s))){
  handedOff.add(sentKey(s))
  listGroup()
 }
 return true
}
function copyAndChat(s,reports){
 if(sent(s))return
 if(reports.length!==1||!navigator.clipboard?.write||!window.ClipboardItem)return share(s,reports)
 started=true
 const group=current
 const item=new ClipboardItem({'image/png':reports[0].file})
 navigator.clipboard.write([item]).then(()=>{
  if(current!==group||sent(s)||!canSend(s))return
  confirmation(s)
  if(android)businessNumber(s)
  else location.href=chatLink(s)
 },()=>{if(current===group)details(s,'Не удалось скопировать PNG. Можно передать его через меню телефона.')}).finally(()=>{started=false})
}
function chooseAction(s){
 if(s.hold||sent(s)||needsCheck(s))return details(s)
 if(android){
  if(canQueue(s)){
   if(queueState().pending===s.id)return showQueue()
   return beginBatch([s])
  }
  directChat(s);return
 }
 if(started)return
 if(sent(s)||warning(s))return details(s)
 const reports=prepare(s)
 if(viaChat()||!navigator.canShare?.({files:reports.map(r=>r.file)}))return copyAndChat(s,reports)
 return share(s,reports)
}
// A pupil has one weekly mark, even after a transfer or a family run.
// Keep reading group-scoped marks written before 4.6, including archived groups.
const markPrefix=()=>'feedback-v1:'+week+':'
const groupKey=(g,s)=>markPrefix()+g.id+':'+s.id
const sentKey=s=>markPrefix()+'student:'+s.id
let legacyWeek,legacyMarks
function legacyKeys(s){
 if(legacyWeek!==week){
  legacyMarks=new Map()
  const prefix=markPrefix()
  for(const key of Object.keys(localStorage)){
   if(!key.startsWith(prefix))continue
   const parts=key.slice(prefix.length).split(':')
   if(parts.length!==2||parts[0]==='student')continue
   if(!legacyMarks.has(parts[1]))legacyMarks.set(parts[1],[])
   legacyMarks.get(parts[1]).push(key)
  }
  legacyWeek=week
 }
 return legacyMarks.get(String(s.id))||[]
}
function markedKey(s){
 const key=sentKey(s)
 return localStorage.getItem(key)?key:legacyKeys(s).find(k=>localStorage.getItem(k))
}
function sent(s){const key=markedKey(s);return key?localStorage.getItem(key):null}
function count(g){return g.pupils.filter(sent).length}
function undoMark(s){
 if(byAttempt(s))localStorage.setItem(sentKey(s)+':retry',newSession())
 localStorage.setItem(sentKey(s)+':undo',newSession())
 for(const key of [sentKey(s),...legacyKeys(s)]){
  localStorage.removeItem(key);localStorage.removeItem(key+':auto');localStorage.removeItem(key+':attempt')
 }
}
function recipientLabel(s){return (s.guardianName||'Родитель')+' · +'+s.contact}
function warning(s){
 if(s.hold==='shared')return 'У номера разные опекуны. Исключён из очереди.'
 if(s.hold==='inactive')return 'Нет в активном списке филиала. Исключён из очереди.'
 if(s.hold)return 'Изменились данные в дневнике. Исключён из очереди.'
 if(current.status==='paused')return 'Группа на паузе.'
 if(current.days==='Расписание не задано'&&reportMissing(current,s))return 'Расписание ещё не задано.'
 if(!s.confirmed)return 'Проверьте зачисление в эту группу.'
 if(!s.contact)return 'В дневнике нет номера родителя.'
 if(day()!==pack.end&&!directTicket(s))return 'Архив. Доступен только чат.'
 const lessons=s.lessons.filter(t=>t.date>=pack.start)
 if(!lessons.length)return 'Нет проведённых занятий за неделю.'
 if(lessons.some(t=>t.conflict))return 'Есть противоречие между явкой и оценкой.'
 if(lessons.some(t=>t.a==null))return 'Не заполнена явка за '+lessons.filter(t=>t.a==null).map(t=>short(t.date)).join(', ')+'. Проверьте отчёт.'
 return ''
}
// A return from WhatsApp on its own is never a receipt.
const queuePrefix='feedback-v1:queue:'
const queueKey=(group=current)=>queuePrefix+week+':'+pack.end+':'+group.id
function queueState(group=current){
 try{
  const q=JSON.parse(localStorage.getItem(queueKey(group)))
  if(q?.checked===pack.checked&&Array.isArray(q.skip)&&Number.isSafeInteger(q.seq))return q
 }catch{}
 return {checked:pack.checked,skip:[],pending:null,seq:0}
}
function saveQueue(q,group=current){
 q.seq++
 localStorage.setItem(queueKey(group),JSON.stringify(q))
}
function businessNumber(s){
 if(s.hold||sent(s))return
 if(!/^7\d{10}$/.test(s.contact))return
 const url='https://wa.me/'+s.contact
 launchBusiness('intent://send?phone='+s.contact+'#Intent;scheme=whatsapp;package=com.whatsapp.w4b;S.browser_fallback_url='+encodeURIComponent(url)+';end')
}
const canQueue=s=>!needsCheck(s)&&!!directTicket(s)&&canSend(s)
function queuePlan(q){
 const todo=current.pupils.filter(s=>!sent(s))
 const ready=todo.filter(canQueue)
 const pending=ready.find(s=>s.id===q.pending)
 const remaining=ready.filter(s=>s!==pending&&!q.skip.includes(s.id))
 const skipped=ready.filter(s=>q.skip.includes(s.id))
 return {pending,remaining,skipped,blocked:todo.filter(s=>!canQueue(s))}
}
const familyKey=s=>!s.hold&&/^7\d{10}$/.test(s.contact)?s.contact:''
const sentKeyFor=(group,s)=>sentKey(s)
const sentFor=(group,s)=>sent(s)
function canSendFor(group,s){
 return !!s.confirmed&&!!familyKey(s)&&!reportMissing(group,s)&&(pack.end===day()||!!directTicketFor(group,s))&&
  !s.lessons.some(l=>l.date>=pack.start&&l.date<=pack.end&&l.conflict)
}
function directTicketFor(group,s){
 if(!android||typeof dispatchFor!=='function'||!s.confirmed||!familyKey(s))return ''
 return dispatchFor(group,s)
}
// Manual handoffs without a result must be checked before sending again.
// Old pre-send errors do not permanently remove a child from group runs.
function automaticPlan(group,selection=null){
 const families=new Map(),claimed=new Set(),pending=new Set()
 const groups=[group,...pack.groups.filter(g=>g!==group)]
 for(const g of groups){
  const id=queueState(g).pending
  if(id!=null)pending.add(String(id))
 }
 // Prefer the selected class when a pupil belongs to multiple classes.
 for(const g of groups)for(const s of g.pupils){
  const id=String(s.id),guardian=familyKey(s)
  if(!guardian||claimed.has(id)||pending.has(id)||sent(s)||needsCheck(s))continue
  if(!directTicketFor(g,s)||!canSendFor(g,s))continue
  claimed.add(id)
  if(!families.has(guardian))families.set(guardian,[])
  families.get(guardian).push({group:g,s})
 }
 const entries=[]
 function addFamily(root,continuing){
  const key=familyKey(root),family=families.get(key)
  if(!family)return
  const i=family.findIndex(x=>x.group===group&&x.s===root)
  if(!continuing&&i<0)return
  if(i>=0)entries.push(...family.splice(i,1))
  entries.push(...family)
  families.delete(key)
 }
 // Only continue a family that this class actually started, and verify
 // the guardian again. No names or phone numbers are stored in the plan.
 if(!selection){
  for(const [parentId,childId] of readCarry(group)){
   const origin=group.pupils.find(s=>String(s.id)===parentId)
   if(!origin||!sent(origin))continue
   if(families.get(familyKey(origin))?.some(e=>String(e.s.id)===childId))addFamily(origin,true)
  }
 }
 for(const root of selection||group.pupils)addFamily(root,false)
 return entries
}
const carryKey=g=>queueKey(g)+':carry'
function readCarry(group){
 try{
  const pairs=JSON.parse(localStorage.getItem(carryKey(group)))
  return Array.isArray(pairs)?pairs.filter(pair=>Array.isArray(pair)&&pair.length===2):[]
 }catch{return []}
}
function saveCarry(group,entries){
 const pairs=new Map(readCarry(group).map(pair=>[pair[1],pair]))
 for(const item of entries){
  if(item.group===group)continue
  const root=entries.find(x=>x.group===group&&x.s.contact===item.s.contact)?.s||
   group.pupils.find(s=>sent(s)&&s.contact===item.s.contact)
  if(root)pairs.set(String(item.s.id),[String(root.id),String(item.s.id)])
 }
 if(pairs.size)localStorage.setItem(carryKey(group),JSON.stringify([...pairs.values()]))
}
const batchKey=()=>queueKey()+':batch'
const newSession=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
const statusKey=()=>queuePrefix+week+':'+pack.end+':sync'
function phoneIndex(){
 return android&&typeof receiptInfo!=='undefined'&&receiptInfo?.checked===pack.checked&&
  typeof dispatchTable!=='undefined'&&dispatchTable?receiptInfo:null
}
function requestStatus(){
 const info=phoneIndex()
 if(!info)return
 const id=newSession()
 localStorage.setItem(statusKey(),id)
 const fallback=new URL('./install.html?v=53',location.href)
 launchBusiness('intent://status#Intent;scheme=sharifa-report;package=ru.sharifa.feedback;S.session='+id+';S.status='+info.ticket+';S.browser_fallback_url='+encodeURIComponent(fallback.href)+';end')
}
const needsCheck=s=>!sent(s)&&!!localStorage.getItem(sentKey(s)+':check')
// The operator counts legacy picker and chat warnings as attempts for this week.
// Keep that decision distinct from a tap reported by the phone.
const chatAttempt=code=>['c','g','r','n','p','v'].includes(code)
function byAttempt(s){
 const value=localStorage.getItem(sentKey(s)+':attempt')
 return !!value&&value===sent(s)
}
const markLabel=s=>byAttempt(s)?'✓ Передано в WhatsApp':'✓ Отправлено'
function recordWeeklyMark(s,kind,time=new Date().toISOString()){
 const key=sentKey(s)
 if(sent(s)&&(!byAttempt(s)||kind==='attempt'))return false
 if(kind==='attempt'&&(needsCheck(s)||localStorage.getItem(key+':undo')))return false
 for(const flag of ['auto','attempt']){
  if(kind===flag)localStorage.setItem(key+':'+flag,time)
  else localStorage.removeItem(key+':'+flag)
 }
 localStorage.setItem(key,time)
 localStorage.removeItem(key+':retry')
 localStorage.removeItem(key+':undo')
 localStorage.removeItem(key+':check')
 handedOff.delete(key)
 for(const g of pack.groups){
  if(!g.pupils.some(p=>String(p.id)===String(s.id)))continue
  localStorage.removeItem(groupKey(g,s)+':why')
  const q=queueState(g)
  if(q.pending===s.id||q.skip.includes(s.id)){
   if(q.pending===s.id)q.pending=null
   q.skip=q.skip.filter(id=>id!==s.id)
   saveQueue(q,g)
  }
 }
 return true
}
function restoreAttempts(){
 if(!pack||!week)return
 for(const g of pack.groups){
  const q=queueState(g)
  // Old tabs sometimes wrote the weekly reason after a queue reset.
  // The reason is already scoped by week, group and pupil.
  for(const s of g.pupils){
   if(q.pending===s.id||sent(s)||!chatAttempt(localStorage.getItem(groupKey(g,s)+':why')))continue
   recordWeeklyMark(s,'attempt')
  }
 }
}
function mergeStatus(codes){
 const info=phoneIndex()
 if(!info||!codes||codes.length!==info.ids.length||!/^[amhux]+$/.test(codes))return null
 const pupils=new Map(pack.groups.flatMap(g=>g.pupils.map(s=>[String(s.id),s])))
 if(info.ids.some(id=>!pupils.has(id)))return null
 const time=new Date().toISOString()
 let recovered=0
 info.ids.forEach((id,i)=>{
  const s=pupils.get(id),key=sentKey(s),code=codes[i]
  if(code==='x'||localStorage.getItem(key+':undo'))return
  if(code==='h'){if(recordWeeklyMark(s,'attempt',time))recovered++;return}
  if(code==='u'){if(!sent(s))localStorage.setItem(key+':check','1');return}
  if(recordWeeklyMark(s,code==='a'?'auto':'manual',time))recovered++
 })
 return recovered
}
function beginBatch(only,verified=false){
 restoreAttempts()
 const entries=automaticPlan(current,only).slice(0,70)
 if(!entries.length)return listGroup()
 saveCarry(current,entries)
 const ids=entries.map(e=>e.group.id+'-'+e.s.id)
 const key=batchKey()
 let old
 try{old=JSON.parse(localStorage.getItem(key))}catch{}
 const retry=entries.map(e=>localStorage.getItem(sentKey(e.s)+':retry')||'-')
 const same=old?.retry===retry.join(',')&&old?.verified===verified&&old?.checked===pack.checked&&JSON.stringify(old.ids)===JSON.stringify(ids)
 const session=same?old.session:newSession()
 if(!same&&old?.checked===pack.checked&&/^[a-f0-9]{32}$/.test(old.session)){
  // Preserve delayed callbacks if another run starts in this group.
  localStorage.setItem(queueKey()+':'+old.session+':batch',JSON.stringify(old))
 }
 const record={checked:pack.checked,ids,session,verified,retry:retry.join(','),originGroupId:current.id,entries:entries.map((e,i)=>({groupId:e.group.id,id:e.s.id,retry:retry[i],undo:localStorage.getItem(sentKey(e.s)+':undo')}))}
 localStorage.setItem(key,JSON.stringify(record))
 const tickets=entries.map(e=>directTicketFor(e.group,e.s)).join(',')
 const fallback=new URL('./install.html?v=53',location.href)
 launchBusiness('intent://review#Intent;scheme=sharifa-report;package=ru.sharifa.feedback;S.session='+session+';S.batch='+tickets+(only?';S.single=yes':'')+';S.verified='+(verified?'yes':'no')+';S.retry='+record.retry+';S.causes=yes'+(phoneIndex()?';S.status='+phoneIndex().ticket:'')+';S.browser_fallback_url='+encodeURIComponent(fallback.href)+';end')
}
function automatic(s){const key=markedKey(s);return !!key&&localStorage.getItem(key+':auto')===localStorage.getItem(key)}
const skipReason=code=>({
 q:'Уточните данные опекуна в дневнике',
 l:'Уже была попытка отправки. Сверьте чат',
 i:'Не удалось подготовить фото',w:'Не удалось открыть WhatsApp Business',
 p:'WhatsApp не открыл предпросмотр фото',
 r:'Передано в WhatsApp',
 d:'В чате есть черновик',n:'На экране фото не виден полный номер',
 z:'Получатель не совпадает с номером отчёта',t:'Не удалось проверить подпись фото',
 b:'Не найдена кнопка отправки фото',f:'Android отклонил нажатие',
 u:'Результат нажатия неизвестен. Сверьте чат',v:'Не удалось проверить фото до отправки'
}[code]||'Нет подтверждения отправки')
function applyBatch(hash){
 const sync=/^#status-([a-f0-9]{32})~([amhux]+)$/.exec(hash)
 if(sync&&pack){
  history.replaceState(null,'',location.pathname)
  if(localStorage.getItem(statusKey())!==sync[1])return false
  localStorage.removeItem(statusKey())
  const n=mergeStatus(sync[2])
  showGroups()
  add(page.querySelector('.weekOverview'),'small',n===null?'Не удалось сверить отметки':n?'Восстановлено отметок · '+n:'Отметки сверены','syncResult')
  return true
 }
 const m=/^#batch-([a-f0-9]{32})-([amsh]{1,70})(?:-([a-z]{1,70}))?(?:~([amhux]+))?$/.exec(hash)
 if(!m||!pack||(m[3]&&m[3].length!==m[2].length))return false
 history.replaceState(null,'',location.pathname)
 const keys=Object.keys(localStorage).filter(key=>key.startsWith(queuePrefix+week+':'+pack.end+':')&&key.endsWith(':batch'))
 for(const key of keys){
  let run
  try{run=JSON.parse(localStorage.getItem(key))}catch{continue}
  if(run?.session!==m[1]||run.checked!==pack.checked||!Array.isArray(run.ids))continue
  const entries=Array.isArray(run.entries)?run.entries:run.ids.map(id=>({groupId:key.split(':').at(-2),id}))
  if(m[2].length>entries.length)continue
  const targets=entries.map(e=>{
   const group=pack.groups.find(g=>String(g.id)===String(e.groupId))
   return {group,s:group?.pupils.find(s=>String(s.id)===String(e.id))}
  })
  if(targets.some(t=>!t.group||!t.s))continue
  const time=new Date().toISOString()
  const provisional=[]
  let detected=0
  Array.from(m[2]).forEach((code,i)=>{
   const {group,s}=targets[i]
   const keyFor=sentKeyFor(group,s)
   if(sentFor(group,s)&&(!byAttempt(s)||code==='s'||code==='h'))return
   if(code==='h'){
    if(entries[i].retry===localStorage.getItem(keyFor+':retry')||entries[i].undo&&entries[i].undo===localStorage.getItem(keyFor+':undo'))localStorage.removeItem(keyFor+':undo')
    recordWeeklyMark(s,'attempt',time)
    return
   }
   const q=queueState(group)
   if(code==='s'){
    // Old helpers reported the operator-counted chat attempts as skips.
    // Mark immediately, even when the persisted skip list was lost.
    if(chatAttempt(m[3]?.[i])&&recordWeeklyMark(s,'attempt',time))return
    if(['u','l'].includes(m[3]?.[i]))localStorage.setItem(keyFor+':check','1')
    if(q.pending===s.id)q.pending=null
    if(!q.skip.includes(s.id))q.skip.push(s.id)
    saveQueue(q,group)
    const why=m[3]?.[i]||'x'
    localStorage.setItem(groupKey(group,s)+':why',why)
    provisional.push({group,s,why});return
   }
   if(recordWeeklyMark(s,code==='a'?'auto':'manual',time)&&code==='a')detected++
  })
  if(m[4])mergeStatus(m[4])
  restoreAttempts()
  // A delayed callback can say "skipped" while the phone has already
  // persisted a tap. Reconcile before showing any warnings or retry counts.
  const skippedReports=provisional.filter(({s})=>!sent(s))
  const skips=skippedReports.length
  detected+=provisional.filter(({s})=>automatic(s)).length
  localStorage.removeItem(key)
  openGroup(pack.groups.find(g=>String(g.id)===String(run.originGroupId))||targets[0].group)
  const p=page.querySelector('.panel')
  if(detected)add(p,'small','Нажато «Отправить» на фото · '+detected,'queueInfo')
  if(skips){
   const missed=add(p,'details','','warn')
   const common=skippedReports.every(e=>e.why===skippedReports[0].why)
   add(missed,'summary',(common?skipReason(skippedReports[0].why):'Без подтверждения')+' · '+skips)
   for(const {group,s,why} of skippedReports){
    const row=button(missed,s.full+' · № '+group.id,()=>{openGroup(group);details(s)},'byNumber')
    if(!common)add(row,'small',skipReason(why))
   }
  }
  return true
 }
 showGroups()
 add(page.querySelector('.panel'),'p','Эта очередь уже учтена или открыта в другом браузере. Проверьте отметки в группе.')
 return true
}
window.addEventListener('storage',e=>{
 if(!pack)return
 const markChanged=e.key===null||e.key.startsWith(markPrefix())
 if(markChanged)legacyWeek=null
 if((!markChanged&&(!e.key.endsWith(':batch')||e.newValue!==null))||sheet.open)return
 if(e.key?.endsWith(':why')&&chatAttempt(e.newValue))restoreAttempts()
 if(current&&location.hash==='#group')listGroup()
 else if(!current&&page.querySelector('input[type=search]'))showGroups()
})
// The browser may freeze a group tab while Android opens the result in
// another one. Repaint from weekly storage as soon as the user returns.
function refreshGroup(){
 if(!pack||sheet.open||!current||location.hash!=='#group')return
 if(document.activeElement?.matches('input[type=search]'))return
 listGroup()
}
window.addEventListener('pageshow',e=>{if(e.persisted)refreshGroup()})
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshGroup()})
function autoContinue(){
 if(location.hash==='#queue')closeQueue()
 beginBatch()
}
function queueHome(p){
 const q=queueState(),{pending,skipped}=queuePlan(q)
 const plan=automaticPlan(current)
 const extra=plan.filter(e=>e.group!==current).length
 if(plan.length){
  const origin=current
  const run=button(p,'Отправить по очереди',()=>{
   if(origin!==current||run.disabled)return
   run.disabled=true
   try{autoContinue()}finally{setTimeout(()=>{run.disabled=false},1200)}
  },'primary')
  run.id='auto-run'
  add(p,'small','Проверьте получателя и нажмите «Отправить» в WhatsApp.','queueInfo')
  add(run,'span',String(Math.min(70,plan.length)))
  if(extra)add(p,'small','Включены братья и сёстры из других групп · '+extra,'queueInfo')
 }else if(count(current)===current.pupils.length){
  add(p,'div','✓ Все отчёты отмечены','queueDone')
 }else{
  add(p,'small','Нет готовых отчётов','queueInfo')
 }
 if(pending)add(p,'small','Проверьте прошлую ручную отправку','queueInfo')
 const other=el('details','','queueExtra')
 add(other,'summary','Другие способы')
 if(plan.length)button(other,'Автоотправка с проверкой номера',()=>beginBatch(null,true),'byNumber').id='verified-run'
 if(plan.length||skipped.length||pending){
  button(other,pending?'Продолжить вручную':plan.length?'Отправить вручную':'Проверить пропущенные вручную',()=>{
   const fresh=queueState()
   if(fresh.seq!==q.seq)return listGroup()
   if(pending)return showQueue()
   if(!plan.length)fresh.skip=[]
   nextReport(fresh)
  },'qskip').id='start-queue'
 }
 if(typeof snapshotVersion!=='undefined')link(other,'Установить помощник 5.3','./install.html?v=53').className='helperUpdate'
 return other
}
function queueUrl(){
 if(location.hash!=='#queue')history.replaceState(null,'',location.pathname+'#queue')
 sessionStorage.setItem(queuePrefix+'active',queueKey())
}
function closeQueue(){
 sessionStorage.removeItem(queuePrefix+'active')
 history.replaceState(null,'',location.pathname+'#group')
 listGroup()
 scrollTo(0,0)
}
function resumeQueue(){
 const active=sessionStorage.getItem(queuePrefix+'active')
 if(!android||location.hash!=='#queue'||!active)return false
 const group=pack.groups.find(g=>active===queuePrefix+week+':'+pack.end+':'+g.id)
 if(!group)return false
 current=group;filter='all'
 showQueue()
 return true
}
function nextReport(q){
 const student=queuePlan(q).remaining[0]
 q.pending=student?.id??null
 saveQueue(q)
 showQueue()
 if(student)directChat(student,true)
}
function showQueue(){
 restoreAttempts()
 queueUrl()
 scrollTo(0,0)
 const q=queueState()
 const {pending:s,remaining,skipped,blocked}=queuePlan(q)
 const done=count(current)
 const top=panel(s?'Проверка отправки':remaining.length?'Очередь на паузе':'Итоги отправки','ГРУППА № '+current.id+'  /  '+short(pack.start)+' – '+short(pack.end))
 add(top,'p','Отмечено '+done+' из '+current.pupils.length+' · Пропущено '+skipped.length)
 add(add(top,'div','','bar'),'i').style.width=100*done/current.pupils.length+'%'
 const same=()=>current&&location.hash==='#queue'&&q.seq===queueState().seq
 if(s&&remaining.length)button(top,'Продолжить очередь · '+remaining.length,()=>same()?autoContinue():showQueue(),'primary').id='auto-resume'
 if(s){
  const card=add(page,'section','','panel queueCard')
  add(card,'small','Текущий отчёт')
  add(card,'h2',s.full)
  add(card,'strong',recipientLabel(s),'number')
  const note=warning(s)
  if(note)add(card,'div',note,'warn')
  add(card,'p','Сверьте номер в WhatsApp. Подтвердите только отправленный отчёт.')
  const action=remaining.length?'Отправил → следующий':'Отправил → итог'
  const finish=ok=>{
   if(!same()||!canQueue(s)||sent(s))return showQueue()
   if(ok){
    localStorage.setItem(sentKey(s),new Date().toISOString())
    handedOff.delete(sentKey(s))
   }else q.skip.push(s.id)
   q.pending=null
   nextReport(q)
  }
  const ack=button(card,action,()=>finish(true),'primary')
  ack.id='queue-ack'
  const advance=button(card,remaining.length?'Пропустить → следующий':'Пропустить без отметки',()=>finish(false),'qskip')
  // An accidental second tap must not mark the next family as contacted.
  for(const btn of [ack,advance]){
   btn.disabled=true
   setTimeout(()=>{btn.disabled=false},800)
  }
  if(remaining.length)add(card,'small','Далее · '+remaining[0].full)
  const tools=add(page,'div','','panel queueTools')
  add(tools,'b','WhatsApp просит выбрать получателя?')
  add(tools,'small','Выберите в WhatsApp получателя по номеру выше. После отправки вернитесь сюда.')
  button(tools,'Чат по номеру',()=>same()?businessNumber(s):showQueue(),'byNumber')
  button(tools,'Повторить с фото',()=>same()?directChat(s,true):showQueue(),'again')
 }else{
  if(remaining.length)button(top,'Продолжить очередь · '+remaining.length,()=>same()?autoContinue():showQueue(),'primary')
  if(skipped.length){
   add(top,'p','Пропущены · '+skipped.map(v=>v.full).join(', '))
   button(top,'Пройти пропущенных ещё раз',()=>{
    if(!same())return showQueue()
    q.skip=[];saveQueue(q);autoContinue()
   },'primary')
  }
  if(blocked.length)add(top,'div','Остались без отчёта · '+blocked.map(v=>v.full+' — '+(warning(v)||'нет готового изображения')).join(', '),'warn')
  if(done===current.pupils.length)add(top,'p','Все отчёты отмечены.','queueOk')
 }
 button(page,s?'Пауза · К списку группы':'К списку группы',closeQueue,'queueBack')
}

function panel(title,subtitle){
 page.replaceChildren()
 const p=add(page,'div','','panel')
 add(p,'div',subtitle,'eyebrow');add(p,'h1',title)
 return p
}
let allSearch='',groupSearch='',dayFilter=''
const scheduleTag=g=>g.status==='paused'?'На паузе':g.days==='Расписание не задано'?'Без расписания':g.days||''
const scheduleText=g=>[scheduleTag(g),g.time==='—'?'':g.time].filter(Boolean).join(' · ')
const reportMissing=(g,s)=>g.status==='paused'||!s.lessons.some(l=>l.date>=pack.start&&l.date<=pack.end)
function normalizeQuery(value){
 return String(value).toLowerCase().replace(/ё/g,'е').replace(/[^а-яa-z0-9]+/gu,' ').trim()
}
function matchesName(value,parts){
 const normalized=normalizeQuery(value)
 return parts.every(part=>normalized.includes(part))
}
function searchField(root,label,value){
 const field=add(root,'input','','lookup')
 field.type='search';field.placeholder=label;field.value=value;field.autocomplete='off'
 field.spellcheck=false;field.setAttribute('autocorrect','off');field.setAttribute('aria-label',label)
 field.onkeydown=e=>{if(e.key==='Enter')field.blur()}
 return field
}
function weeklyRoster(){
 const byId=new Map()
 for(const g of pack.groups)for(const s of g.pupils){
  const id=String(s.id)
  let row=byId.get(id)
  if(!row){
   row={s,g,groups:[],done:!!sent(s),review:needsCheck(s),ready:false}
   byId.set(id,row)
  }
  row.groups.push(g.id)
  if(!row.ready&&canSendFor(g,s)&&(!android||directTicketFor(g,s))){
   row.s=s;row.g=g;row.ready=true
  }
 }
 return [...byId.values()].sort((a,b)=>a.s.full.localeCompare(b.s.full,'ru'))
}
function weeklyOverview(parent){
 const rows=weeklyRoster(),done=rows.filter(r=>r.done),todo=rows.filter(r=>!r.done)
 const attempts=done.filter(row=>byAttempt(row.s))
 const overview=add(parent,'section','','weekOverview')
 overview.setAttribute('aria-label','Отчёты за неделю по всем группам')
 const counters=add(overview,'div','','weeklyCounts')
 const meter=add(overview,'div','','bar')
 add(meter,'i').style.width=(rows.length?100*done.length/rows.length:0)+'%'
 const tools=add(overview,'div','','weekTools')
 add(tools,'span',rows.length?Math.round(done.length*100/rows.length)+'% отправлено':'Нет учеников')
 if(phoneIndex())button(tools,'Сверить с телефоном',requestStatus,'syncPhone')
 const review=todo.filter(r=>r.review)
 const list=add(overview,'div','','weekNames');list.hidden=true
 function selector(label,items,style,root=counters){
  const b=button(root,'',()=>{
   const opening=b.getAttribute('aria-expanded')!=='true'
   for(const tab of overview.querySelectorAll('[aria-expanded]'))tab.setAttribute('aria-expanded','false')
   list.replaceChildren();list.hidden=!opening
   if(!opening)return
   b.setAttribute('aria-expanded','true')
   if(!items.length)add(list,'small','Список пуст')
   for(const row of items){
    const who=button(list,row.s.full,()=>openGroup(row.g,row.s.full))
    const status=row.done?markLabel(row.s):row.review?'Проверить чат':row.ready?'Без отметки':'Нет готового отчёта'
    add(who,'small','№ '+row.groups.join(', ')+' · '+status)
    if(row.done)who.classList.add('weekSent')
   }
  },style)
  b.setAttribute('aria-expanded','false')
  add(b,'strong',String(items.length));add(b,'span',label)
 }
 selector('Всего',rows,'weekAll')
 selector(attempts.length?'Отмечено':'Отправлено',done,'weekSent')
 if(attempts.length){
  const choices=add(overview,'div')
  overview.insertBefore(choices,list)
  selector('Из них по попытке',attempts,'weekAttempt',choices)
 }
 selector('Без отметки',todo,'weekTodo')
 if(review.length){
  const pending=add(overview,'div')
  overview.insertBefore(pending,list)
  selector('Проверить в чате',review,'weekReview',pending)
 }
}
function showGroups(){
 restoreAttempts()
 sessionStorage.removeItem(queuePrefix+'active')
 current=null;filter='all';scrollTo(0,0)
 const p=panel('Выберите группу',pack.branch)
 add(p,'small',(pack.end!==day()?'Архив · ':'')+short(pack.start)+' – '+short(pack.end)+'.'+pack.end.slice(0,4))
 weeklyOverview(p)
 const q=searchField(p,'Ученик, группа, преподаватель',allSearch)
 const options=[...new Set(pack.groups.map(scheduleTag).filter(Boolean))]
 const filters=add(p,'details','','scheduleFilter')
 const summary=add(filters,'summary','Дни занятий')
 const chips=add(filters,'div','','dayFilters')
 if(!options.includes(dayFilter))dayFilter=''
 if(options.length>1)for(const tag of ['',...options]){
  const b=button(chips,tag||'Все',()=>{dayFilter=tag;draw();filters.open=false})
  b.dataset.days=tag
 }
 const list=add(page,'div')
 function draw(){
  summary.textContent=dayFilter||'Дни занятий'
  for(const b of chips.children)b.setAttribute('aria-pressed',String(dayFilter===b.dataset.days))
  const visible=pack.groups.filter(g=>!dayFilter||scheduleTag(g)===dayFilter)
  list.replaceChildren()
  allSearch=q.value
  const term=normalizeQuery(q.value),parts=term.split(' ')
  const hits=term?visible.flatMap(g=>g.pupils.filter(s=>matchesName(s.full,parts)).map(s=>({g,s}))):[]
  hits.sort((a,b)=>a.s.full.localeCompare(b.s.full,'ru'))
  if(hits.length)add(list,'div','Ученики · '+hits.length,'resultLabel')
  for(const {g,s} of hits){
   const done=sent(s)
   const item=add(list,'div','','item'+(done?' sent':''))
   const pick=()=>{openGroup(g,s.full)}
   const b=button(item,s.full,()=>{pick();chooseAction(s)},'foundPupil')
   add(b,'small','Группа № '+g.id+' · '+scheduleText(g)+' · '+g.teacher)
   add(b,'small',done?markLabel(s):s.hold?warning(s):reportMissing(g,s)?'Нет отчёта за неделю':!s.contact?'Телефон не указан':android?'Открыть в WhatsApp Business':'Открыть отчёт')
   b.disabled=android&&(!s.confirmed||reportMissing(g,s)||!/^7\d{10}$/.test(s.contact))
   button(item,'⋯',()=>{pick();details(s)},'more').setAttribute('aria-label','Просмотр · '+s.full+' · '+g.id)
  }
  let first=true
  for(const g of visible){
   if(!matchesName([g.teacher,g.id,g.time,scheduleTag(g)].join(' '),parts))continue
   if(hits.length&&first)add(list,'div','Группы','resultLabel')
   first=false
   const c=count(g),item=add(list,'div','','item'+(c&&c===g.pupils.length?' sent':''))
   const b=button(item,'',()=>openGroup(g))
   b.style.display='flex';b.style.alignItems='center';b.style.gap='12px'
   add(b,'span',g.time,'time')
   const info=add(b,'span',g.teacher)
   add(info,'small','Группа № '+g.id+' · '+scheduleTag(g))
   add(info,'small',g.pupils.every(s=>reportMissing(g,s))?'Учеников · '+g.pupils.length+' · Нет уроков за неделю':'Отмечено '+c+' из '+g.pupils.length)
   add(item,'span','›','badge');item.onclick=e=>{if(!b.contains(e.target))b.click()}
  }
  if(!list.children.length)add(list,'p','Ничего не найдено. Попробуйте часть имени или фамилии.','resultLabel')
 }
 q.oninput=draw;draw()
 const d=add(page,'details');add(d,'summary','Об отчётах')
 add(d,'small','Сверка с дневником · '+stamp(pack.checked)+' МСК')
 add(d,'p',android?'В группе нажмите «Отправить по очереди». При возврате из WhatsApp отчёт отмечается зелёным даже при отмене. Снять такую отметку можно через «⋯» у имени ученика. Каждый ученик считается один раз. В «Без отметки» входят и ученики без готового отчёта. Доставку проверяйте в чате.':'Выберите ученика и передайте отчёт через WhatsApp.')

 button(page,'Обновить данные',()=>onboard())
}
function openGroup(group,query=''){
 groupSearch=query
 current=group;filter='all';scrollTo(0,0)
 if(location.hash!=='#group')history.pushState(null,'','#group')
 listGroup()
}

function listGroup(){
 restoreAttempts()
 const g=current,p=panel(g.teacher,'ГРУППА № '+g.id+'   /   '+scheduleText(g))
 p.classList.add('groupPanel')
 p.prepend(button(document.createDocumentFragment(),'‹ Группы',()=>{history.replaceState(null,'',location.pathname);showGroups()},'backGroups'))
 const c=count(g)
 const info=add(p,'div','','reportPeriod')
 add(info,'span',(pack.end!==day()?'Архив · ':'')+short(pack.start)+' – '+short(pack.end))
 add(info,'b',(g.pupils.some(byAttempt)?'Отмечено ':'Отправлено ')+c+' из '+g.pupils.length)
 add(add(p,'div','','bar'),'i').style.width=(100*c/Math.max(1,g.pupils.length))+'%'
 let other
 if(android){
  const hasImages=g.pupils.some(s=>directTicket(s))
  if(hasImages)other=queueHome(add(p,'div','','queueActions'))
  else add(p,'small',g.pupils.every(s=>reportMissing(g,s))?'За неделю нет занятий':'Нет готовых фото')
 }else{
  add(p,'small',viaChat()?'Нажмите на имя и вставьте скопированную картинку в чат.':'Нажмите на имя, чтобы передать готовое изображение с текстом.')
  if(navigator.clipboard?.write&&window.ClipboardItem){
   const settings=add(p,'details')
   add(settings,'summary',viaChat()?'Отправка · Чат родителя':'Способ отправки')
   button(settings,viaChat()?'Меню телефона с готовым фото':'Чат с текстом и фото в буфере обмена',()=>{localStorage.setItem(modeKey,viaChat()?'share':'chat');listGroup()},'import-file')
  }
 }
 const search=searchField(p,'Поиск ученика в группе',groupSearch)
 const tabs=add(page,'div','','tabs');tabs.hidden=android
 for(const [key,title] of [['all','Все'],['todo','Остались'],['done','Отмечены']]){
  const b=button(tabs,title,()=>{filter=key;listGroup()});b.setAttribute('aria-pressed',String(filter===key))
 }
 const list=add(page,'div','','pupilList')
 function drawPupils(){
 list.replaceChildren()
 groupSearch=search.value
 const term=normalizeQuery(groupSearch),parts=term.split(' ')
 const queue=p.querySelector('.queueActions')
 if(queue)queue.hidden=!!term
 if(term)button(list,'Показать всю группу',()=>{search.value='';drawPupils()},'resetLookup')
 for(const s of g.pupils){
  if(!matchesName(s.full,parts))continue
  const done=sent(s),problem=warning(s)
  if(filter==='todo'&&done||filter==='done'&&!done)continue
  const item=add(list,'div','','item'+(done?' sent':''))
  const b=button(item,s.full,()=>chooseAction(s),'pupil')
  b.disabled=android&&(!s.confirmed||reportMissing(g,s)||!/^7\d{10}$/.test(s.contact))
  if(done&&(android||byAttempt(s)))add(b,'small',markLabel(s),'sentLabel')
  else add(b,'small',done?'✓ Отмечено · '+stamp(done):s.contact?recipientLabel(s):'Телефон не указан')
  const marks=add(b,'span','','marks');marks.hidden=android
  for(const l of s.lessons.filter(l=>l.date>=pack.start)){
   add(marks,'span',short(l.date)+'  '+(l.a===0?'Н':l.a==null?'?':l.gradeLabel||l.v||'✓'),l.a===0?'miss':l.a==null?'unknown':'')
  }
  if(problem&&!done&&(!android||!directTicket(s)||!canSend(s)))add(b,'small',problem.replace(' Проверьте отчёт.',''))
  if(needsCheck(s))add(b,'small','Сверьте отправку в чате','warn')
  else if(!done&&android&&queueState().skip.includes(s.id)){
   add(b,'small',skipReason(localStorage.getItem(groupKey(current,s)+':why')),'warn')
  }
  if(!done&&handedOff.has(sentKey(s))){
   button(item,'Чат по номеру',()=>businessNumber(s),'byNumber').style.cssText='order:3;flex:1 0 100%'
   item.style.flexWrap='wrap'
   const ack=button(item,'✓ Отметить отправленным',()=>{handedOff.delete(sentKey(s));confirmSent(s)},'primary')
   ack.style.order=2;ack.style.flexBasis='100%'
  }
  button(item,'⋯',()=>details(s),'more').setAttribute('aria-label','Просмотр · '+s.full)
 }
 if(!list.querySelector('.item'))add(list,'p',term?'В этом списке совпадений нет.':filter==='todo'?'Все отчёты отмечены.':'Нет отмеченных отчётов.','resultLabel')
 }
 search.oninput=drawPupils;drawPupils()
 if(other)page.append(other)
 if(!android)add(page,'small','Н — пропуск, ? — нет отметки, ✓ — присутствовал без оценки.','sub')
}
function prepare(s){
 return reportEngine.make(pack.end,pack.branch,current,s).map((src,i)=>{
  const bytes=Uint8Array.from(atob(src.split(',')[1]),c=>c.charCodeAt(0))
  const file=new File([bytes],'Sharifa-'+current.id+'-'+s.id+'-'+pack.end+'-'+(i+1)+'.png',{type:'image/png'})
  return {src,file}
 })
}
function openSheet(s){
 box.replaceChildren()
 const top=add(box,'div','','row')
 add(top,'h2',s.full);button(top,'Закрыть',()=>sheet.close())
 add(box,'small','Группа № '+current.id+' · '+(s.contact?recipientLabel(s):'Номер отсутствует'))
 if(!sheet.open)sheet.showModal()
 sheet.scrollTop=0
}
function confirmSent(s){
 if(sent(s)||!canSend(s))return
 recordWeeklyMark(s,'manual')
 sheet.close();listGroup()
}
function canSend(s){return canSendFor(current,s)}
function confirmation(s){
 openSheet(s)
 add(box,'p','Удалось отправить отчёт этому родителю в WhatsApp?')
 button(box,'Да, отчёт отправлен',()=>confirmSent(s),'primary')
 button(box,'Нет, оставить без отметки',()=>sheet.close())
}
function share(s,prepared){
 if(!canSend(s)||sent(s)||started)return details(s)
 const reports=prepared||prepare(s),files=reports.map(r=>r.file)
 if(!navigator.share||!navigator.canShare?.({files}))return details(s,'Меню передачи файлов недоступно. Скачайте PNG и прикрепите его в чате.')
 started=true
 const caption=message(s)
 const payload=navigator.canShare({files,text:caption})?{files,text:caption}:{files}
 Promise.resolve().then(()=>navigator.share(payload)).then(()=>confirmation(s),err=>{
  if(err.name!=='AbortError')details(s,'Не удалось передать файлы. Скачайте PNG и прикрепите в чате.')
 }).finally(()=>{started=false})
}
function details(s,reason){
 openSheet(s)
 const actions=el('details')
 add(actions,'summary','Другие способы')
 if(!s.hold&&!sent(s)&&android&&s.contact&&s.confirmed)button(actions,'Чат по номеру · +'+s.contact,()=>businessNumber(s),'byNumber')
 const note=warning(s)
 if(note)add(box,'div',note,'warn')
 if(reason)add(box,'p',reason)
 if(reportMissing(current,s)){if(actions.childElementCount>1)box.append(actions);return}
 const reports=prepare(s),done=sent(s)
 if(done){
  if(byAttempt(s)){
   add(box,'p','✓ Передано в WhatsApp. Если вы отменили отправку, снимите отметку, чтобы вернуть отчёт в очередь.')
   button(box,'Подтвердить отправку',()=>{recordWeeklyMark(s,'manual');sheet.close();listGroup()},'byNumber')
  }else add(box,'p',automatic(s)?'✓ Нажатие «Отправить» на фото учтено.':'✓ Подтверждено '+stamp(done)+' МСК')
  button(byAttempt(s)?box:actions,byAttempt(s)?'Снять отметку и вернуть в очередь':'Отменить мою отметку',()=>{undoMark(s);sheet.close();listGroup()})
 }
 if(!done&&android&&!needsCheck(s)&&canSend(s)){
  button(box,'Уже отправил · отметить',()=>confirmSent(s),'byNumber')
 }
 if(!done&&needsCheck(s)){
  add(box,'p','Попытка уже была. Проверьте фото в чате перед подтверждением.','warn')
  button(box,'Фото отправлено, отметить',()=>confirmSent(s),'primary')
 }else if(directTicket(s)&&!done){
  button(box,'Открыть фото в WhatsApp',()=>{sheet.close();chooseAction(s)},'primary')
  if(reports.length===1&&navigator.clipboard?.write&&window.ClipboardItem){
   button(actions,'Скопировать фото и открыть чат по номеру',()=>{sheet.close();copyAndChat(s,reports)},'byNumber')
   add(actions,'small','Вставьте фото в чат после проверки номера.')
  }
 }
 if(!done&&canSend(s)&&navigator.canShare?.({files:reports.map(r=>r.file)}))button(android?actions:box,'Поделиться отчётом',()=>share(s,reports),'primary')
 add(box,'p',message(s),'message')
 for(const [i,r] of reports.entries()){
  const img=add(box,'img');img.src=r.src;img.alt='Отчёт за неделю'
  const a=link(actions,'Скачать PNG'+(reports.length>1?' · '+(i+1):''),r.src);a.download=r.file.name
 }
 if(canSend(s)&&!done){
  const a=link(actions,'Открыть WhatsApp с текстом',chatLink(s))
  a.className='primary';a.target='_blank';a.onclick=e=>sent(s)?e.preventDefault():confirmation(s)
  add(actions,'small','Ссылка откроет чат с текстом. Добавьте изображение из загрузок перед отправкой.')
  button(actions,'Уже отправил вручную',()=>confirmation(s))
 }
 box.append(actions)
}

const sealedDispatch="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"
const snapshotVersion="2026-12-19T19:28:00.962Z"
const branchTotal=218
const groupIndex=[[427,15],[429,12],[435,5],[439,8],[654,7],[436,4],[599,10],[428,7],[440,6],[437,3],[619,8],[420,8],[441,8],[449,14],[442,8],[445,8],[450,7],[443,13],[446,4],[451,10],[447,10],[452,5],[448,7],[453,11],[454,10],[602,5],[604,6],[676,6]]

// Public, data-free shell. Transfers and decryption happen exclusively on the enrolled device.
const storeName='sharifa-feedback-v1'
async function device(op,value){
 const db=await new Promise((ok,no)=>{
  const req=indexedDB.open(storeName,1)
  req.onupgradeneeded=()=>req.result.createObjectStore('device')
  req.onsuccess=()=>ok(req.result)
  req.onerror=()=>no(req.error)
 })
 try{return await new Promise((ok,no)=>{
  const tx=db.transaction('device',op==='read'?'readonly':'readwrite'),os=tx.objectStore('device')
  const req=op==='read'?os.get('pack'):op==='clear'?os.clear():os.put(value,'pack')
  tx.oncomplete=()=>ok(req.result)
  tx.onabort=()=>no(tx.error)
 })}finally{db.close()}
}
const b64=str=>Uint8Array.from(atob(str),ch=>ch.charCodeAt(0))
async function unpack({key,bytes}){
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},key,bytes.slice(12))
 const stream=new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'))
 const p=await new Response(stream).json()
 if(!p.groups?.length||!Number.isFinite(Date.parse(p.checked)))throw Error()
 for(const g of p.groups){
  if(!Number.isSafeInteger(g.id)||!Array.isArray(g.dates))throw Error()
  for(const s of g.pupils){
   if(!Number.isSafeInteger(s.id)||typeof s.contact!=='string'||s.contact&&!/^7\d{10}$/.test(s.contact))throw Error()
   s.lessons=s.lessons.map(([i,a,v,gradeLabel,conflict])=>({date:g.dates[i],time:g.time,a,v,gradeLabel,conflict:!!conflict}))
  }
 }
 return p
}
function activate(p){
 pack=p;week=monday(p.end);$('lock').hidden=false
 for(const g of p.groups)for(const s of g.pupils)if(s.observed&&!sent(s))recordWeeklyMark(s,'attempt')
 $('lock').textContent='Устройство'
 if(!applyBatch(location.hash)&&!resumeQueue())showGroups()
}
async function connect(records){
 const info={key:await crypto.subtle.importKey('raw',b64(records[0]),'AES-GCM',false,['decrypt']),bytes:b64(records.slice(1).join(''))}
 const p=await unpack(info)
 if(pack&&p.checked<pack.checked)throw Error('older')
 await device('save',info)
 dispatchTable=await loadDispatch(info,p)
 stopScan()
 activate(p)
}
function collector(){
 let parts,session,n,received=0
 return function accept(text){
  const m=/^SF1:([a-f0-9]{10}):(\d+):(\d+):([a-zA-Z0-9+/=]{1,415})$/.exec(text)
  if(!m)return
  const i=+m[2],length=+m[3]
  if(length<2||length>500||i>=length)return
  if(!parts){n=length;session=m[1];parts=new Array(n)}
  if(session!==m[1]||length!==n||parts[i])return
  parts[i]=m[4];received++
  return {received,n,records:received===n?parts:null}
 }
}
let camera,scanId=0
function stopScan(){
 scanId++
 if(camera)camera.getTracks().forEach(t=>t.stop())
 camera=null
}
function problem(e){
 return e?.message==='older'?'Этот пакет старее сохранённого. Загрузите свежие данные.':'Пакет не прочитан. Повторите подключение в обычном режиме браузера.'
}
async function scan(){
 stopScan()
 const id=scanId
 const panelEl=panel('Подключение','ШАРИФА')
 const status=add(panelEl,'p','Разрешите камеру и наведите её на меняющийся квадрат на компьютере.')
 const line=add(add(panelEl,'div','','bar'),'i')
 const video=add(panelEl,'video')
 video.playsInline=true;video.muted=true;video.autoplay=true
 video.style.cssText='display:block;width:100%;aspect-ratio:1;object-fit:cover;border-radius:12px'
 button(panelEl,'Отмена',()=>{stopScan();onboard()})
 try{
  const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:960}},audio:false})
  if(id!==scanId){stream.getTracks().forEach(t=>t.stop());return}
  camera=stream;video.srcObject=stream;await video.play()
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true})
  const accept=collector()
  let native
  try{if(window.BarcodeDetector&&(await BarcodeDetector.getSupportedFormats()).includes('qr_code'))native=new BarcodeDetector({formats:['qr_code']})}catch{}
  while(scanId===id){
   const w=video.videoWidth,h=video.videoHeight,a=Math.min(w,h)
   const size=Math.min(900,a)
   canvas.width=canvas.height=size
   ctx.drawImage(video,(w-a)/2,(h-a)/2,a,a,0,0,size,size)
   let text
   if(native)try{text=(await native.detect(canvas))[0]?.rawValue}catch{native=null}
   if(!native)text=jsQR(ctx.getImageData(0,0,size,size).data,size,size,{inversionAttempts:'dontInvert'})?.data
   const tick=text&&accept(text)
   if(tick&&scanId===id){
    line.style.width=tick.received/tick.n*100+'%'
    status.textContent='Получено '+tick.received+' из '+tick.n+'. Держите камеру неподвижно.'
    if(tick.records){stopScan();await connect(tick.records);break}
   }
   await new Promise(r=>setTimeout(r,80))
  }
 }catch(e){stopScan();onboard(e.name==='NotAllowedError'?'Нет доступа к камере. Разрешите его в браузере или выберите файл.':problem(e))}
}
async function importFile(file){
  try{
   const f=file.files[0];if(!f)return
   if(f.size>300000)throw Error()
   let records
   const accept=collector()
   for(const text of (await f.text()).split(/\r?\n/)){
    const tick=accept(text)
    if(tick?.records)records=tick.records
   }
   if(!records)throw Error()
   await connect(records)
  }catch(e){onboard(problem(e))}
 }
function onboard(note=''){
 stopScan()
 const p=panel(pack?'Обновить группы':'Подключите группы','ШКОЛА КОРАНА')
 add(p,'p','На компьютере откройте «Подключить телефон.html». Нажмите «Показать данные для телефона» и наведите камеру на экран.')
 if(note)add(p,'p',note,'warn')
 button(p,'Подключить группы',scan,'primary')
 const file=add(p,'input');file.type='file';file.hidden=true
 file.onchange=()=>importFile(file)
 button(p,'Открыть файл',()=>file.click(),'import-file')
 if(pack)button(p,'Назад к группам',showGroups,'import-file')
 add(p,'small','Данные сохранятся только в этом браузере. В следующий раз группы откроются сразу. Используйте личный телефон с блокировкой экрана.')
 if(!pack)add(p,'div','Сначала добавьте приложение на главный экран и откройте его оттуда. На iPhone используйте «Поделиться», на Android — меню браузера.','warn')
}
$('lock').onclick=()=>{
 if(!pack)return
 stopScan();box.replaceChildren()
 add(box,'h2','Это устройство')
 add(box,'p','Группы открываются без пароля. Любой, кто разблокирует телефон, сможет их увидеть.')
 button(box,'Загрузить свежие данные',()=>{sheet.close();onboard()},'primary')
 button(box,'Отключить устройство',async()=>{
  if(!confirm('Стереть с этого устройства загруженные группы и отметки отправки?'))return
  await device('clear');dispatchTable=null;sessionStorage.removeItem(queuePrefix+'active')
  for(const k of Object.keys(localStorage))if(k.startsWith('feedback-v1:'))localStorage.removeItem(k)
  sheet.close();box.replaceChildren();allSearch=groupSearch=dayFilter='';pack=current=null;$('lock').hidden=true
  history.replaceState(null,'',location.pathname);directory()
 })
 button(box,'Закрыть',()=>sheet.close())
 sheet.showModal()
}
window.onpopstate=()=>{if(readFragment(location.hash))return;stopScan();sheet.close();pack?showGroups():directory()}
window.addEventListener('pagehide',stopScan)
$('logo').innerHTML=reportEngine.logo
navigator.serviceWorker?.register('./sw.js').catch(()=>{})
// Public directory contains group numbers and sizes only. Personal data stays sealed.
function directory(note=''){
 stopScan()
 const p=panel('Выберите группу','ПЕТРА ПЕРВОГО   /   ВСЕ ГРУППЫ')
 add(p,'p',groupIndex.length+' групп · '+branchTotal+' учеников')
 add(p,'small','Список на 19 декабря 2026 года')
 const list=add(page,'div','','group-index')
 for(const [id,n] of groupIndex){
  const row=add(list,'div','','group-row')
  const b=button(row,'',()=>accessHelp(id))
  add(b,'span','Группа № '+id)
  add(b,'small',n+' '+(n%100>=11&&n%100<=14?'учеников':n%10===1?'ученик':n%10>=2&&n%10<=4?'ученика':'учеников'))
  add(b,'span','›','badge')
 }
 if(note)add(p,'div',note,'warn')
 const extra=add(page,'details');add(extra,'summary','Другие способы входа')
 button(extra,'Подключить группы',scan,'primary')
 const file=add(extra,'input');file.type='file';file.hidden=true
 file.onchange=()=>importFile(file)
 button(extra,'Открыть файл',()=>file.click(),'import-file')
}
function accessHelp(id){
 box.replaceChildren()
 add(box,'h2','Группа № '+id)
 add(box,'p','Браузер открыл только часть адреса. Чтобы увидеть учеников, откройте ссылку с экрана компьютера камерой телефона или вставьте полную ссылку ниже.')
 const field=add(box,'input');field.type='password';field.placeholder='Вставить ссылку';field.autocomplete='off'
 field.setAttribute('aria-label','Полная ссылка')
 const note=add(box,'small','')
 const submit=()=>{
  const token=readFragment(field.value)
  field.value=''
  if(!token){note.textContent='Скопируйте весь адрес вместе с частью после #.';return}
  sheet.close()
  startDevice(token,id).catch(()=>directory('Не удалось открыть группу.'))
 }
 field.addEventListener('paste',()=>setTimeout(submit,0))
 button(box,'Открыть группу',submit,'primary')
 button(box,'Назад',()=>sheet.close())
 sheet.showModal()
}
function readFragment(raw){
 let value=raw
 try{value=decodeURIComponent(raw)}catch{}
 const part=value.split('#').pop().trim().replace(/[\u200B-\u200F\uFEFF\s]/g,'').replace(/^(?:key=|\/)/,'')
 return /^[\w-]{43}=?$/.test(part)?part.slice(0,43):''
}
let dispatchTable=null,receiptInfo=null
function dispatchFor(g,s){
 const v=dispatchTable?.[g.id+'-'+s.id]
 return v&&s.contact===v.phone&&/^[a-f0-9]{24}\.[A-Za-z0-9_-]{43}$/.test(v.ticket)?v.ticket:''
}
async function loadDispatch(info,record){
 if(!info||record.checked!==snapshotVersion)return null
 try{
  const bytes=b64(sealedDispatch)
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},info.key,bytes.slice(12))
  const table=JSON.parse(new TextDecoder().decode(plain))
  if(table.checked!==record.checked)return null
  for(const g of record.groups)for(const s of g.pupils){
   const guardian=table.guardians?.[g.id+'-'+s.id]
   s.observed=guardian?.observed===true
   s.guardianName=guardian?.name||''
   s.hold=guardian?.reason??'changed'
  }
  if(!android)return null
  receiptInfo=table.status&&{...table.status,checked:table.checked}
  return table.tickets
 }catch{return null}
}
let bootRun=0
async function startDevice(token=readFragment(location.hash),id){
 const run=++bootRun
 if(sheet.open)sheet.close()
 stopScan()
 panel('Открываем группы…','ШАРИФА')
 let saved,access
 try{access=await device('read');if(access)saved=await unpack(access)}catch{}
 await reportEngine.ready
 if(run!==bootRun)return
 let stored=true
 if((token||access?.key&&saved?.checked<snapshotVersion)&&(!saved||saved.checked<snapshotVersion||(saved.checked===snapshotVersion&&android&&!await loadDispatch(access,saved)))){
  try{
   const key=token?await crypto.subtle.importKey('raw',b64(token.replace(/-/g,'+').replace(/_/g,'/')+'='),'AES-GCM',false,['decrypt']):access.key
   token=''
   const res=await fetch('./snapshot.dat?rev='+encodeURIComponent(snapshotVersion),{signal:AbortSignal.timeout(10000),credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'})
   if(!res.ok)throw Error()
   const info={key,bytes:new Uint8Array(await res.arrayBuffer())}
   const incoming=await unpack(info)
   if(incoming.checked!==snapshotVersion)throw Error('version')
   if(run!==bootRun)return
   if(!saved||saved.checked<=incoming.checked){
    try{await device('save',info)}catch{stored=false}
    saved=incoming;access=info
   }
  }catch{
   if(!saved&&run===bootRun){
    if(!navigator.onLine){
     const p=panel('Первый вход требует интернета','ШАРИФА')
     button(p,'Повторить',()=>location.reload(),'primary')
    }else directory('Не удалось загрузить данные учеников. Откройте полную ссылку ещё раз.')
    return
   }
  }
 }
 if(run!==bootRun)return
 if(!saved)return directory()
 // Only clean the URL after a successful durable save. A reload during startup must keep the fragment.
 if(stored&&location.hash&&location.hash!=='#queue'&&!/^#(batch|status)-/.test(location.hash))history.replaceState(null,'',location.pathname)
 dispatchTable=await loadDispatch(access,saved)
 if(run!==bootRun)return
 activate(saved)
 if(saved.checked<snapshotVersion){const p=page.querySelector('.panel');add(p,'div','Открыта предыдущая выгрузка. Подключитесь к интернету и обновите список. Если данные не изменились, откройте личную ссылку.','warn');button(p,'Обновить список',()=>location.reload())}
 const g=id&&saved.groups.find(g=>g.id===id)
 if(g)openGroup(g)
 if(!stored)add(page.querySelector('.panel'),'div','Браузер не сохранил доступ. В следующий раз откройте личную ссылку.','warn')
}
window.addEventListener('hashchange',()=>{
 if(/^#(batch|status)-/.test(location.hash)&&pack){applyBatch(location.hash);return}
 if(readFragment(location.hash))startDevice().catch(()=>directory())
})
startDevice().catch(()=>directory('Откройте ссылку в обычном браузере.'))
