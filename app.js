(()=>{
'use strict';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const DAYS=['Понедельник','Вторник','Среда','Четверг','Пятница','Суббота'],KEY='studyPlanner';
const DEFAULT_TIMES=[['08:30','10:00'],['10:10','11:40'],['12:10','13:40'],['13:50','15:20'],['15:30','17:00'],['17:10','18:40']];
let state;try{state=JSON.parse(localStorage.getItem(KEY)||'null')}catch{state=null}if(!state||typeof state!=='object')state={};if(!Array.isArray(state.pairs))state.pairs=[];if(!Array.isArray(state.subjects))state.subjects=[];if(!Array.isArray(state.sessions))state.sessions=[];if(!state.timeSlots||typeof state.timeSlots!=='object')state.timeSlots={};if(!state.week)state.week=1;
// Move old Sunday entries into Saturday, the last available schedule day.
for(const pair of state.pairs){if(Number(pair.day)>5)pair.day=5;}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(state))}catch(e){alert('Не удалось сохранить данные. Возможно, хранилище заполнено.')}};
const uid=()=>crypto.randomUUID?.()||Math.random().toString(36).slice(2);
const esc=v=>String(v??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
DAYS.forEach((d,i)=>$('#pairDay').add(new Option(d,i)));
function renderNames(){$('#names').innerHTML=state.subjects.map(s=>`<option value="${esc(s.name)}">`).join('')}
function pairTime(pair,n){const slot=state.timeSlots[n]||{};return `${esc(slot.start||pair?.start||'')}${(slot.end||pair?.end)?` – ${esc(slot.end||pair.end)}`:''}`}
function renderSchedule(){$('#grid').innerHTML=DAYS.map((day,di)=>{let slots='';for(let n=1;n<=6;n++){const p=state.pairs.find(x=>Number(x.week)===Number(state.week)&&Number(x.day)===di&&Number(x.number)===n);slots+=`<div class="slot"><small>${n} пара · ${pairTime(p,n)}</small>${p?`<div class="cardpair ${esc(p.type||'Другое')}" role="button" tabindex="0" data-open-pair="${esc(p.id)}"><b>${esc(p.name)}</b><span>${esc(p.teacher||'')}</span><span>${esc(p.room||'')}</span></div>`:`<button type="button" class="empty" data-new-pair="${di}:${n}">＋</button>`}</div>`}return `<article class="day"><strong>${day}</strong>${slots}</article>`}).join('')}
function openPair(day,num){const p=state.pairs.find(x=>Number(x.week)===Number(state.week)&&Number(x.day)===day&&Number(x.number)===num);$('#pairId').value=p?.id||'';$('#pairDay').value=p?.day??day;$('#pairNumber').value=num;$('#pairName').value=p?.name||'';$('#pairTeacher').value=p?.teacher||'';$('#pairRoom').value=p?.room||'';$('#pairType').value=p?.type||'Лекция';$('#pairModal').showModal()}
$('#pairForm').addEventListener('submit',e=>{e.preventDefault();const name=$('#pairName').value.trim();if(!name)return;const id=$('#pairId').value||uid(),old=state.pairs.find(p=>p.id===id);const record={id,week:Number(state.week),day:Number($('#pairDay').value),number:Number($('#pairNumber').value),name,teacher:$('#pairTeacher').value.trim(),room:$('#pairRoom').value.trim(),type:$('#pairType').value};if(old)Object.assign(old,record);else state.pairs.push(record);save();renderSchedule();$('#pairModal').close()});
function openTimes(){$('#timeRows').innerHTML=Array.from({length:6},(_,i)=>{const n=i+1,t=state.timeSlots[n];return `<div class="time-row"><strong>${n}-я пара</strong><label>Начало<input type="time" data-time-start="${n}" value="${esc(t?.start||DEFAULT_TIMES[i][0])}"></label><label>Конец<input type="time" data-time-end="${n}" value="${esc(t?.end||DEFAULT_TIMES[i][1])}"></label></div>`}).join('');$('#timesModal').showModal()}
$('#timesForm').addEventListener('submit',e=>{e.preventDefault();for(let n=1;n<=6;n++){state.timeSlots[n]={start:document.querySelector(`[data-time-start="${n}"]`).value,end:document.querySelector(`[data-time-end="${n}"]`).value}}save();renderSchedule();$('#timesModal').close()});
function renderSubjects(){$('#subjectsGrid').innerHTML=state.subjects.map(s=>{const grades=s.grades||[],avg=grades.length?Math.round(grades.reduce((a,g)=>a+Number(g.score||0),0)/grades.length):null;return `<article class="subject-card" data-subject="${esc(s.id)}"><b>${esc(s.name)}</b><span>${esc(s.teacher||'')}</span><small>${avg===null?'Нет оценок':`Средний балл: ${avg}`}</small></article>`}).join('')}
function editSubject(id=''){const s=state.subjects.find(x=>x.id===id);$('#subjectId').value=id;$('#subjectName').value=s?.name||'';$('#subjectTeacher').value=s?.teacher||'';$('#subjectColor').value=s?.color||'#d6bfd0';$('#subjectModal').showModal()}
function renderSessions(){$('#sessions').innerHTML=[...state.sessions].sort((a,b)=>(a.date||'').localeCompare(b.date||'')).map(s=>`<article class="session-card"><b>${esc(s.name)}</b><span>${esc(s.date||'')}</span></article>`).join('')}
$$('.nav').forEach(b=>b.addEventListener('click',()=>{$$('.nav').forEach(n=>n.classList.toggle('active',n===b));$$('.tab').forEach(t=>t.classList.toggle('active',t.id===b.dataset.tab));$('#title').textContent=b.textContent}));
$$('.week').forEach(b=>{b.classList.toggle('active',Number(b.dataset.week)===Number(state.week));b.addEventListener('click',()=>{state.week=Number(b.dataset.week);save();$$('.week').forEach(n=>n.classList.toggle('active',n===b));renderSchedule()})});
$('#grid').addEventListener('click',e=>{const newBtn=e.target.closest('[data-new-pair]'),openBtn=e.target.closest('[data-open-pair]');if(newBtn){const [day,num]=newBtn.dataset.newPair.split(':');openPair(Number(day),Number(num))}if(openBtn){const p=state.pairs.find(x=>x.id===openBtn.dataset.openPair);if(p)openPair(p.day,p.number)}});
$('#grid').addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.closest('[data-open-pair]')){e.preventDefault();e.target.click()}});
$('#addSubject').addEventListener('click',()=>editSubject());$('#addSession').addEventListener('click',()=>$('#sessionModal').showModal());
// The actual button in index.html is #editTimes; using a missing selector here aborted initialization.
$('#editTimes').addEventListener('click',openTimes);
$('#subjectForm').addEventListener('submit',e=>{e.preventDefault();const id=$('#subjectId').value||uid();const record={id,name:$('#subjectName').value.trim(),teacher:$('#subjectTeacher').value.trim(),color:$('#subjectColor').value,grades:[]};const old=state.subjects.find(s=>s.id===id);if(old)Object.assign(old,record);else state.subjects.push(record);save();renderSubjects();renderNames();$('#subjectModal').close()});
$('#sessionForm').addEventListener('submit',e=>{e.preventDefault();state.sessions.push({id:uid(),name:$('#sessionName').value.trim(),date:$('#sessionDate').value});save();renderSessions();$('#sessionModal').close()});
$$('.cancel').forEach(b=>b.addEventListener('click',()=>b.closest('dialog')?.close()));
renderSchedule();renderSubjects();renderSessions();renderNames();save();
})();
