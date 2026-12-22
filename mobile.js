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
 const fallback=new URL('./install.html?v=50',location.href)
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
 const fallback=new URL('./install.html?v=50',location.href)
 launchBusiness('intent://batch#Intent;scheme=sharifa-report;package=ru.sharifa.feedback;S.session='+session+';S.batch='+tickets+(only?';S.single=yes':'')+';S.verified=yes;S.causes=yes'+(phoneIndex()?';S.status='+phoneIndex().ticket:'')+';S.browser_fallback_url='+encodeURIComponent(fallback.href)+';end')
}
function automatic(s){const key=markedKey(s);return !!key&&localStorage.getItem(key+':auto')===localStorage.getItem(key)}
const skipReason=code=>({
 l:'Уже была попытка отправки. Сверьте чат',
 i:'Не удалось подготовить фото',w:'Не удалось открыть WhatsApp Business',
 c:'Не удалось распознать чат',p:'WhatsApp не открыл предпросмотр фото',
 r:'В списке нет подтверждённого номера',g:'Чат не был готов к отправке фото',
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
 if(typeof snapshotVersion!=='undefined')link(other,'Установить помощник 5.0','./install.html?v=50').className='helperUpdate'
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
