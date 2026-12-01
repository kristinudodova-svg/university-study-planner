(() => {
'use strict';

function startPlanner() {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const DAYS = ['Понедельник','Вторник','Среда','Четверг','Пятница','Суббота'];
  const KEY = 'studyPlanner';
  const DEFAULT_TIMES = [['08:30','10:00'],['10:10','11:40'],['12:10','13:40'],['13:50','15:20'],['15:30','17:00'],['17:10','18:40']];
  let state;
  try { state = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { state = null; }
  if (!state || typeof state !== 'object') state = {};
  if (!Array.isArray(state.pairs)) state.pairs = [];
  if (!Array.isArray(state.subjects)) state.subjects = [];
  if (!Array.isArray(state.sessions)) state.sessions = [];
  if (!state.timeSlots || typeof state.timeSlots !== 'object') state.timeSlots = {};
  if (!state.week) state.week = 1;

  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (error) { console.error('Не удалось сохранить учебный план:', error); alert('Не удалось сохранить данные. Проверьте доступность хранилища браузера.'); }
  };
  const uid = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const openDialog = selector => {
    const dialog = $(selector);
    if (!dialog) return;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else { dialog.setAttribute('open', ''); dialog.style.display = 'block'; }
  };
  const closeDialog = dialog => {
    if (!dialog) return;
    if (typeof dialog.close === 'function') dialog.close();
    else { dialog.removeAttribute('open'); dialog.style.display = ''; }
  };

  function initPairSelectors() {
    const day = $('#pairDay'), number = $('#pairNumberSelect');
    if (day) day.innerHTML = DAYS.map((name, i) => `<option value="${i}">${name}</option>`).join('');
    if (number) number.innerHTML = Array.from({length:6}, (_, i) => `<option value="${i+1}">${i+1}-я пара</option>`).join('');
  }
  function renderNames() {
    const list = $('#names');
    if (list) list.innerHTML = state.subjects.map(s => `<option value="${esc(s.name)}">`).join('');
  }
  function pairTime(pair, n) {
    const slot = state.timeSlots[n] || {};
    return `${esc(slot.start || pair?.start || DEFAULT_TIMES[n-1][0])} – ${esc(slot.end || pair?.end || DEFAULT_TIMES[n-1][1])}`;
  }
  function renderSchedule() {
    const grid = $('#grid'); if (!grid) return;
    grid.innerHTML = DAYS.map((day, di) => {
      let slots = '';
      for (let n=1; n<=6; n++) {
        const pair = state.pairs.find(p => Number(p.week)===Number(state.week) && Number(p.day)===di && Number(p.number)===n);
        slots += `<div class="slot${pair ? '' : ' empty'}"><small>${n}-я пара · ${pairTime(pair,n)}</small>${pair ? `<button type="button" class="cardpair ${esc(pair.type || '')}" data-edit-pair="${esc(pair.id)}" style="--subject-color:${esc(state.subjects.find(s=>s.name===pair.name)?.color || '#d6bfd0')}"><b>${esc(pair.name)}</b><span>${esc(pair.room || '')}</span><small class="type-label">${esc(pair.type || '')}</small></button>` : `<button type="button" class="empty" data-new-pair="${di}:${n}" aria-label="Добавить пару">＋</button>`}</div>`;
      }
      return `<article class="day"><strong>${day}</strong>${slots}</article>`;
    }).join('');
  }
  function openPair(day, num, id='') {
    const pair = state.pairs.find(p => p.id===id) || state.pairs.find(p => Number(p.week)===Number(state.week) && Number(p.day)===Number(day) && Number(p.number)===Number(num));
    $('#pairId').value = pair?.id || ''; $('#pairDay').value = String(pair?.day ?? day);
    $('#pairNumberSelect').value = String(pair?.number ?? num); $('#pairWeek').value = String(pair?.week ?? state.week);
    $('#pairName').value = pair?.name || ''; $('#pairRoom').value = pair?.room || '';
    $('#pairType').value = pair?.type || 'лекция'; $('#deletePair').hidden = !pair;
    openDialog('#pairModal');
  }
  function renderTimes() {
    const rows = $('#timeRows'); if (!rows) return;
    rows.innerHTML = Array.from({length:6}, (_, i) => { const n=i+1, t=state.timeSlots[n]||{}; return `<div class="time-row"><strong>${n}-я пара</strong><label>Начало<input type="time" data-start="${n}" value="${esc(t.start||DEFAULT_TIMES[i][0])}"></label><label>Конец<input type="time" data-end="${n}" value="${esc(t.end||DEFAULT_TIMES[i][1])}"></label></div>`; }).join('');
    openDialog('#timesModal');
  }
  function renderSubjects() {
    const grid=$('#subjectsGrid'); if(!grid)return;
    grid.innerHTML=state.subjects.map(s=>`<article class="subject-card" style="border-left:8px solid ${esc(s.color||'#d6bfd0')}"><h3>${esc(s.name)}</h3><span>${esc(s.teacher||'')}</span><button type="button" data-edit-subject="${esc(s.id)}">Изменить</button></article>`).join('');
  }
  function renderSessions() {
    const list=$('#sessions'); if(!list)return;
    list.innerHTML=[...state.sessions].sort((a,b)=>(a.date||'').localeCompare(b.date||'')).map(s=>`<article class="session-card"><h3>${esc(s.name)}</h3><span>${esc(s.date||'')}</span><div class="session-actions"><button type="button" data-edit-session="${esc(s.id)}">Изменить</button><button type="button" data-delete-session="${esc(s.id)}">Удалить</button></div></article>`).join('');
  }
  function editSubject(id='') {
    const subject=state.subjects.find(s=>s.id===id);
    $('#subjectId').value=subject?.id||''; $('#subjectName').value=subject?.name||'';
    $('#subjectTeacher').value=subject?.teacher||''; $('#subjectColor').value=subject?.color||'#d6bfd0';
    $('#deleteSubject').hidden=!subject; openDialog('#subjectModal');
  }

  // Navigation and modal triggers use delegation so dynamically rendered controls work too.
  document.addEventListener('click', event => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const nav = target.closest('.nav');
    if (nav) {
      $$('.nav').forEach(x=>x.classList.toggle('active',x===nav));
      $$('.tab').forEach(x=>x.classList.toggle('active',x.id===nav.dataset.tab));
      const title=$('#title'); if(title) title.textContent=nav.textContent.trim();
      $('#sidebar')?.classList.remove('open'); return;
    }
    if (target.closest('#mobileMenu')) { $('#sidebar')?.classList.toggle('open'); return; }
    const week=target.closest('.week');
    if (week) { state.week=Number(week.dataset.week)||1; save(); $$('.week').forEach(x=>x.classList.toggle('active',x===week)); renderSchedule(); return; }
    if (target.closest('#editTimes')) { renderTimes(); return; }
    if (target.closest('#addSubject')) { editSubject(); return; }
    if (target.closest('#addSession')) { $('#sessionId').value=''; $('#sessionName').value=''; $('#sessionDate').value=''; $('#deleteSession').hidden=true; openDialog('#sessionModal'); return; }
    const addPair=target.closest('[data-new-pair]');
    if (addPair) { const [day,num]=addPair.dataset.newPair.split(':'); openPair(Number(day),Number(num)); return; }
    const editPair=target.closest('[data-edit-pair]'); if(editPair){openPair(0,0,editPair.dataset.editPair);return;}
    const editSub=target.closest('[data-edit-subject]'); if(editSub){editSubject(editSub.dataset.editSubject);return;}
    const editSession=target.closest('[data-edit-session]');
    if(editSession){const item=state.sessions.find(s=>s.id===editSession.dataset.editSession);if(item){$('#sessionId').value=item.id;$('#sessionName').value=item.name;$('#sessionDate').value=item.date;$('#deleteSession').hidden=false;openDialog('#sessionModal');}return;}
    const deleteSession=target.closest('[data-delete-session]');
    if(deleteSession && confirm('Удалить запись сессии?')){state.sessions=state.sessions.filter(s=>s.id!==deleteSession.dataset.deleteSession);save();renderSessions();return;}
    const cancel=target.closest('.cancel'); if(cancel){closeDialog(cancel.closest('dialog'));return;}
    if(target.closest('#deletePair')){const id=$('#pairId').value;if(id&&confirm('Удалить эту пару?')){state.pairs=state.pairs.filter(p=>p.id!==id);save();renderSchedule();closeDialog($('#pairModal'));}return;}
    if(target.closest('#deleteSubject')){const id=$('#subjectId').value;if(id&&confirm('Удалить дисциплину?')){state.subjects=state.subjects.filter(s=>s.id!==id);save();renderSubjects();renderNames();closeDialog($('#subjectModal'));}return;}
    if(target.closest('#deleteSession')){const id=$('#sessionId').value;if(id&&confirm('Удалить запись сессии?')){state.sessions=state.sessions.filter(s=>s.id!==id);save();renderSessions();closeDialog($('#sessionModal'));}}
  });

  $('#pairForm')?.addEventListener('submit', event => {
    event.preventDefault(); const name=$('#pairName').value.trim(); if(!name){$('#pairName').focus();return;}
    const id=$('#pairId').value||uid(); const record={id,week:Number($('#pairWeek').value),day:Number($('#pairDay').value),number:Number($('#pairNumberSelect').value),name,room:$('#pairRoom').value.trim(),type:$('#pairType').value};
    const existing=state.pairs.find(p=>p.id===id); if(existing)Object.assign(existing,record);else state.pairs.push(record);
    save();renderSchedule();closeDialog($('#pairModal'));
  });
  $('#timesForm')?.addEventListener('submit', event => {
    event.preventDefault(); for(let n=1;n<=6;n++){const start=$(`[data-start="${n}"]`),end=$(`[data-end="${n}"]`);if(start&&end)state.timeSlots[n]={start:start.value,end:end.value};}
    save();renderSchedule();closeDialog($('#timesModal'));
  });
  $('#subjectForm')?.addEventListener('submit', event => {
    event.preventDefault();const name=$('#subjectName').value.trim();if(!name){$('#subjectName').focus();return;}
    const id=$('#subjectId').value||uid(),record={id,name,teacher:$('#subjectTeacher').value.trim(),color:$('#subjectColor').value};
    const existing=state.subjects.find(s=>s.id===id);if(existing)Object.assign(existing,record);else state.subjects.push({...record,grades:[],labs:[]});
    save();renderSubjects();renderNames();closeDialog($('#subjectModal'));
  });
  $('#sessionForm')?.addEventListener('submit', event => {
    event.preventDefault();const name=$('#sessionName').value.trim(),date=$('#sessionDate').value;if(!name||!date)return;
    const id=$('#sessionId').value||uid(),record={id,name,date};const existing=state.sessions.find(s=>s.id===id);if(existing)Object.assign(existing,record);else state.sessions.push(record);
    save();renderSessions();closeDialog($('#sessionModal'));
  });

  initPairSelectors();renderSchedule();renderSubjects();renderSessions();renderNames();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startPlanner, {once:true});
else startPlanner();
})();
