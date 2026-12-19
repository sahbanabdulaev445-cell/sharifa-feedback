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
function directTicket(s){
 if(!android||typeof dispatchFor!=='function'||!s.confirmed||!/^7\d{10}$/.test(s.contact))return ''
 return dispatchFor(current,s)
}
const handedOff=new Set()
function launchBusiness(uri){location.href=uri}
function directChat(s,inQueue=false){
 if(!android||!s.confirmed||!/^7\d{10}$/.test(s.contact))return false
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
 if(reports.length!==1||!navigator.clipboard?.write||!window.ClipboardItem)return share(s,reports)
 started=true
 const group=current
 const item=new ClipboardItem({'image/png':reports[0].file})
 navigator.clipboard.write([item]).then(()=>{
  if(current!==group||sent(s)||!canSend(s))return
  confirmation(s)
  location.href=chatLink(s)
 },()=>{if(current===group)details(s,'Не удалось скопировать PNG. Можно передать его через меню телефона.')}).finally(()=>{started=false})
}
function chooseAction(s){
 if(android){directChat(s);return}
 if(started)return
 if(sent(s)||warning(s))return details(s)
 const reports=prepare(s)
 if(viaChat()||!navigator.canShare?.({files:reports.map(r=>r.file)}))return copyAndChat(s,reports)
 return share(s,reports)
}
const sentKey=s=>'feedback-v1:'+week+':'+current.id+':'+s.id
function sent(s){return localStorage.getItem(sentKey(s))}
function count(g){return g.pupils.filter(s=>localStorage.getItem('feedback-v1:'+week+':'+g.id+':'+s.id)).length}
function warning(s){
 if(!s.confirmed||!s.contact)return !s.contact?'В дневнике нет подтверждённого номера родителя.':'Нужно проверить состав группы.'
 if(day()!==pack.end&&!directTicket(s))return 'Архив. Доступен только чат.'
 const lessons=s.lessons.filter(t=>t.date>=pack.start)
 if(!lessons.length)return 'Нет проведённых занятий за неделю.'
 if(lessons.some(t=>t.conflict))return 'Есть противоречие между явкой и оценкой.'
 if(lessons.some(t=>t.a==null))return 'Не заполнена явка за '+lessons.filter(t=>t.a==null).map(t=>short(t.date)).join(', ')+'. Проверьте отчёт.'
 return ''
}
// Only a deliberate confirmation counts. Android returning to the browser is not a receipt.
const queuePrefix='feedback-v1:queue:'
const queueKey=()=>queuePrefix+week+':'+pack.end+':'+current.id
function queueState(){
 try{
  const q=JSON.parse(localStorage.getItem(queueKey()))
  if(q?.checked===pack.checked&&Array.isArray(q.skip)&&Number.isSafeInteger(q.seq))return q
 }catch{}
 return {checked:pack.checked,skip:[],pending:null,seq:0}
}
function saveQueue(q){
 q.seq++
 localStorage.setItem(queueKey(),JSON.stringify(q))
}
function businessNumber(s){
 if(!s.confirmed||!/^7\d{10}$/.test(s.contact))return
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
// Android round trip. Only an opaque local run id and the ordered result codes return to the site.
const batchKey=()=>queueKey()+':batch'
function beginBatch(){
 const {pending,remaining}=queuePlan(queueState())
 if(pending||!remaining.length)return listGroup()
 const ids=remaining.map(s=>s.id)
 const key=batchKey()
 const old=JSON.parse(localStorage.getItem(key)||'null')
 const same=old?.checked===pack.checked&&JSON.stringify(old.ids)===JSON.stringify(ids)
 const session=same?old.session:Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
 const record={checked:pack.checked,ids,session}
 localStorage.setItem(key,JSON.stringify(record))
 const tickets=remaining.map(directTicket).join(',')
 const fallback=new URL('./install.html?v=2',location.href)
 launchBusiness('intent://batch#Intent;scheme=sharifa-report;package=ru.sharifa.feedback;S.session='+session+';S.batch='+tickets+';S.browser_fallback_url='+encodeURIComponent(fallback.href)+';end')
}
function automatic(s){return localStorage.getItem(sentKey(s)+':auto')===sent(s)&&!!sent(s)}
function applyBatch(hash){
 const m=/^#batch-([a-f0-9]{32})-([ams]{1,70})$/.exec(hash)
 if(!m||!pack)return false
 history.replaceState(null,'',location.pathname)
 for(const group of pack.groups){
  const key=queuePrefix+week+':'+pack.end+':'+group.id+':batch'
  const run=JSON.parse(localStorage.getItem(key)||'null')
  if(run?.session!==m[1]||run.checked!==pack.checked||m[2].length>run.ids.length)continue
  const pupils=run.ids.map(id=>group.pupils.find(s=>s.id===id))
  if(pupils.some(s=>!s))continue
  current=group;filter='all'
  const q=queueState(),time=new Date().toISOString()
  let detected=0,skips=0
  Array.from(m[2]).forEach((code,i)=>{
   const s=pupils[i]
   if(sent(s))return
   if(code==='s'){
    if(!q.skip.includes(s.id))q.skip.push(s.id)
    skips++;return
   }
   if(code==='a'){
    localStorage.setItem(sentKey(s)+':auto',time);detected++
   }
   localStorage.setItem(sentKey(s),time)
   handedOff.delete(sentKey(s))
   q.skip=q.skip.filter(id=>id!==s.id)
   if(q.pending===s.id)q.pending=null
  })
  saveQueue(q)
  localStorage.removeItem(key)
  openGroup(group)
  const p=page.querySelector('.panel')
  add(p,'small','Распознано нажатий «Отправить» · '+detected+'  /  Пропущено · '+skips+'. Доставка не проверялась.','queueInfo')
  return true
 }
 showGroups()
 add(page.querySelector('.panel'),'p','Эта очередь уже учтена или открыта в другом браузере. Проверьте отметки в группе.')
 return true
}
window.addEventListener('storage',e=>{
 if(!pack||!e.key?.endsWith(':batch')||e.newValue!==null||sheet.open)return
 if(current&&e.key===batchKey())listGroup()
 else if(!current&&page.querySelector('input[type=search]'))showGroups()
})
function queueHome(p){
 const q=queueState(),{pending,remaining,skipped,blocked}=queuePlan(q)
 const size=remaining.length+(pending?1:0)
 if(size&&!pending){
  button(p,'Автопереход · '+size,beginBatch,'primary').id='auto-run'
  add(p,'small','Android · Помощник 2.0. Отмечает нажатие «Отправить». Номер проверяете вы.','queueInfo')
 }
 if(size||skipped.length){
  const btn=button(p,pending?'Продолжить очередь':size?'По очереди вручную · '+size:'Вернуться к пропущенным · '+skipped.length,()=>{
   const fresh=queueState()
   if(fresh.seq!==q.seq)return listGroup()
   if(!size)fresh.skip=[]
   if(pending)return showQueue()
   nextReport(fresh)
  },'primary')
  btn.id='start-queue';if(size&&!pending)btn.className='qskip'
 }
 if(blocked.length)add(p,'small','Без готового отчёта или номера · '+blocked.length,'queueInfo')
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
  if(remaining.length)button(top,'Продолжить · '+remaining.length,()=>same()?nextReport(q):showQueue(),'primary')
  if(skipped.length){
   add(top,'p','Пропущены · '+skipped.map(v=>v.full).join(', '))
   button(top,'Пройти пропущенных ещё раз',()=>{
    if(!same())return showQueue()
    q.skip=[];nextReport(q)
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
let allSearch='',groupSearch=''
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
 const p=panel('Выберите группу',pack.branch.toUpperCase()+'   /   ПН · СР · ПТ')
 const n=new Set(pack.groups.flatMap(g=>g.pupils.map(s=>s.id))).size
 add(p,'p',pack.groups.length+' групп · '+n+' учеников')
 add(p,'small','Сверка с дневником '+stamp(pack.checked)+' МСК')
 if(pack.end!==day())add(p,'div','Архив за '+short(pack.start)+' – '+short(pack.end)+'. Проверьте период перед отправкой.','warn')
 const q=searchField(p,'Ученик, группа, преподаватель',allSearch)
 const list=add(page,'div')
 function draw(){
  list.replaceChildren()
  allSearch=q.value
  const term=normalizeQuery(q.value),parts=term.split(' ')
  const hits=term?pack.groups.flatMap(g=>g.pupils.filter(s=>matchesName(s.full,parts)).map(s=>({g,s}))):[]
  hits.sort((a,b)=>a.s.full.localeCompare(b.s.full,'ru'))
  if(hits.length)add(list,'div','Ученики · '+hits.length,'resultLabel')
  for(const {g,s} of hits){
   const done=localStorage.getItem('feedback-v1:'+week+':'+g.id+':'+s.id)
   const item=add(list,'div','','item'+(done?' sent':''))
   const pick=()=>{openGroup(g,s.full)}
   const b=button(item,s.full,()=>{pick();chooseAction(s)},'foundPupil')
   add(b,'small','Группа № '+g.id+' · '+g.time+' · '+g.teacher)
   add(b,'small',done?'✓ Отмечено':!s.contact?'Телефон не указан':android?'Открыть в WhatsApp Business':'Открыть отчёт')
   b.disabled=android&&(!s.confirmed||!/^7\d{10}$/.test(s.contact))
   button(item,'⋯',()=>{pick();details(s)},'more').setAttribute('aria-label','Просмотр · '+s.full+' · '+g.id)
  }
  let first=true
  for(const g of pack.groups){
   if(!matchesName([g.teacher,g.id,g.time].join(' '),parts))continue
   if(hits.length&&first)add(list,'div','Группы','resultLabel')
   first=false
   const c=count(g),item=add(list,'div','','item'+(c&&c===g.pupils.length?' sent':''))
   const b=button(item,'',()=>openGroup(g))
   b.style.display='flex';b.style.alignItems='center';b.style.gap='12px'
   add(b,'span',g.time,'time')
   const info=add(b,'span',g.teacher)
   add(info,'small','Группа № '+g.id+' · Отмечено '+c+' из '+g.pupils.length)
   add(item,'span','›','badge');item.onclick=e=>{if(!b.contains(e.target))b.click()}
  }
  if(!list.children.length)add(list,'p','Ничего не найдено. Попробуйте часть имени или фамилии.','resultLabel')
 }
 q.oninput=draw;draw()
 const d=add(page,'details');add(d,'summary','Как отправить отчёт')
 add(d,'p','Нажмите на имя ученика. В браузере выберите WhatsApp и нужного родителя. На Android нажмите имя для перехода в WhatsApp Business. Подробности открываются через ⋯. Проверьте получателя, нажмите «Отправить» и подтвердите отправку после возврата.')

 button(page,'Обновить данные',()=>onboard())
}
function openGroup(group,query=''){
 groupSearch=query
 current=group;filter='all';scrollTo(0,0)
 if(location.hash!=='#group')history.pushState(null,'','#group')
 listGroup()
}

function listGroup(){
 const g=current,p=panel(g.teacher,'ГРУППА № '+g.id+'   /   '+g.time)
 p.prepend(button(document.createDocumentFragment(),'‹ Все группы',()=>{history.replaceState(null,'',location.pathname);showGroups()}))
 const c=count(g)
 add(p,'p',short(pack.start)+' – '+short(pack.end)+' · Отмечено '+c+' из '+g.pupils.length)
 add(add(p,'div','','bar'),'i').style.width=(100*c/Math.max(1,g.pupils.length))+'%'
 if(android){
  const hasImages=g.pupils.some(s=>directTicket(s))
  if(hasImages)queueHome(add(p,'div','','queueActions'))
  add(p,'small',hasImages?'Имя → WhatsApp Business с отчётом · ⋯ Подробности':'Имя → чат WhatsApp Business без фото · ⋯ Подробности')
  if(pack.end!==day())add(p,'small','Архив за '+short(pack.start)+' – '+short(pack.end)+'. Сверьте дату отчёта.')
 }else{
  add(p,'small',viaChat()?'Нажмите на имя и вставьте скопированную картинку в чат.':'Нажмите на имя, чтобы передать готовое изображение с текстом.')
  if(navigator.clipboard?.write&&window.ClipboardItem){
   const settings=add(p,'details')
   add(settings,'summary',viaChat()?'Отправка · Чат родителя':'Способ отправки')
   button(settings,viaChat()?'Меню телефона с готовым фото':'Чат с текстом и фото в буфере обмена',()=>{localStorage.setItem(modeKey,viaChat()?'share':'chat');listGroup()},'import-file')
  }
 }
 const search=searchField(p,'Поиск ученика в группе',groupSearch)
 const tabs=add(page,'div','','tabs')
 for(const [key,title] of [['all','Все'],['todo','Остались'],['done','Отмечены']]){
  const b=button(tabs,title,()=>{filter=key;listGroup()});b.setAttribute('aria-pressed',String(filter===key))
 }
 const list=add(page,'div')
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
  b.disabled=android&&(!s.confirmed||!/^7\d{10}$/.test(s.contact))
  add(b,'small',done?(automatic(s)?'✓ Нажато «Отправить»':'✓ Отмечено · '+stamp(done)):s.contact?'Родитель · +'+s.contact:'Телефон не указан')
  const marks=add(b,'span','','marks')
  for(const l of s.lessons.filter(l=>l.date>=pack.start)){
   add(marks,'span',short(l.date)+'  '+(l.a===0?'Н':l.a==null?'?':l.gradeLabel||l.v||'✓'),l.a===0?'miss':l.a==null?'unknown':'')
  }
  if(problem&&!done)add(b,'small',problem.replace(' Проверьте отчёт.',''))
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
 add(page,'small','Н — пропуск, ? — нет отметки, ✓ — присутствовал без оценки.','sub')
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
 if(!canSend(s))return
 const q=queueState()
 if(q.pending===s.id||q.skip.includes(s.id)){
  if(q.pending===s.id)q.pending=null
  q.skip=q.skip.filter(id=>id!==s.id);saveQueue(q)
 }
 localStorage.setItem(sentKey(s),new Date().toISOString())
 sheet.close();listGroup()
}
function canSend(s){return s.confirmed&&s.contact&&(pack.end===day()||!!directTicket(s))&&s.lessons.some(l=>l.date>=pack.start)&&!s.lessons.some(l=>l.date>=pack.start&&l.conflict)}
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
 if(android&&s.confirmed&&s.contact)button(box,'Чат по номеру · +'+s.contact,()=>businessNumber(s),'byNumber')
 const note=warning(s)
 if(note)add(box,'div',note,'warn')
 if(reason)add(box,'p',reason)
 const reports=prepare(s),done=sent(s)
 if(done){
  add(box,'p',automatic(s)?'✓ Распознано нажатие «Отправить». Доставка не подтверждена.':'✓ Подтверждено '+stamp(done)+' МСК')
  button(box,'Отменить мою отметку',()=>{localStorage.removeItem(sentKey(s));localStorage.removeItem(sentKey(s)+':auto');sheet.close();listGroup()})
 }
 if(directTicket(s))button(box,'Открыть в WhatsApp Business',()=>directChat(s),'primary')
 if(!done&&canSend(s)&&navigator.canShare?.({files:reports.map(r=>r.file)}))button(box,'Поделиться отчётом',()=>share(s,reports),'primary')
 add(box,'p',message(s),'message')
 for(const [i,r] of reports.entries()){
  const img=add(box,'img');img.src=r.src;img.alt='Отчёт за неделю'
  const a=link(box,'Скачать PNG'+(reports.length>1?' · '+(i+1):''),r.src);a.download=r.file.name
 }
 if(canSend(s)&&!done){
  const a=link(box,'Открыть WhatsApp с текстом',chatLink(s))
  a.className='primary';a.target='_blank';a.onclick=()=>confirmation(s)
  add(box,'small','Ссылка откроет чат с текстом. Добавьте изображение из загрузок перед отправкой.')
  button(box,'Уже отправил вручную',()=>confirmation(s))
 }
}

const sealedDispatch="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"
const groupIndex=[[420,8],[441,8],[449,14],[442,8],[445,8],[450,7],[443,13],[446,4],[451,10],[447,10],[452,5],[448,7],[453,11],[454,10]]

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
  sheet.close();box.replaceChildren();allSearch=groupSearch='';pack=current=null;$('lock').hidden=true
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
 const p=panel('Выберите группу','ПЕТРА ПЕРВОГО   /   ПН · СР · ПТ')
 add(p,'p',groupIndex.length+' групп · 122 ученика')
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
 if(!android||!info||record.checked!=='2026-12-19T14:50:56.400Z')return null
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
 if(token&&(!saved||saved.checked<'2026-12-19T14:50:56.400Z'||(saved.checked==='2026-12-19T14:50:56.400Z'&&android&&!await loadDispatch(access,saved)))){
  try{
   const key=await crypto.subtle.importKey('raw',b64(token.replace(/-/g,'+').replace(/_/g,'/')+'='),'AES-GCM',false,['decrypt'])
   token=''
   const res=await fetch('./snapshot.dat',{credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'})
   if(!res.ok)throw Error()
   const info={key,bytes:new Uint8Array(await res.arrayBuffer())}
   const incoming=await unpack(info)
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
 const g=id&&saved.groups.find(g=>g.id===id)
 if(g)openGroup(g)
 if(!stored)add(page.querySelector('.panel'),'div','Браузер не сохранил доступ. В следующий раз откройте личную ссылку.','warn')
}
window.addEventListener('hashchange',()=>{
 if(location.hash.startsWith('#batch-')&&pack){applyBatch(location.hash);return}
 if(readFragment(location.hash))startDevice().catch(()=>directory())
})
startDevice().catch(()=>directory('Откройте ссылку в обычном браузере.'))
