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
 const fallback=new URL('./install.html?v=51',location.href)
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
const markLabel=s=>byAttempt(s)?'✓ Учтено по попытке':'✓ Отправлено'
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
  for(const id of q.skip){
   const s=g.pupils.find(p=>p.id===id)
   if(!s||q.pending===id||sent(s)||!chatAttempt(localStorage.getItem(groupKey(g,s)+':why')))continue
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
 const fallback=new URL('./install.html?v=51',location.href)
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
 if(current&&location.hash==='#group')listGroup()
 else if(!current&&page.querySelector('input[type=search]'))showGroups()
})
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
  add(p,'div',current.pupils.some(byAttempt)?'✓ Все ученики отмечены':'✓ Все отчёты отправлены','queueDone')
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
 if(typeof snapshotVersion!=='undefined')link(other,'Установить помощник 5.1','./install.html?v=51').className='helperUpdate'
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
 add(tools,'span',rows.length?Math.round(done.length*100/rows.length)+(attempts.length?'% отмечено':'% отправлено'):'Нет учеников')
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
   add(box,'p','✓ Учтено по прошлой попытке. Повторно отчёт не уйдёт.')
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
