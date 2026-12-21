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
 if(sent(s)||!android||!/^7\d{10}$/.test(s.contact))return false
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
 if(sent(s))return details(s)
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
const canQueue=s=>!!directTicket(s)&&canSend(s)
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
 return group.pupils.filter(s=>!sentFor(group,s)&&state.pending!==s.id&&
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
   if(!family||sentFor(group,s)||q.pending===s.id||(q.skip.includes(s.id)&&s!==retry&&!(includeChatFailures&&chatFailed(group,s)))||!directTicketFor(group,s)||!canSendFor(group,s))continue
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
 const session=same?old.session:Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
 const record={checked:pack.checked,ids,session,originGroupId:current.id,entries:entries.map(e=>({groupId:e.group.id,id:e.s.id}))}
 localStorage.setItem(key,JSON.stringify(record))
 const tickets=entries.map(e=>directTicketFor(e.group,e.s)).join(',')
 const fallback=new URL('./install.html?v=46',location.href)
 launchBusiness('intent://batch#Intent;scheme=sharifa-report;package=ru.sharifa.feedback;S.session='+session+';S.batch='+tickets+(only?';S.single=yes':'')+(verified?';S.verified=yes':'')+';S.causes=yes;S.browser_fallback_url='+encodeURIComponent(fallback.href)+';end')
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
 const m=/^#batch-([a-f0-9]{32})-([ams]{1,70})(?:-([a-z]{1,70}))?$/.exec(hash)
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
   localStorage.setItem(keyFor,time)
   handedOff.delete(keyFor)
   q.skip=q.skip.filter(id=>id!==s.id)
   if(q.pending===s.id)q.pending=null
   saveQueue(q,group)
  })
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
 if(typeof snapshotVersion!=='undefined')link(other,'Установить помощник 4.6','./install.html?v=46').className='helperUpdate'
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
function showGroups(){
 sessionStorage.removeItem(queuePrefix+'active')
 current=null;filter='all';scrollTo(0,0)
 const p=panel('Выберите группу',pack.branch)
 add(p,'small',(pack.end!==day()?'Архив · ':'')+short(pack.start)+' – '+short(pack.end)+'.'+pack.end.slice(0,4))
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
 add(d,'p',android?'В группе нажмите «Отправить по очереди». Зелёная отметка означает нажатие или подтверждение вручную. Доставку проверяйте в чате.':'Выберите ученика и передайте отчёт через WhatsApp.')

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
  if(!done&&android&&queueState().skip.includes(s.id)){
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
 if(directTicket(s)&&!done){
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
let dispatchTable=null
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
  return table.checked===record.checked?table.tickets:null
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
 if(stored&&location.hash&&location.hash!=='#queue'&&!location.hash.startsWith('#batch-'))history.replaceState(null,'',location.pathname)
 dispatchTable=await loadDispatch(access,saved)
 if(run!==bootRun)return
 activate(saved)
 if(saved.checked<snapshotVersion){const p=page.querySelector('.panel');add(p,'div','Открыта предыдущая выгрузка. Подключитесь к интернету и обновите список. Если данные не изменились, откройте личную ссылку.','warn');button(p,'Обновить список',()=>location.reload())}
 const g=id&&saved.groups.find(g=>g.id===id)
 if(g)openGroup(g)
 if(!stored)add(page.querySelector('.panel'),'div','Браузер не сохранил доступ. В следующий раз откройте личную ссылку.','warn')
}
window.addEventListener('hashchange',()=>{
 if(location.hash.startsWith('#batch-')&&pack){applyBatch(location.hash);return}
 if(readFragment(location.hash))startDevice().catch(()=>directory())
})
startDevice().catch(()=>directory('Откройте ссылку в обычном браузере.'))
