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
 const fallback=new URL('./install.html?v=54',location.href)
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
 const fallback=new URL('./install.html?v=54',location.href)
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
 if(typeof snapshotVersion!=='undefined')link(other,'Установить помощник 5.4','./install.html?v=54').className='helperUpdate'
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
const snapshotVersion="2026-12-26T12:23:14.646Z"
const branchTotal=217
const groupIndex=[[427,15],[429,12],[435,5],[439,8],[654,7],[604,6],[436,4],[599,10],[428,7],[440,6],[437,3],[619,7],[420,8],[441,8],[449,13],[442,8],[445,8],[450,7],[443,13],[446,5],[451,10],[447,10],[452,5],[448,7],[453,11],[454,10],[602,5],[676,6]]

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
