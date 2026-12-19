(()=>{const demo=false;let D,x
const base='Арабские буквы: Узнаёт буквы; Произносит звуки\nСоединение: Различает формы букв; Соединяет буквы\nОгласовки: Читает слоги; Различает долготу\nСлова: Читает слова\nПредложения: Читает фразы\nОсновы таджвида: Различает правила\nТаджвид: Узнаёт нун с сукуном; Узнаёт мим с сукуном\nПрактика: Применяет правила в аятах\nСамостоятельное чтение: Читает без подсказок\nПроверка: Прошёл проверку\nСертификат: Получил сертификат'
// Расширяем только стандартный пример. Ключи первого десятка этапов сохранены.
function examplePath(){
 const reading=base.split('\n').slice(0,10)
 const hifz=Array.from({length:30},(_,i)=>(i===29?'Хафиз · 30 джузов':'Джуз '+(i+1))+': '+(i===29?'Читает наизусть все 30 джузов':'Читает наизусть джуз № '+(i+1)))
 return reading.concat(hifz).join('\n')
}

function courseText(program,demo){
 return demo&&['Коран · пример','Коран · проект'].includes(program.name)&&program.text===base?examplePath():program.text
}
function courseSkills(program,demo){
 return courseText(program,demo).split('\n').flatMap(line=>{
  const [stage,...rest]=line.split(':')
  return rest.join(':').split(';').map(t=>({stage,title:t.trim(),key:program.name+'/'+stage+'/'+t.trim()}))
 })
}

// Одна запись состояния на весь этап. При отмене сохраняем прежние даты уже освоенных навыков.
function markStage(state,program,demo,request,date){
 if(!program?.approved||!Array.isArray(request?.keys))return false
 const keys=new Set(courseSkills(program,demo).filter(t=>t.stage===request.name).map(t=>t.key))
 if(!keys.size||keys.size!==request.keys.length||![...keys].every(k=>request.keys.includes(k)))return false
 const last=new Map()
 let latest
 for(const event of state.events)if(keys.has(event.skill)){
  last.set(event.skill,event)
  latest=event
 }
 const complete=[...keys].every(k=>last.get(k)?.status===3)
 if(complete!==request.done)return false
 for(const skill of keys){
  const before=last.get(skill)
  if(!complete){
   if(before?.status!==3)state.events.push({skill,status:3,date,stageRev:state.rev+1,prior:before&&!before.unmarked?before.status:null})
  }else if(!latest.stageRev||before.stageRev===latest.stageRev){
   state.events.push({skill,status:before.prior??0,date,unmarked:before.prior===null})
  }
 }
 return true
}
if(typeof module!=='undefined')module.exports={base,markStage,courseSkills}

const fields=['Комментарий преподавателя','Личные слова преподавателя','Замечания','Что делать'],statuses=['Впереди','В процессе','Повторить','Освоено']
const days=(a,b)=>(Date.parse(a)-Date.parse(b))/86400000
const range=n=>new Date(Date.parse(D.updated.slice(0,10))-n*86400000).toISOString().slice(0,10)
const logoMark="<svg aria-hidden=\"true\" class=\"mark\" viewBox=\"132 -30 816 816\" fill=\"#ffffff\"><path d=\"M539.99,126.65c13.32-18.21,28.92-33.75,46.8-46.66,43.05-31.05,90.63-43.18,142.77-36.39,48.44,6.3,93.63,32.22,125.17,68.87,34.07,39.57,50.18,88.55,47.76,140.89-3.1,66.71-27.64,128.09-66.68,181.81-.26.35-.61.58-1.02.68l-30.19,6.51c-.54.12-.64-.05-.31-.48,4.98-6.66,9.9-13.32,14.77-19.96,17.29-23.6,30.84-47.56,40.67-71.91,20.63-51.09,30.56-113.07,12.38-165.63-17.78-51.37-60.17-94.4-111.9-111.71-49.56-16.56-97-12.36-142.33,12.59-33.87,18.66-60.81,48.02-78.12,82.63-.23.46-.48.46-.71,0-40.26-81.15-131.17-125.58-219.22-95.74-71.03,24.08-121.41,91.27-122.55,166.27-1.14,75.91,30.56,145.33,77.38,203.35.45.53.33.73-.35.58l-29.96-6.48c-.41-.1-.74-.31-.99-.66-39.65-53.69-64.22-116.07-67.03-182.87-2.18-51.83,13.63-99.64,47.22-139.21,40.25-47.45,100.63-74.25,162.73-71.36,60.95,2.83,116.62,36.31,152.71,84.84.33.44.68.44,1.01,0\"/><path d=\"M538.41,193.52c-5.52,26.62-8.19,54.9-1.9,81.51.03.08.13.13.21.12.07-.02.1-.07.12-.12,5.8-26.47,5.11-54.86,1.86-81.5-.07-.61-.16-.63-.3-.02M598.78,460.44c15.74-57.17,43.85-107.37,84.35-150.6.03-.05.1-.07.15-.03.05.03.07.1.03.15-14.9,33.19-27.74,82.4,28.56,84.02,15.66.46,31.12-.99,46.38-4.35.31-.07.48-.1.49-.1.15.07.21.23.15.36-.03.08-.08.15-.16.16-14.49,5.26-28,11.65-40.51,19.2-23.06,13.89-42.21,32.24-57.45,55.01-9.33,13.93-17.44,27.72-24.33,41.42-.2.38-.51.69-.87.92-39.26,22.89-73.75,52.19-95.75,92.56-.23.4-.44.4-.66,0-15.15-28.64-36.46-52.52-63.9-71.66-12.72-8.87-23.6-15.85-32.62-20.96-.38-.21-.66-.53-.84-.92-4.24-9.13-8.83-18.01-13.79-26.68-24.8-43.33-62.59-72.17-108.95-88.98-.28-.1-.31-.25-.08-.45.12-.1.23-.13.4-.1,24.7,5.57,78.27,13.78,87.03-20.44,4.29-16.78-3.54-42.01-11.5-57.86-.81-1.6-.59-1.75.63-.46,34.86,37.03,60.58,80.13,77.18,129.29,2.37,7.02,4.6,14.02,6.69,21.01.03.1.13.16.23.15.1-.02.16-.12.15-.21-2.6-42.37-17.32-82.47-40.49-117.8-14.11-21.52-31.07-42.45-50.86-62.77-.12-.12-.15-.25-.08-.38.02-.03.03-.07.05-.1.03-.05.12-.07.16-.02h.02c26.73,19.69,58.32,41.53,92.08,44.35,11.7.96,26.53-2.01,35.33-10.37.33-.31.51-.73.51-1.17.46-28.78,3.64-57.24,9.54-85.37,2.72-12.9,6.97-26.14,12.76-39.72.07-.12.21-.16.35-.12.1.05.15.15.13.25-.38,3.25,3.36,9.79,4.6,12.97,6.34,16.3,10.07,34.13,12.57,51.42,2.82,19.45,4.55,38.84,5.21,58.19.03.74.46,1.4,1.12,1.71,9.34,4.43,19.18,6.64,29.53,6.63,32.32-.08,69.28-18.74,94.32-37.25,4.43-3.28,4.73-2.93.91,1.05-47.02,48.91-85.6,108.18-89.19,177.96-.08,1.38.07,1.4.44.08\"/><path d=\"M615.22,237.69c-9.01-4.35-17.35-2.97-24.98,4.15-.33.31-.28.53.13.68,4.12,1.38,8.55,2.26,12.16,4.19,9.06,4.89,16.99,11.4,23.8,19.55.33.4.58.35.71-.15,3.71-13.35-.23-22.83-11.82-28.41M633.27,257.9c0,15.21-12.33,27.54-27.54,27.54s-27.52-12.33-27.52-27.54,12.33-27.54,27.52-27.54,27.54,12.33,27.54,27.54\"/><path d=\"M452.7,266.28c-4.43-25.26,30.42-36.69,42.44-13.83,3.48,6.63,6.86,13.33,10.17,20.12.21.44.18.86-.08,1.27-9.2,13.63-22.17,20.4-38.89,20.34-.48,0-.82-.21-1.02-.64-4.28-8.41-11.21-19.22-12.61-27.26\"/><path d=\"M698.53,346.98c9.46,2.88,15.82,7.14,22.25,14.67.3.33.49.3.63-.13,4.27-14.62-11.62-25.3-23.01-15.13-.31.28-.26.48.13.59M725.46,356.66c0,9.67-7.84,17.52-17.52,17.52s-17.52-7.84-17.52-17.52,7.84-17.52,17.52-17.52,17.52,7.84,17.52,17.52\"/><path d=\"M395.84,367.32c-5.42,9.03-13.32,14.55-23.68,16.58-.45.1-.79-.03-1.09-.38-5.17-6.16-13.38-14.4-15.24-21.29-4.6-16.91,16.46-29.52,29.73-17.77,3.58,3.16,9.28,10.81,13.37,15.99.3.36.33.74.12,1.15-1.05,1.99-2.11,3.91-3.2,5.72\"/><path d=\"M151.25,435.99c120.23,74.81,240.45,149.59,360.69,224.37,8.52,5.31,16.63,11.04,24.84,16.76.4.26.58.64.58,1.12v35.04c0,.76-.31.94-.94.51L143.23,456.58c-.3-.2-.46-.48-.46-.84v-24.14c0-.45.21-.56.61-.33,2.69,1.55,5.31,3.11,7.88,4.73\"/><path d=\"M568.07,660.2c122.73-76.34,245.41-152.78,368.23-228.95.45-.28.66-.16.66.36v23.9c0,.51-.21.91-.63,1.17l-393.19,257.26c-.56.36-.86.21-.86-.46v-35.15c.02-.45.21-.86.58-1.12,8.31-5.83,16.37-11.5,25.22-17.01\"/><path d=\"M409.22,503.95c39.44,18.71,80.06,45.65,105.92,81.2,16.53,22.73,23.8,48.16,21.84,76.31-.02.25-.23.43-.48.41-.07,0-.13-.03-.2-.07l-356.62-221.75s-.05-.1-.02-.15c.02-.02.05-.03.08-.03,78.71,10.23,157.55,29.95,229.48,64.08\"/><path d=\"M666.1,505.72c72.55-35.33,153.24-55.54,233-65.87.05,0,.08-.03.08-.08.02-.84.07-.82.15.02,0,.12-.03.2-.12.25l-356.26,221.5c-.49.31-.77.16-.82-.41-8.21-73.88,66.85-127.59,123.97-155.4\"/></svg>"
const fmt=v=>v==null?'—':String(v).replace('.',',')
const short=d=>d?.slice(5,10).split('-').reverse().join('.')||'—'
function stat(ls){
 const grades=ls.map(l=>l.v).filter(Number.isFinite)
 const count=ls.filter(l=>l.a===1||l.a===0).length,present=ls.filter(l=>l.a===1).length
 const mean=grades.length?grades.reduce((a,b)=>a+b)/grades.length:null
 return {mean,count,present,avg:mean==null?null:+mean.toFixed(2),att:count?Math.round(100*present/count)+'%':'—',miss:count?count-present:'—',grades}
}
function calc(p){
 const s=p.state,program=D.programs[s.index||0],list=courseSkills(program,demo)
 const date=D.updated.slice(0,10),history=p.lessons.filter(l=>days(date,l.date)>=0)
 const current=stat(history.filter(l=>days(date,l.date)<7)),old=stat(history.filter(l=>days(date,l.date)>=7&&days(date,l.date)<14))
 for(const t of list){let events=s.events.filter(e=>e.skill===t.key);t.last=events.at(-1);t.past=events.filter(e=>days(D.today,e.date)>=7).at(-1)}
 const done=list.filter(t=>t.last?.status===3),prev=list.filter(t=>t.past?.status===3).length,known=list.some(t=>t.last&&!t.last.unmarked),pct=n=>Math.round(100*n/list.length)
 const delta=known&&list.some(t=>t.past&&!t.past.unmarked)?pct(done.length)-pct(prev):null
 const fresh=done.filter(t=>days(D.today,t.last.date)<7&&t.past?.status!==3)
 const next=list.find(t=>t.last?.status!==3)
 const drop=current.avg!=null&&old.avg!=null&&current.avg<old.avg
 const late=(!s.last||days(D.today,s.last)>=D.period)
 const stuck=D.role!=='teacher'&&known&&days(D.today,s.events[0].date)>=30&&next&&!done.some(t=>days(D.today,t.last.date)<30)
 const monthStart=date.slice(0,7)+'-01'
 const month=stat(history.filter(l=>l.date.slice(0,10)>=monthStart))
 const monthTitle='Оценки за '+new Date(monthStart+'T00:00:00Z').toLocaleDateString('ru-RU',{month:'long',timeZone:'UTC'})
 const monthLabel='С '+new Date(monthStart+'T00:00:00Z').toLocaleDateString('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'})
 return {history,month,monthTitle,monthLabel,all:stat(history),program,list,done,fresh,delta,next,current,old,drop,late,stuck,attention:drop||stuck||current.miss>=2,progress:known&&program.approved?pct(done.length)+'%':'—',stage:known?next?.stage||'Завершено':'Уточнить уровень'}
}

function periodText(){
 const a=new Date(range(6)+'T00:00Z'),b=new Date(range(0)+'T00:00Z')
 const fmtDay=(d,month,year)=>d.toLocaleDateString('ru-RU',{timeZone:'UTC',day:'numeric',month:month?'long':undefined,year:year?'numeric':undefined}).replace(/ г\.$/,'')
 return fmtDay(a,a.getUTCMonth()!==b.getUTCMonth(),a.getUTCFullYear()!==b.getUTCFullYear())+' – '+fmtDay(b,true,true)
}
function plural(n,one,few,many){
 return n%100>=11&&n%100<=14?many:n%10===1?one:[2,3,4].includes(n%10)?few:many
}
const gradeTypes={
 5:['#e4f9e9','#ade5bd','#11632c'],
 4:['#e4f3ff','#b3defc','#10558a'],
 3:['#fff4d7','#ffd990','#884705'],
 2:['#ffeaeb','#ffbabc','#9e1d2f'],
 1:['#ffe4f2','#f4bdde','#88214f']
}
function datedGrades(c,week=false){
 const end=range(0)
 const entries=c.history.filter(l=>week?days(end,l.date)<7:l.date.slice(0,7)===end.slice(0,7)&&(Number.isFinite(l.v)||l.a===0))
  .sort((a,b)=>(a.date+(a.time||'')).localeCompare(b.date+(b.time||'')))
 return entries.map(({date,time,v,a,gradeLabel},i)=>{
  const marked=Number.isFinite(v)
  const [light,base,ink]=a===0?['#ffefef','#ffd4d8','#a01e36']:gradeTypes[Math.round(v)]||['#f5f7fb','#dce5ed','#3b5064']
  const weekday=['Вс','Пн','Вт','Ср','Чт','Пт','Сб'][new Date(date).getUTCDay()]
  const same=entries[i-1]?.date===date||entries[i+1]?.date===date
  const label=marked?(gradeLabel||fmt(v)):a===0?(week?'Пропуск':'Н'):a===1?'Без оценки':'Нет отметки'
  const stamp=short(date)
  return {light,base,ink,marked,label,stamp,weekday,when:same&&time?time.slice(0,5):weekday}
 })
}
function gradeTiles(c,week){
 const entries=datedGrades(c,week)
 return entries.map(({light,base,ink,marked,label,stamp,when})=>
  `<span class="gradeCount${marked?'':' missing'}" style="--light:${light};--base:${base};--digit:${ink}"><b>${esc(label)}</b><span>${week?esc(when)+' · ':''}${stamp}</span></span>`
 ).join('')||'<span class="noGrades">'+(week?'Нет занятий':'Нет оценок')+'</span>'
}
function classInfo(p){
 const raw=String(p.title||p.subject||'')
 const m=raw.match(/(?:\s*·\s*|\s+)(\d{1,2}:\d{2})$/)
 return {topic:m?raw.slice(0,m.index):raw,time:m?.[1]||''}
}
function trendInfo({rate,rateText}){
 return {color:rate>0?'#217918':rate<0?'#b53941':'#466376',value:rate==null?'—':(rate>0?'↑ ':rate<0?'↓ ':'')+rateText,caption:rate==null?'Нет сравнения':'К прошлой неделе'}
}
function absences(m){
 return !m.count?'Нет отметок':!m.miss?'Без пропусков':m.miss+' '+plural(m.miss,'пропуск','пропуска','пропусков')
}
function weeklyScore(m){
 return m.mean==null?'—':fmt(+((m.mean/5)*100).toFixed(1))+'%'
}
const scenery={}
function landscape(kind){
 if(scenery[kind])return scenery[kind]
 const arch=kind==='arch',w=arch?100:600,h=arch?110:68
 const el=document.createElement('canvas')
 el.width=w*3;el.height=h*3
 const g=el.getContext('2d')
 g.scale(3,3)
 function fill(path,color){g.fillStyle=color;g.fill(new Path2D(path))}
 function disk(x,y,r,color){g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()}
 function tower(x,y,k,color){
  g.save();g.translate(x,y);g.scale(k,k)
  fill('M-3 0L-2 -31L-3.5 -34H-2L-1.6 -46H-3V-48H-2Q-4 -51 0 -55Q4 -51 2 -48H3V-46H1.6L2 -34H3.5L2 -31L3 0ZM-.35 -54V-61H.35V-54Z',color)
  disk(0,-57,1,color)
  for(const z of [-33,-47]){g.fillStyle='#ffde9a';g.fillRect(-2.2,z,4.4,.6)}
  g.restore()
 }
 function shrine(x,y,k,color){
  g.save();g.translate(x,y);g.scale(k,k)
  for(const i of [-1,1])tower(i*28,0,i===1?1.17:.96,color)
  fill('M-31 0V-12H-24Q-27 -20 -17 -24Q-10 -21 -11 -12H11Q10 -21 17 -24Q27 -20 24 -12H31V0Z',color)
  fill('M-14 0V-21C-19 -34 -6 -37 0 -44C6 -37 19 -34 14 -21V0ZM-.35 -42V-50H.35V-42Z',color)
  disk(0,-47,1.1,color)
  fill('M-14 -21H14V-20H-14Z','#dda863')
  for(let i=-5;i<=5;i++){g.save();g.translate(5*i,-4);fill('M-1 0V-4L0 -5.5L1 -4V0Z','#ffd68a');g.restore()}
  g.restore()
 }
 if(arch){
  const cut=new Path2D('M2 108V56C2 24 31 16 50 3C69 16 98 24 98 56V108Z')
  g.strokeStyle='#e3bc76';g.lineWidth=4;g.stroke(cut);g.clip(cut)
 }
 const sky=g.createLinearGradient(0,0,0,h)
 ;(arch?['#425a89','#bda2ad','#ffcd99','#fff2bc']:['#fffdf9','#ffefd3','#ffd395','#ffffde']).forEach((v,i)=>sky.addColorStop(i/3,v))
 g.fillStyle=sky;g.fillRect(0,0,w,h)
 const sun=arch?22:310,sy=arch?77:43
 const glow=g.createRadialGradient(sun,sy,6,sun,sy,arch?34:90)
 glow.addColorStop(0,'#fffada');glow.addColorStop(1,'#ffecba00')
 disk(sun,sy,arch?34:90,glow);disk(sun,sy,arch?7:16,'#fffde1')
 const colors=arch?['#b6877e','#706575','#344c5c']:['#d5c9b5','#97b4ab','#518b89','#186367']
 colors.forEach((v,i)=>{
  let path='M0 '+h
  for(let x=0;x<=w;x+=arch?4:8){
   const y=(arch?78:35)+i*(arch?9:8)+Math.sin(x*.038+i*4)*6+Math.cos(x*.113+i*6)*2.5+Math.cos(1.7*x)*1.5-(arch?0:Math.pow((x-300)/300,2)*19)
   path+='L'+x+' '+y
  }
  fill(path+'V'+h+'H0Z',v)
 })
 if(arch){
  shrine(51,109,1.12,'#153f4d')
  tower(91,109,1.35,'#193344')
  tower(8,109,.72,'#183b48')
  for(const [x,y] of [[37,30],[56,20],[72,44],[22,52],[53,44],[40,49]])disk(x,y,.7,'#fff9d8')
 }else{
  shrine(410,64,.85,'#2d6366');shrine(366,62,.55,'#397577');shrine(460,63,.58,'#275e65')
  tower(512,60,.62,'#1a535b');tower(334,65,.66,'#287277')
  fill('M0 42Q160 81 265 60T600 45V68H0Z','#084e53')
 }
 return scenery[kind]=el
}
function make(logo){
 const {rate,rateText}=summaryValues(x),c=x.c,n=x.state.notes
 const brand='#006562',ink='#102f3e',muted='#465d6e'
 const pages=[]
 let g,y
 function box(a,b,w,h,r,fill){
  g.fillStyle=fill;g.beginPath();g.roundRect(a,b,w,h,r);g.fill()
 }
 function font(size,bold){g.font=(bold?'bold ':'')+size+'px "Segoe UI", Arial, sans-serif'}
 function text(s,a,b,size,color=ink,bold=false,align='left',max=320){
  font(size,bold);g.fillStyle=color;g.textAlign=align;g.textBaseline='middle'
  g.fillText(String(s),a,b,max)
 }
 function lines(str,max,size,bold=false){
  font(size,bold)
  const result=[]
  for(const para of String(str).trim().split(/\n/)){
   let row=''
   for(let word of para.trim().split(/\s+/)){
    const candidate=row?row+' '+word:word
    if(g.measureText(candidate).width<=max){row=candidate;continue}
    if(row)result.push(row)
    row=''
    for(const ch of word){
     if(g.measureText(row+ch).width>max){result.push(row);row=''}
     row+=ch
    }
   }
   result.push(row)
  }
  return result
 }
 function icon(key,a,b,color=brand,size=17){
  g.save();g.translate(a,b);g.scale(size/24,size/24);g.strokeStyle=color;g.lineWidth=2.3;g.lineCap='round';g.lineJoin='round';g.stroke(new Path2D(glyphs[key]));g.restore()
 }
﻿ function blend(x1,y1,x2,y2,c1,c2){
  const grad=g.createLinearGradient(x1,y1,x2,y2)
  grad.addColorStop(0,c1);grad.addColorStop(1,c2);return grad
 }
 function card(top,h,color,edge,left=18,width=564){
  box(left,top,width,h,14,edge)
  box(left+1,top+1,width-2,h-2,13,blend(left,top,left+width,top+h,'#ffffff',color))
 }
 function page(){
  const el=document.createElement('canvas')
  el.width=1500;el.height=1875
  g=el.getContext('2d');g.scale(2.5,2.5)
  box(0,0,600,750,0,'#fffdf9')
  box(0,0,600,77,0,blend(0,0,600,85,'#063d45','#047e79'))
  g.save();g.globalAlpha=.12;g.strokeStyle='#ffde9e'
  for(let i=480;i<630;i+=30)for(let j=0;j<68;j+=30){
   g.save();g.translate(i,j);g.strokeRect(-10,-10,20,20);g.rotate(Math.PI/4);g.strokeRect(-10,-10,20,20);g.restore()
  }
  g.restore()
  g.drawImage(logo,17,9,53,53)
  text('Шарифа',77,23,24,'#fff',true)
  text(demo?'Школа Корана · Демо':'Школа Корана',77,48,13,'#fff0c8',false,'left',133)
  box(219,13,1.3,42,0,'#ebc584')
  text('Еженедельный отчёт',237,21,24,'#fff',true)
  icon('calendar',237,40,'#ffde9e',16)
  text(periodText(),260,48,15,'#fff',false,'left',186)
  box(454,33,128,26,13,'#eed298')
  box(455,34,126,24,12,'#075b5f')
  text(x.branch||'—',518,46,14,'#fff6db',true,'center',112)
  for(const [dy,col] of [[0,'#edcd93'],[2,'#fffdf9']]){
   g.save();g.translate(0,dy);g.fillStyle=col;g.fill(new Path2D('M0 76Q30 60 130 67T370 67T600 73V80H0Z'));g.restore()
  }
  const {topic,time}=classInfo(x)
  const names=lines(x.name,176,23,true),groups=lines(topic,154,15)
  const h=Math.max(108,names.length*26+groups.length*18+(time?52:32))
  g.drawImage(landscape('arch'),14,82+(h-108)/2,95,104)
  let lineY=82+(h-names.length*26-groups.length*18-(time?46:26))/2+12
  for(const line of names){text(line,119,lineY,23,ink,true,'left',176);lineY+=26}
  icon('pupils',119,lineY-7,brand,16)
  text('Группа '+(x.group||'—'),141,lineY+1,15,ink,false,'left',154)
  lineY+=21
  icon('book',119,lineY-8,brand,16)
  for(const line of groups){text(line,141,lineY,15,ink,true,'left',154);lineY+=18}
  if(time){icon('history',119,lineY-6,brand,16);text('Время · '+time,141,lineY+2,15,ink,false,'left',154)}
  const top=82+(h-104)/2
  box(300,top+9,1,86,0,'#deb270')
  const border=new Path2D('M26 2H242Q249 2 252 8Q262 9 262 19Q268 22 268 30V74Q268 82 262 85Q262 95 252 96Q249 102 242 102H26Q19 102 16 96Q6 95 6 85Q0 82 0 74V30Q0 22 6 19Q6 9 16 8Q19 2 26 2Z')
  g.save();g.translate(317,top)
  g.fillStyle=blend(0,0,0,103,'#fffaed','#f9e9cf');g.fill(border)
  g.strokeStyle='#d5a252';g.lineWidth=2;g.stroke(border)
  g.translate(134,52);g.scale(.982,.944);g.translate(-134,-52)
  g.strokeStyle='#f9ffff';g.lineWidth=1;g.stroke(border);g.restore()
  for(const sign of [-1,1]){
   g.save();g.translate(451+sign*104,top+56);g.scale(sign,1)
   g.strokeStyle='#bf8839';g.lineWidth=.85;g.stroke(new Path2D('M-3 32Q24 9 10 -32'))
   for(let j=0;j<6;j++){
    const t=j/6
    g.save();g.translate(-3+54*t-41*t*t,32-46*t-18*t*t);g.rotate(.75-1.17*t)
    g.fillStyle='#dca956';g.fill(new Path2D('M0 0Q-7 -4 -6 -11Q1 -6 0 0M0 0Q1 -7 7 -8Q6 -2 0 0'));g.restore()
   }
   g.restore()
  }
  text('Успеваемость недели',451,top+19,16,ink,true,'center',206)
  text(weeklyScore(c.current),402,top+59,49,'#003b3c',true,'center',109)
  const trend=trendInfo({rate,rateText})
  box(463,top+36,85,27,14,blend(463,top+35,463,top+64,rate>0?'#6cba3d':rate<0?'#df646c':'#8195a3',trend.color))
  text(trend.value,505,top+49,17,'white',true,'center',75)
  text(trend.caption,505,top+76,11,ink,false,'center',89)
  y=82+h+8
  return el
 }
 function finish(continued){
  const footer=Math.min(682,Math.ceil(y+4))
  g.drawImage(landscape('footer'),0,footer,600,68)
  text('Преподаватель',21,footer+11,14,muted)
  text(x.teacher||'—',145,footer+11,15,brand,true,'left',continued?360:430)
  if(continued)text('Лист '+(pages.length+1),578,footer+11,14,muted,true,'right',68)
  const output=document.createElement('canvas')
  output.width=el.width;output.height=Math.round((footer+68)*2.5)
  output.getContext('2d').drawImage(el,0,0)
  pages.push(output.toDataURL('image/png'))
 }
 function ensure(height){
  if(y+height<=677)return
  finish(true)
  el=page()
 }
 function figures(){
  const m=c.current,groups=datedGrades(c,true),wide=groups.length>3
  const gap=8,height=wide?106:115
  const first=wide?281:170,second=wide?281:162
  const left=15+first+gap+second+gap
  const gx=wide?15:left,gy=wide?y+height+gap:y,gw=585-gx,gh=wide?108:height
  function panel(a,b,w,h,top,base,color,key,title){
   g.save()
   g.shadowColor='#432e1c25';g.shadowBlur=18;g.shadowOffsetY=6
   box(a,b,w,h,19,'white');g.restore()
   box(a+1.5,b+1.5,w-3,h-3,17.5,blend(a,b,a+w,b+h,top,base))
   const size=Math.min(32,w*.18)
   const f=Math.min(17,(w-size-22)/title.length*1.72)
   font(f,true)
   const tx=a+Math.max(8,(w-size-6-g.measureText(title).width)/2)
   box(tx,b+22-size/2,size,size,size/2,blend(tx,b+5,tx+size,b+40,color[0],color[1]))
   if(key==='star'){
    g.save();g.translate(tx+size*.2,b+22-size*.3);g.scale(size/40,size/40);g.fillStyle='white';g.fill(new Path2D(glyphs.star));g.restore()
   }else icon(key,tx+size*.2,b+22-size*.3,'white',size*.6)
   text(title,tx+size+5,b+22,f,color[2],true,'left',a+w-tx-size-12)
  }
  panel(15,y,first,height,'#fffcf4','#ffe9c3',['#ffc85e','#b36a0a','#58340c'],'star','Средняя оценка')
  panel(15+first+gap,y,second,height,'#f3fbff','#c6e7ff',['#65bfea','#11649d','#0a354e'],'calendar','Посещаемость')
  panel(gx,gy,gw,gh,'#faf6ff','#e7ddf9',['#bf80e4','#592077','#39204f'],'chart','Оценки за неделю')
  function number(cx,pieces,color,max){
   const lengths=pieces.map(([v,size])=>{font(size,true);return g.measureText(v).width})
   const width=lengths.reduce((a,b)=>a+b,0)
   g.save();g.translate(cx,y+height*.56);g.scale(Math.min(1,max/width),1)
   let x=-width/2
   pieces.forEach(([v,size],i)=>{text(v,x,(45-size)*.24,size,color,true);x+=lengths[i]})
   g.restore()
  }
  const a=15+first/2,b=15+first+gap+second/2
  number(a,m.avg==null?[['—',38]]:[[fmt(m.avg),wide?39:45],[' / 5',25]],'#4e2c04',first-19)
  number(b,m.count?[[String(m.present),40],[' из ',21],[String(m.count),40]]:[['—',38]],'#0b354a',second-20)
  text(gradeLabel(m.grades.length),a,y+height-18,15,'#77460f',false,'center',first-16)
  const unknown=groups.filter(g=>g.label==='Нет отметки').length
  text(unknown?'Нет отметки · '+unknown:(m.count?m.att+' · ':'')+absences(m),b,y+height-18,14,'#16405b',false,'center',second-14)
  const pitch=(gw-16)/Math.max(groups.length,1)
  if(!groups.length)text('Нет занятий',gx+gw/2,gy+gh*.62,17,muted,false,'center',gw-16)
  groups.forEach(({label,stamp,when,marked,light,base,ink},i)=>{
   const left=gx+10+i*pitch,w=pitch-4,h=gh-54
   box(left,gy+44,w,h,14,'#fff')
   box(left+1,gy+45,w-2,h-2,13,blend(left,gy+45,left+w,gy+44+h,light,base))
   text(label,left+w/2,gy+44+h*.33,marked?(wide?26:33):12,ink,true,'center',w-6)
   text(when+' · '+stamp,left+w/2,gy+44+h*.77,12,'#152c36',false,'center',w-6)
  })
  y+=wide?height+gap+gh:height
  y+=10
 }
 function timeline(entries,more){
  const count=Math.ceil(entries.length/10)
  const h=39+count*48
  card(y,h,'#e1f4ef','#b3dbd1',15,570)
  icon('history',26,y+9,brand,19)
  text(c.monthTitle+(more?' · продолжение':''),52,y+18,16,brand,true,'left',302)
  text((c.month.miss>0?'Н — пропуск    ·    ':'')+'Средняя '+fmt(c.month.avg),571,y+18,14,brand,true,'right',211)
  if(!entries.length){
   text('Нет оценок',300,y+57,15,muted,false,'center')
  }
  entries.forEach(({label,stamp,light,base,ink},i)=>{
   const left=26+i%10*55,top=y+36+Math.floor(i/10)*48
   box(left,top,51,46,9,'white')
   box(left+1,top+1,49,44,8,blend(left,top,left+50,top+46,light,base))
   text(label,left+25.5,top+14,21,ink,true,'center',47)
   text(stamp,left+25.5,top+34,11,'#203946',false,'center',45)
  })
  y+=h+9
 }
 function layoutNotes(items){
  const paired=items.length===2
  const queue=items.map(({label,body,kind},i)=>{
   const w=paired?(i?309:251):570
   const left=paired&&i?276:15
   const rows=[]
   for(const para of body.split(/\n+/).filter(p=>p.trim())){
    lines(para,w-(kind===3?49:29),16).forEach((line,j)=>rows.push({line,bullet:kind===3&&!j}))
   }
   return {label,rows,w,left,kind}
  })
  return queue
 }
 function feedback(queue){
  while(queue.some(t=>t.rows.length)){
   ensure(queue.some(t=>t.rows.length>1)?90:70)
   const capacity=Math.max(1,Math.floor((677-y-50)/20))
   const h=Math.min(capacity,Math.max(...queue.map(t=>t.rows.length)))*20+50
   const active=queue.filter(t=>t.rows.length)
   for(const item of active){
    const {kind}=item
    const [left,w]=active.length===1?[15,570]:[item.left,item.w]
    const [paper,wash,color,shine,tone,iconName]=kind===2
      ?['#fff5f4','#f8dce2','#981f38','#ff9092','#c72846','warning']
      :kind===3?['#eff9ec','#ccebe3','#164a32','#a0d655','#258038','target']
      :['#effaff','#d6eafa','#104c70','#56c4cb','#126798','chat']
    g.save()
    g.shadowColor='#43261126';g.shadowBlur=12;g.shadowOffsetY=5
    box(left,y,w,h,17,'white')
    g.restore()
    box(left+1.5,y+1.5,w-3,h-3,16,blend(left,y,left+w,y+h,paper,wash))
    box(left+7,y+37,w-14,h-44,10,blend(left,y+37,left,y+h,'#ffffffaa','#ffffff58'))
    g.save()
    g.shadowColor=tone+'46';g.shadowBlur=8;g.shadowOffsetY=4
    const badge=blend(left+14,y+5,left+31,y+34,shine,color)
    badge.addColorStop(.64,tone)
    box(left+10,y+5,29,29,15,badge)
    g.restore()
    icon(iconName,left+14,y+9,'white',21)
    text(item.label,left+46,y+19,17,color,true,'left',w-56)
    item.rows.splice(0,capacity).forEach(({line,bullet},i)=>{
     const pos=y+49+i*20
     if(bullet){box(left+14,pos-7,14,14,7,tone);icon('check',left+15,pos-6,'white',12)}
     text(line,left+(kind===3?34:14),pos,16,ink,false,'left',w-(kind===3?49:29))
    })
   }
   y+=h+7
  }
 }
 let el=page()
 figures()
 const all=datedGrades(c)
 // Только видимые преподавателю поля. Пробелы и невидимые разделители не создают карточку.
 const noteText=i=>(n[i]??'').replace(/[\u200b\u2060]/g,'').trim()
 const actions=[{kind:2,label:fields[2],body:noteText(2)},{kind:3,label:fields[3],body:noteText(5)}].filter(t=>t.body)
 const blocks=[]
 if(actions.length)blocks.push(layoutNotes(actions))
 if(noteText(0))blocks.push(layoutNotes([{kind:0,label:'Итог преподавателя',body:noteText(0)}]))
 // Между блоками нужен отступ, после последнего уже есть место до подписи.
 const reserve=blocks.reduce((sum,queue,i)=>sum+(i?7:0)+50+20*Math.max(...queue.map(t=>t.rows.length)),0)
 const firstCount=Math.max(1,Math.floor((677-y-reserve-48)/48))*10
 if(all.length){const latest=all.splice(-firstCount);timeline(latest,false)}
 for(const queue of blocks)feedback(queue)
 while(all.length){
  finish(true);el=page()
  timeline(all.splice(-Math.max(1,Math.floor((677-y-48)/48))*10),true)
 }
 finish(pages.length>0)
 return pages
}

const glyphs={
 warning:'M12 3V14M12 19v1',
 target:'M21 12a9 9 0 1 1-9-9M16 12a4 4 0 1 1-4-4M12 12 22 2M17 7V3M17 7H21',
 home:'M3 11 12 3 21 11V21H15V14H9V21H3Z',
 pupils:'M8 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M1 21v-2q0-5 7-5t7 5v2M15 5a4 4 0 0 1 0 7M17 15q5 0 5 6',
 chart:'M3 21V13H7V21ZM10 21V8H14V21ZM17 21V3H21V21Z',
 chat:'M3 4H21V17H10L5 21V17H3ZM7 10h.2M12 10h.2M17 10h.2',
 more:'M5 12h.2M12 12h.2M19 12h.2',
 book:'M12 6Q7 3 2 5V20Q7 18 12 21Q17 18 22 20V5Q17 3 12 6V21',
 send:'M2 10L22 2 14 22 10 14ZM10 14L21 3',
 star:'M12 2L15 9 22 9 17 14 18 21 12 17 6 21 7 14 2 9 9 9Z',
 heart:'M12 21 3.8 13C-2 6.7 6.1-.4 12 6.1 17.9-.4 26 6.7 20.2 13Z',
 refresh:'M21 11A9 9 0 0 0 5 6L3 9M3 4V9H8M3 13A9 9 0 0 0 19 18L21 15M21 20V15H16',
 file:'M5 2H14L20 8V22H5ZM14 2V8H20M9 12H16M9 16H16',
 down:'M2 5L10 13 14 9 22 18M16 18H22V12',
 up:'M2 18L10 10 14 14 22 5M16 5H22V11',
 bell:'M3 18H21Q18 15 18 10A6 6 0 0 0 6 10Q6 15 3 18M10 21q2 2 4 0M12 2V4',
 history:'M3 11A9 9 0 1 1 5 18M3 5V11H9M12 7V12L16 15',
 lens:'M17 10A7 7 0 1 0 3 10A7 7 0 1 0 17 10M15 15L22 22',
 filter:'M3 7H8M12 7H21M3 17H13M17 17H21M8 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0M13 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
 calendar:'M3 5H21V21H3ZM7 3V7M17 3V7M3 10H21M9 15L11 17 15 13',
 arrow:'M9 5L16 12 9 19',check:'M4 12L10 18 20 6'
}
const ico=k=>'<svg class="ic" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(k==='more'?4:2)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+glyphs[k]+'"/></svg>'
// Sharif 4/public/brand/sharifa-mark-white.svg ? ?????????? ??????? ??? ????????? ?????????

function summaryValues(p){
 const c=p.c,m=c.current,o=c.old
 const rate=o.mean>0&&m.mean!=null?Math.round((m.mean/o.mean-1)*1000)/10:null
 const delta=m.count&&o.count?Math.round((m.present/m.count-o.present/o.count)*1000)/10:null
 const signed=(v,suffix)=>v==null?'—':(v>0?'+':'')+fmt(v)+suffix
 const rateText=signed(rate,'%'),attText=signed(delta,' п. п.')

 return {rate,delta,rateText,attText}
}

function gradeLabel(n){
 if(!n)return 'Нет оценок'
 const plural=n%100>=11&&n%100<=14?'оценок':n%10===1?'оценка':[2,3,4].includes(n%10)?'оценки':'оценок'
 return n+' '+plural
}

const brand=new Image()
 brand.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(logoMark.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="168" height="168" '))
 window.reportEngine={ready:brand.decode(),logo:logoMark,make(date,branch,g,s){
  D={role:'teacher',today:date,updated:date,programs:[{name:'Коран',text:base}],period:7}
  x={state:{notes:[],events:[]},name:s.name,lessons:s.lessons,title:'Коран · '+g.time,teacher:g.teacher,branch,group:g.id}
  x.c=calc(x)
  return make(brand)
 }}
})()