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
// 4.4.1 could skip before handing over the image. Include those untouched
// reports in a group run even when there are other, new reports.
const chatFailed=(group,s)=>localStorage.getItem(groupKey(group,s)+':why')==='c'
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
 const fallback=new URL('./install.html?v=47',location.href)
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
 const fallback=new URL('./install.html?v=47',location.href)
 launchBusiness('intent://batch#Intent;scheme=sharifa-report;package=ru.sharifa.feedback;S.session='+session+';S.batch='+tickets+(only?';S.single=yes':'')+(verified?';S.verified=yes':'')+';S.causes=yes'+(phoneIndex()?';S.status='+phoneIndex().ticket:'')+';S.browser_fallback_url='+encodeURIComponent(fallback.href)+';end')
}
function automatic(s){const key=markedKey(s);return !!key&&localStorage.getItem(key+':auto')===localStorage.getItem(key)}
const skipReason=code=>({
 l:'Уже была попытка отправки. Сверьте чат',
 i:'Не удалось подготовить фото',w:'Не удалось открыть WhatsApp Business',
 c:'Не удалось распознать чат',p:'WhatsApp не открыл предпросмотр фото',
 r:'В списке нет подтверждённого номера',g:'Не удалось начать переписку',
 d:'В чате есть черновик',n:'На экране фото не виден полный номер',
 z:'Получатель не совпадает с номером отчёта',t:'Не удалось проверить подпись фото',
 b:'Не найдена кнопка отправки фото',f:'Android отклонил нажатие',
 u:'Результат нажатия неизвестен. Сверьте чат',v:'Не удалось прочитать экран фото'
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
  const skippedReports=[]
  let detected=0,skips=0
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
    skippedReports.push({group,s,why});skips++;return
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
  localStorage.removeItem(key)
  openGroup(pack.groups.find(g=>String(g.id)===String(run.originGroupId))||targets[0].group)
  const p=page.querySelector('.panel')
  if(detected)add(p,'small','Нажато «Отправить» · '+detected+'  /  Доставка не проверялась','queueInfo')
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
 if(typeof snapshotVersion!=='undefined')link(other,'Установить помощник 4.7','./install.html?v=47').className='helperUpdate'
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
  add(box,'p',automatic(s)?'✓ Распознано нажатие «Отправить». Доставка не подтверждена.':'✓ Подтверждено '+stamp(done)+' МСК')
  button(actions,'Отменить мою отметку',()=>{undoMark(s);sheet.close();listGroup()})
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
