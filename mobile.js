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
 if(sent(s)||needsCheck(s)||!android||!/^7\d{10}$/.test(s.contact))return false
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
 if(sent(s)||needsCheck(s))return details(s)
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
 localStorage.setItem(sentKey(s)+':undo','1')
 for(const key of [sentKey(s),...legacyKeys(s)]){
  localStorage.removeItem(key);localStorage.removeItem(key+':auto');localStorage.removeItem(key+':attempt')
 }
}
function warning(s){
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
 if(sent(s))return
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
const familyKey=s=>/^7\d{10}$/.test(s.contact)?s.contact:''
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
 const fallback=new URL('./install.html?v=52',location.href)
 launchBusiness('intent://status#Intent;scheme=sharifa-report;package=ru.sharifa.feedback;S.session='+id+';S.status='+info.ticket+';S.browser_fallback_url='+encodeURIComponent(fallback.href)+';end')
}
const needsCheck=s=>!sent(s)&&!!localStorage.getItem(sentKey(s)+':check')
// The operator counts the two legacy chat warnings as attempts for this week.
// Keep that decision distinct from a tap reported by the phone.
const chatAttempt=code=>code==='c'||code==='g'
function byAttempt(s){
 const value=localStorage.getItem(sentKey(s)+':attempt')
 return !!value&&value===sent(s)
}
const markLabel=s=>byAttempt(s)?'✓ Отправлено · по попытке':'✓ Отправлено'
function recordWeeklyMark(s,kind,time=new Date().toISOString()){
 const key=sentKey(s)
 if(sent(s)&&(!byAttempt(s)||kind==='attempt'))return false
 if(kind==='attempt'&&(needsCheck(s)||localStorage.getItem(key+':undo')))return false
 for(const flag of ['auto','attempt']){
  if(kind===flag)localStorage.setItem(key+':'+flag,time)
  else localStorage.removeItem(key+':'+flag)
 }
 localStorage.setItem(key,time)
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
 if(!info||!codes||codes.length!==info.ids.length||!/^[amux]+$/.test(codes))return null
 const pupils=new Map(pack.groups.flatMap(g=>g.pupils.map(s=>[String(s.id),s])))
 if(info.ids.some(id=>!pupils.has(id)))return null
 const time=new Date().toISOString()
 let recovered=0
 info.ids.forEach((id,i)=>{
  const s=pupils.get(id),key=sentKey(s),code=codes[i]
  if(code==='x'||localStorage.getItem(key+':undo'))return
  if(code==='u'){if(!sent(s))localStorage.setItem(key+':check','1');return}
  if(recordWeeklyMark(s,code==='a'?'auto':'manual',time))recovered++
 })
 return recovered
}
function beginBatch(only){
 restoreAttempts()
 const entries=automaticPlan(current,only).slice(0,70)
 if(!entries.length)return listGroup()
 saveCarry(current,entries)
 const ids=entries.map(e=>e.group.id+'-'+e.s.id)
 const key=batchKey()
 let old
 try{old=JSON.parse(localStorage.getItem(key))}catch{}
 const same=old?.checked===pack.checked&&JSON.stringify(old.ids)===JSON.stringify(ids)
 const session=same?old.session:newSession()
 if(!same&&old?.checked===pack.checked&&/^[a-f0-9]{32}$/.test(old.session)){
  // Preserve delayed callbacks if another run starts in this group.
  localStorage.setItem(queueKey()+':'+old.session+':batch',JSON.stringify(old))
 }
 const record={checked:pack.checked,ids,session,originGroupId:current.id,entries:entries.map(e=>({groupId:e.group.id,id:e.s.id}))}
 localStorage.setItem(key,JSON.stringify(record))
 const tickets=entries.map(e=>directTicketFor(e.group,e.s)).join(',')
 const fallback=new URL('./install.html?v=52',location.href)
 launchBusiness('intent://batch#Intent;scheme=sharifa-report;package=ru.sharifa.feedback;S.session='+session+';S.batch='+tickets+(only?';S.single=yes':'')+';S.verified=yes;S.causes=yes'+(phoneIndex()?';S.status='+phoneIndex().ticket:'')+';S.browser_fallback_url='+encodeURIComponent(fallback.href)+';end')
}
function automatic(s){const key=markedKey(s);return !!key&&localStorage.getItem(key+':auto')===localStorage.getItem(key)}
const skipReason=code=>({
 l:'Уже была попытка отправки. Сверьте чат',
 i:'Не удалось подготовить фото',w:'Не удалось открыть WhatsApp Business',
 p:'WhatsApp не открыл предпросмотр фото',
 r:'В списке нет подтверждённого номера',
 d:'В чате есть черновик',n:'На экране фото не виден полный номер',
 z:'Получатель не совпадает с номером отчёта',t:'Не удалось проверить подпись фото',
 b:'Не найдена кнопка отправки фото',f:'Android отклонил нажатие',
 u:'Результат нажатия неизвестен. Сверьте чат',v:'Не удалось проверить фото до отправки'
}[code]||'Нет подтверждения отправки')
function applyBatch(hash){
 const sync=/^#status-([a-f0-9]{32})~([amux]+)$/.exec(hash)
 if(sync&&pack){
  history.replaceState(null,'',location.pathname)
  if(localStorage.getItem(statusKey())!==sync[1])return false
  localStorage.removeItem(statusKey())
  const n=mergeStatus(sync[2])
  showGroups()
  add(page.querySelector('.weekOverview'),'small',n===null?'Не удалось сверить отметки':n?'Восстановлено отметок · '+n:'Отметки сверены','syncResult')
  return true
 }
 const m=/^#batch-([a-f0-9]{32})-([ams]{1,70})(?:-([a-z]{1,70}))?(?:~([amux]+))?$/.exec(hash)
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
   if(sentFor(group,s)&&(!byAttempt(s)||code==='s'))return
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
  const run=button(p,'Отправить отчёт автоматически',()=>{
   if(origin!==current||run.disabled)return
   run.disabled=true
   try{autoContinue()}finally{setTimeout(()=>{run.disabled=false},1200)}
  },'primary')
  run.id='auto-run'
  add(run,'span',String(Math.min(70,plan.length)))
  if(extra)add(p,'small','Включены братья и сёстры из других групп · '+extra,'queueInfo')
 }else if(count(current)===current.pupils.length){
  add(p,'div','✓ Все отчёты отправлены','queueDone')
 }else{
  add(p,'small','Нет готовых отчётов для автоотправки','queueInfo')
 }
 if(pending)add(p,'small','Проверьте прошлую ручную отправку','queueInfo')
 const other=el('details','','queueExtra')
 add(other,'summary','Другие способы')
 if(plan.length||skipped.length||pending){
  button(other,pending?'Продолжить вручную':plan.length?'Отправить вручную':'Проверить пропущенные вручную',()=>{
   const fresh=queueState()
   if(fresh.seq!==q.seq)return listGroup()
   if(pending)return showQueue()
   if(!plan.length)fresh.skip=[]
   nextReport(fresh)
  },'qskip').id='start-queue'
 }
 if(typeof snapshotVersion!=='undefined')link(other,'Установить помощник 5.2','./install.html?v=52').className='helperUpdate'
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
 if(s&&remaining.length)button(top,'Продолжить автоматически · '+remaining.length,()=>same()?autoContinue():showQueue(),'primary').id='auto-resume'
 if(s){
  const card=add(page,'section','','panel queueCard')
  add(card,'small','Текущий отчёт')
  add(card,'h2',s.full)
  add(card,'strong','+'+s.contact,'number')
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
  add(tools,'small','Откройте чат по номеру и проверьте его. Затем вернитесь сюда и повторите передачу отчёта.')
  button(tools,'Чат по номеру',()=>same()?businessNumber(s):showQueue(),'byNumber')
  button(tools,'Повторить с фото',()=>same()?directChat(s,true):showQueue(),'again')
 }else{
  if(remaining.length)button(top,'Продолжить автоматически · '+remaining.length,()=>same()?autoContinue():showQueue(),'primary')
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
 selector('Отправлено',done,'weekSent')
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
   add(b,'small',done?markLabel(s):reportMissing(g,s)?'Нет отчёта за неделю':!s.contact?'Телефон не указан':android?'Открыть в WhatsApp Business':'Открыть отчёт')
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
 add(d,'p',android?'В группе нажмите «Отправить отчёт автоматически». Учитываются нажатия «Отправить», ручные подтверждения и отдельно отмеченные прошлые попытки. Каждый ученик считается один раз. В «Без отметки» входят и ученики без готового отчёта. Доставку проверяйте в чате.':'Выберите ученика и передайте отчёт через WhatsApp.')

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
 add(info,'b','Отправлено '+c+' из '+g.pupils.length)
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
  else add(b,'small',done?'✓ Отмечено · '+stamp(done):s.contact?'Родитель · +'+s.contact:'Телефон не указан')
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
 add(box,'small','Группа № '+current.id+' · '+(s.contact?'Родитель +'+s.contact:'Номер отсутствует'))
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
 if(!sent(s)&&android&&s.contact&&s.confirmed)button(actions,'Чат по номеру · +'+s.contact,()=>businessNumber(s),'byNumber')
 const note=warning(s)
 if(note)add(box,'div',note,'warn')
 if(reason)add(box,'p',reason)
 if(reportMissing(current,s)){if(actions.childElementCount>1)box.append(actions);return}
 const reports=prepare(s),done=sent(s)
 if(done){
  if(byAttempt(s)){
   add(box,'p','✓ Отправлено · по попытке. Повторно отчёт не уйдёт. Подтверждения нажатия с телефона нет.')
   button(box,'Подтвердить отправку',()=>{recordWeeklyMark(s,'manual');sheet.close();listGroup()},'byNumber')
  }else add(box,'p',automatic(s)?'✓ Нажатие «Отправить» на фото учтено.':'✓ Подтверждено '+stamp(done)+' МСК')
  button(byAttempt(s)?box:actions,byAttempt(s)?'Снять отметку и вернуть в очередь':'Отменить мою отметку',()=>{undoMark(s);sheet.close();listGroup()})
 }
 if(!done&&android&&!needsCheck(s)&&queueState().skip.includes(s.id)&&canSend(s)){
  button(box,'Уже нажал «Отправить» на фото',()=>confirmSent(s),'byNumber')
 }
 if(!done&&needsCheck(s)){
  add(box,'p','Попытка уже была. Проверьте фото в чате перед подтверждением.','warn')
  button(box,'Фото отправлено, отметить',()=>confirmSent(s),'primary')
 }else if(directTicket(s)&&!done){
  button(box,'Отправить автоматически',()=>{sheet.close();chooseAction(s)},'primary')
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
 if(!android||!info||record.checked!==snapshotVersion)return null
 try{
  const bytes=b64(sealedDispatch)
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},info.key,bytes.slice(12))
  const table=JSON.parse(new TextDecoder().decode(plain))
  if(table.checked!==record.checked)return null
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
