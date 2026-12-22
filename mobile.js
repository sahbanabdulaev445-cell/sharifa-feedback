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
   return beginBatch([s],true)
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
// Keep the order of the class. Insert other reports to the same guardian
// immediately after the first child, once per report, even across groups.
// A failed chat or greeting precedes the photo button. Allow the next
// group run to include these pupils, still respecting all weekly marks.
const chatFailed=(group,s)=>['c','g'].includes(localStorage.getItem(groupKey(group,s)+':why'))
function autoRoots(group,state){
 return group.pupils.filter(s=>!sentFor(group,s)&&!needsCheck(s)&&state.pending!==s.id&&
  (!state.skip.includes(s.id)||chatFailed(group,s))&&directTicketFor(group,s)&&canSendFor(group,s))
}
function familyPlan(roots,retry=null,includeChatFailures=false){
 const families=new Map(),entries=[],included=new Set()
 for(const s of roots){
  const key=familyKey(s)
  if(key&&!families.has(key))families.set(key,[])
 }
 for(const group of [current,...pack.groups.filter(g=>g!==current)]){
  const q=queueState(group)
  for(const s of group.pupils){
   const family=families.get(familyKey(s))
   if(!family||sentFor(group,s)||needsCheck(s)||q.pending===s.id||(q.skip.includes(s.id)&&s!==retry&&!(includeChatFailures&&chatFailed(group,s)))||!directTicketFor(group,s)||!canSendFor(group,s))continue
   const pupil=String(s.id)
   if(included.has(pupil))continue
   included.add(pupil)
   family.push({group,s})
  }
 }
 for(const s of roots){
  const key=familyKey(s),family=families.get(key)
  if(!family)continue
  families.delete(key)
  const i=family.findIndex(x=>x.group===current&&x.s===s)
  if(i<0)continue
  entries.push(...family.splice(i,1),...family)
 }
 return entries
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
 const fallback=new URL('./install.html?v=48',location.href)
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
function beginBatch(only,verified=true){
 const {pending,remaining}=queuePlan(queueState())
 if(!only&&pending&&!verified)return showQueue()
 const entries=familyPlan(only||(verified?autoRoots(current,queueState()):remaining),only?.[0],verified&&!only).filter(e=>!sent(e.s)).slice(0,70)
 if(!entries.length)return listGroup()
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
 const fallback=new URL('./install.html?v=48',location.href)
 launchBusiness('intent://batch#Intent;scheme=sharifa-report;package=ru.sharifa.feedback;S.session='+session+';S.batch='+tickets+(only?';S.single=yes':'')+(verified?';S.verified=yes':'')+';S.causes=yes'+(phoneIndex()?';S.status='+phoneIndex().ticket:'')+';S.browser_fallback_url='+encodeURIComponent(fallback.href)+';end')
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
 const state=queueState(),{remaining,skipped}=queuePlan(state)
 if(!autoRoots(current,state).length&&skipped.length){
  state.skip=state.skip.filter(id=>!skipped.some(s=>s.id===id))
  saveQueue(state)
 }
 if(location.hash==='#queue')closeQueue()
 beginBatch(null,true)
}
function queueHome(p){
 const q=queueState(),{pending,remaining,skipped,blocked}=queuePlan(q)
 const roots=autoRoots(current,q),plan=familyPlan(roots,null,true),extra=plan.length-roots.length
 if(plan.length||skipped.length){
  const run=button(p,plan.length?'Отправить по очереди':'Повторить автоматически',()=>{
   if(queueState().seq!==q.seq)return listGroup()
   autoContinue()
  },'primary')
  run.id='auto-run'
  add(run,'span',String(Math.min(70,plan.length||skipped.length)))
  if(extra)add(p,'small','Включены дети из других групп · '+extra,'queueInfo')
  const incomplete=plan.filter(({s})=>s.lessons.some(l=>l.date>=pack.start&&l.date<=pack.end&&l.a==null)).length
  if(incomplete)add(p,'small','Неполная явка в журнале · '+incomplete,'queueInfo')
 }
 if(pending)add(p,'small','Прошлая отправка без подтверждения · 1','queueInfo')
 if(blocked.length)add(p,'small','Нет отчёта или номера · '+blocked.length,'queueInfo')
 const other=add(p,'details','','queueExtra')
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
 if(typeof snapshotVersion!=='undefined')link(other,'Установить помощник 4.8','./install.html?v=48').className='helperUpdate'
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
 add(info,'b','Отмечено '+c+' из '+g.pupils.length)
 add(add(p,'div','','bar'),'i').style.width=(100*c/Math.max(1,g.pupils.length))+'%'
 if(android){
  const hasImages=g.pupils.some(s=>directTicket(s))
  if(hasImages)queueHome(add(p,'div','','queueActions'))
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
  add(b,'small',done?(automatic(s)?'✓ Нажато «Отправить»':'✓ Отмечено · '+stamp(done)):s.contact?'Родитель · +'+s.contact:'Телефон не указан')
  const marks=add(b,'span','','marks');marks.hidden=android
  for(const l of s.lessons.filter(l=>l.date>=pack.start)){
   add(marks,'span',short(l.date)+'  '+(l.a===0?'Н':l.a==null?'?':l.gradeLabel||l.v||'✓'),l.a===0?'miss':l.a==null?'unknown':'')
  }
  if(problem&&!done)add(b,'small',problem.replace(' Проверьте отчёт.',''))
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
