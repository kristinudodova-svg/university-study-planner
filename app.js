(()=>{
'use strict';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const DAYS=['Понедельник','Вторник','Среда','Четверг','Пятница','Суббота'];
const KEY='studyPlanner';
const DEFAULT_TIMES=[['08:30','10:00'],['10:10','11:40'],['12:10','13:40'],['13:50','15:20'],['15:30','17:00'],['17:10','18:40']];
let state;
function normalizeState(value){
 const next=value&&typeof value==='object'?value:{};
 if(!Array.isArray(next.pairs))next.pairs=[];
 if(!Array.isArray(next.subjects))next.subjects=[];
 if(!Array.isArray(next.sessions))next.sessions=[];
 if(!next.timeSlots||typeof next.timeSlots!=='object')next.timeSlots={};
 if(!next.week)next.week=1;
 for(const pair of next.pairs)if(Number(pair.day)>5)pair.day=5;
 return next;
}
try{state=normalizeState(JSON.parse(localStorage.getItem(KEY)||'null'))}catch{state=normalizeState(null)}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(state))}catch{alert('Не удалось сохранить данные. Возможно, хранилище заполнено.')}};
const uid=()=>globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(16).slice(2)}`;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function initializePairSelectors(){const days=$('#pairDay'),numbers=$('#pairNumberSelect');if(days&&!days.options.length)DAYS.forEach((day,index)=>days.add(new Option(day,String(index))));if(numbers&&!numbers.options.length)for(let n=1;n<=6;n++)numbers.add(new Option(`${n}-я пара`,String(n)))}
function renderNames(){const list=$('#names');if(list)list.innerHTML=state.subjects.map(s=>`<option value="${esc(s.name)}">`).join('')}
function pairTime(pair,n){const slot=state.timeSlots[n]||{};return `${esc(slot.start||pair?.start||DEFAULT_TIMES[n-1][0])} – ${esc(slot.end||pair?.end||DEFAULT_TIMES[n-1][1])}`}
function renderSchedule(){const grid=$('#grid');if(!grid)return;grid.innerHTML=DAYS.map((day,di)=>{let slots='';for(let n=1;n<=6;n++){const pair=state.pairs.find(p=>Number(p.week)===Number(state.week)&&Number(p.day)===di&&Number(p.number)===n);slots+=`<div class="slot"><small>${n}-я пара · ${pairTime(pair,n)}</small>${pair?`<button type="button" class="cardpair" data-edit-pair="${esc(pair.id)}"><b>${esc(pair.name)}</b><span>${esc(pair.room||'')}</span></button>`:`<button type="button" class="empty" data-new-pair="${di}:${n}" aria-label="Добавить пару">＋</button>`}</div>`}return `<article class="day"><strong>${day}</strong>${slots}</article>`}).join('')}
function openPair(day,num,id=''){initializePairSelectors();const pair=state.pairs.find(p=>p.id===id)||state.pairs.find(p=>Number(p.week)===Number(state.week)&&Number(p.day)===Number(day)&&Number(p.number)===Number(num));$('#pairId').value=pair?.id||'';$('#pairNumber').value=String(pair?.number??num);$('#pairDay').value=String(pair?.day??day);$('#pairNumberSelect').value=String(pair?.number??num);$('#pairWeek').value=String(pair?.week??state.week);$('#pairName').value=pair?.name||'';$('#pairRoom').value=pair?.room||'';$('#pairType').value=pair?.type||'лекция';$('#pairModal').showModal()}
function renderTimes(){const rows=$('#timeRows');if(!rows)return;rows.innerHTML=Array.from({length:6},(_,i)=>{const n=i+1,t=state.timeSlots[n]||{};return `<div class="time-row"><strong>${n}-я пара</strong><label>Начало<input type="time" data-start="${n}" value="${esc(t.start||DEFAULT_TIMES[i][0])}"></label><label>Конец<input type="time" data-end="${n}" value="${esc(t.end||DEFAULT_TIMES[i][1])}"></label></div>`}).join('');$('#timesModal').showModal()}
function renderSubjects(){const grid=$('#subjectsGrid');if(!grid)return;grid.innerHTML=state.subjects.map(s=>`<article class="subject-card"><b>${esc(s.name)}</b><span>${esc(s.teacher||'')}</span><button type="button" data-edit-subject="${esc(s.id)}">Изменить</button></article>`).join('')}
function renderSessions(){const list=$('#sessions');if(!list)return;list.innerHTML=[...state.sessions].sort((a,b)=>(a.date||'').localeCompare(b.date||'')).map(s=>`<article class="session-card"><b>${esc(s.name)}</b><span>${esc(s.date||'')}</span></article>`).join('')}
function editSubject(id=''){const s=state.subjects.find(x=>x.id===id);$('#subjectId').value=s?.id||'';$('#subjectName').value=s?.name||'';$('#subjectTeacher').value=s?.teacher||'';$('#subjectColor').value=s?.color||'#d6bfd0';$('#subjectModal').showModal()}
function applyRemotePlannerData(){try{const remote=JSON.parse(localStorage.getItem(KEY)||'null');if(!remote||typeof remote!=='object')return;state=normalizeState(remote);renderSchedule();renderSubjects();renderSessions();renderNames()}catch(error){console.error('Не удалось применить данные аккаунта:',error)}}
window.addEventListener('planner:data-updated',applyRemotePlannerData);
initializePairSelectors();
$$('.nav').forEach(button=>button.addEventListener('click',()=>{$$('.nav').forEach(x=>x.classList.toggle('active',x===button));$$('.tab').forEach(x=>x.classList.toggle('active',x.id===button.dataset.tab));const title=$('#title');if(title)title.textContent=button.textContent;$('#sidebar')?.classList.remove('open')}));
$('#mobileMenu')?.addEventListener('click',()=>$('#sidebar')?.classList.toggle('open'));
$$('.week').forEach(button=>{button.classList.toggle('active',Number(button.dataset.week)===Number(state.week));button.addEventListener('click',()=>{state.week=Number(button.dataset.week);save();$$('.week').forEach(x=>x.classList.toggle('active',x===button));renderSchedule()})});
$('#editTimes')?.addEventListener('click',renderTimes);
$('#grid')?.addEventListener('click',event=>{const add=event.target.closest('[data-new-pair]'),edit=event.target.closest('[data-edit-pair]');if(add){const [day,num]=add.dataset.newPair.split(':');openPair(Number(day),Number(num))}else if(edit)openPair(0,0,edit.dataset.editPair)});
$('#pairForm')?.addEventListener('submit',event=>{event.preventDefault();const name=$('#pairName').value.trim();if(!name)return;const id=$('#pairId').value||uid();const record={id,week:Number($('#pairWeek').value),day:Number($('#pairDay').value),number:Number($('#pairNumberSelect').value),name,room:$('#pairRoom').value.trim(),type:$('#pairType').value};const existing=state.pairs.find(x=>x.id===id);if(existing)Object.assign(existing,record);else state.pairs.push(record);save();renderSchedule();$('#pairModal').close()});
$('#timesForm')?.addEventListener('submit',event=>{event.preventDefault();for(let n=1;n<=6;n++)state.timeSlots[n]={start:$(`[data-start="${n}"]`).value,end:$(`[data-end="${n}"]`).value};save();renderSchedule();$('#timesModal').close()});
$('#addSubject')?.addEventListener('click',()=>editSubject());
$('#subjectForm')?.addEventListener('submit',event=>{event.preventDefault();const id=$('#subjectId').value||uid();const existing=state.subjects.find(x=>x.id===id);const record={id,name:$('#subjectName').value.trim(),teacher:$('#subjectTeacher').value.trim(),color:$('#subjectColor').value};if(existing)Object.assign(existing,record);else state.subjects.push({...record,grades:[],labs:[],files:[]});save();renderSubjects();renderNames();$('#subjectModal').close()});
$('#subjectsGrid')?.addEventListener('click',event=>{const button=event.target.closest('[data-edit-subject]');if(button)editSubject(button.dataset.editSubject)});
$('#addSession')?.addEventListener('click',()=>$('#sessionModal').showModal());
$('#sessionForm')?.addEventListener('submit',event=>{event.preventDefault();state.sessions.push({id:uid(),name:$('#sessionName').value.trim(),date:$('#sessionDate').value});save();renderSessions();$('#sessionModal').close()});
$$('.cancel').forEach(button=>button.addEventListener('click',()=>button.closest('dialog')?.close()));
renderSchedule();renderSubjects();renderSessions();renderNames();save();
})();
