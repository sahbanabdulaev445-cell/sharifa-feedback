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
  localStorage.removeItem(key);localStorage.removeItem(key+':auto')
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
// Only a deliberate confirmation counts. Android returning to the browser is not a receipt.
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
function mergeStatus(codes){
 const info=phoneIndex()
 if(!info||!codes||codes.length!==info.ids.length||!/^[amux]+$/.test(codes))return null
 const pupils=new Map(pack.groups.flatMap(g=>g.pupils.map(s=>[String(s.id),s])))
 if(info.ids.some(id=>!pupils.has(id)))return null
 const time=new Date().toISOString()
 let recovered=0
 info.ids.forEach((id,i)=>{
  const s=pupils.get(id),key=sentKey(s),code=codes[i]
  if(sent(s)||code==='x'||localStorage.getItem(key+':undo'))return
  if(code==='u'){localStorage.setItem(key+':check','1');return}
  if(code==='a')localStorage.setItem(key+':auto',time)
  localStorage.setItem(key,time)
  localStorage.removeItem(key+':check')
  for(const g of pack.groups){
   if(!g.pupils.some(p=>String(p.id)===id))continue
   localStorage.removeItem(groupKey(g,s)+':why')
   const state=queueState(g)
   if(state.pending===s.id||state.skip.includes(s.id)){
    if(state.pending===s.id)state.pending=null
    state.skip=state.skip.filter(x=>x!==s.id)
    saveQueue(state,g)
   }
  }
  handedOff.delete(key)
  recovered++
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
 c:'В прошлой попытке нет отметки об отправке фото',p:'WhatsApp не открыл предпросмотр фото',
 r:'В списке нет подтверждённого номера',g:'В прошлой попытке нет отметки об отправке фото',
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
   if(sentFor(group,s))return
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
   if(code==='a'){
    localStorage.setItem(keyFor+':auto',time);detected++
   }
   localStorage.removeItem(groupKey(group,s)+':why')
   localStorage.removeItem(keyFor+':undo')
   localStorage.removeItem(keyFor+':check')
   localStorage.setItem(keyFor,time)
   handedOff.delete(keyFor)
   q.skip=q.skip.filter(id=>id!==s.id)
   if(q.pending===s.id)q.pending=null
   saveQueue(q,group)
  })
  if(m[4])mergeStatus(m[4])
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
    const status=row.done?'✓ Отправлено':row.review?'Проверить чат':row.ready?'Без отметки':'Нет готового отчёта'
    add(who,'small','№ '+row.groups.join(', ')+' · '+status)
    if(row.done)who.classList.add('weekSent')
   }
  },style)
  b.setAttribute('aria-expanded','false')
  add(b,'strong',String(items.length));add(b,'span',label)
 }
 selector('Всего',rows,'weekAll')
 selector('Отправлено',done,'weekSent')
 selector('Без отметки',todo,'weekTodo')
 if(review.length){
  const pending=add(overview,'div')
  overview.insertBefore(pending,list)
  selector('Проверить в чате',review,'weekReview',pending)
 }
}
function showGroups(){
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
   add(b,'small',done?'✓ Отмечено':reportMissing(g,s)?'Нет отчёта за неделю':!s.contact?'Телефон не указан':android?'Открыть в WhatsApp Business':'Открыть отчёт')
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
 add(d,'p',android?'В группе нажмите «Отправить по очереди». В «Отправлено» учитывается нажатие «Отправить» или ваше ручное подтверждение. Каждый ученик считается один раз. В «Без отметки» входят и ученики без готового отчёта. Доставку проверяйте в чате.':'Выберите ученика и передайте отчёт через WhatsApp.')

 button(page,'Обновить данные',()=>onboard())
}
function openGroup(group,query=''){
 groupSearch=query
 current=group;filter='all';scrollTo(0,0)
 if(location.hash!=='#group')history.pushState(null,'','#group')
 listGroup()
}

function listGroup(){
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
  if(android&&done)add(b,'small','✓ Отправлено','sentLabel')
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
 const q=queueState()
 if(q.pending===s.id||q.skip.includes(s.id)){
  if(q.pending===s.id)q.pending=null
  q.skip=q.skip.filter(id=>id!==s.id);saveQueue(q)
 }
 localStorage.removeItem(sentKey(s)+':undo')
 localStorage.removeItem(sentKey(s)+':check')
 localStorage.removeItem(groupKey(current,s)+':why')
 localStorage.setItem(sentKey(s),new Date().toISOString())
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
  add(box,'p',automatic(s)?'✓ Нажатие «Отправить» на фото учтено.':'✓ Подтверждено '+stamp(done)+' МСК')
  button(actions,'Отменить мою отметку',()=>{undoMark(s);sheet.close();listGroup()})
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
