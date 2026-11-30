const DAYS = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
const $ = (selector) => document.querySelector(selector);
const storageKey = 'studyPlanner';
let state;
try { state = JSON.parse(localStorage.getItem(storageKey) || 'null'); } catch { state = null; }
if (!state || typeof state !== 'object') state = {};
state.pairs ||= []; state.subjects ||= []; state.sessions ||= []; state.week ||= 1;
const save = () => localStorage.setItem(storageKey, JSON.stringify(state));
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]);
const newId = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const findSubject = (name) => state.subjects.find((item) => item.name.toLowerCase() === String(name || '').toLowerCase());
DAYS.forEach((day, index) => $('#pairDay').add(new Option(day, index)));
function renderNames() { $('#names').innerHTML = state.subjects.map((item) => `<option value="${esc(item.name)}">`).join(''); }
function attendanceLabel(status) { return status === 'present' ? 'Была' : status === 'absent' ? 'Не была' : 'Отметить'; }
function attendanceNext(status) { return status === 'present' ? 'absent' : status === 'absent' ? '' : 'present'; }
function typeClass(type) { return ({ 'Лекция':'lecture', 'Практика':'practice', 'Лабораторная':'lab', 'Семинар':'seminar', 'Консультация':'consultation' })[type] || 'lecture'; }
function renderSchedule() {
  $('#grid').innerHTML = DAYS.map((day, dayIndex) => {
    const slots = Array.from({ length: 6 }, (_, index) => {
      const number = index + 1;
      const pair = state.pairs.find((item) => Number(item.week) === Number(state.week) && Number(item.day) === dayIndex && Number(item.number) === number);
      const content = pair ? `<div class="cardpair ${typeClass(pair.type)}" style="--subject-color:${esc(findSubject(pair.name)?.color || '#9188bd')}">
        <b>${esc(pair.name)}</b><span>${esc(pair.start || '')}${pair.end ? ` – ${esc(pair.end)}` : ''}</span><span>${esc(pair.room || '')}</span><span class="type-label">${esc(pair.type || 'Лекция')}</span>
        <button class="attendance ${pair.attendance || ''}" data-pair-attendance="${esc(pair.id)}" title="Нажмите, чтобы изменить отметку">${attendanceLabel(pair.attendance)}</button></div>` : '';
      return `<div class="slot ${pair ? '' : 'empty'}" data-day="${dayIndex}" data-num="${number}" title="${pair ? 'Редактировать пару' : 'Добавить пару'}">${content}</div>`;
    }).join('');
    return `<div class="day"><strong>${day}</strong>${slots}</div>`;
  }).join('');
  $('#grid').querySelectorAll('.slot').forEach((slot) => slot.addEventListener('click', () => openPair(Number(slot.dataset.day), Number(slot.dataset.num))));
  $('#grid').querySelectorAll('[data-pair-attendance]').forEach((button) => button.addEventListener('click', (event) => {
    event.stopPropagation(); const pair = state.pairs.find((item) => item.id === button.dataset.pairAttendance);
    if (!pair) return; pair.attendance = attendanceNext(pair.attendance); save(); renderSchedule();
  }));
  document.querySelectorAll('.week').forEach((button) => button.classList.toggle('active', Number(button.dataset.week) === Number(state.week)));
  renderNames();
}
function openPair(day, number) {
  const pair = state.pairs.find((item) => Number(item.week) === Number(state.week) && Number(item.day) === Number(day) && Number(item.number) === Number(number));
  $('#pairId').value = pair?.id || ''; $('#pairDay').value = pair?.day ?? day; $('#pairWeek').value = pair?.week ?? state.week;
  $('#pairNum').value = pair?.number ?? number; $('#pairName').value = pair?.name || ''; $('#pairStart').value = pair?.start || '';
  $('#pairEnd').value = pair?.end || ''; $('#pairRoom').value = pair?.room || ''; $('#pairType').value = pair?.type || 'Лекция'; $('#pairModal').showModal();
}
$('#pairForm').addEventListener('submit', (event) => {
  event.preventDefault(); const name = $('#pairName').value.trim(); if (!name) return;
  const id = $('#pairId').value || newId(); const old = state.pairs.find((pair) => pair.id === id);
  const item = { id, day:Number($('#pairDay').value), week:Number($('#pairWeek').value), number:Number($('#pairNum').value), name,
    start:$('#pairStart').value, end:$('#pairEnd').value, room:$('#pairRoom').value.trim(), type:$('#pairType').value, attendance:old?.attendance || '' };
  state.pairs = state.pairs.filter((pair) => pair.id !== id && !(Number(pair.week) === item.week && Number(pair.day) === item.day && Number(pair.number) === item.number));
  state.pairs.push(item); state.week = item.week; save(); $('#pairModal').close(); renderSchedule();
});
function renderSubjects() {
  $('#subjectsGrid').innerHTML = state.subjects.map((item) => {
    const grades = item.grades || []; const average = grades.length ? Math.round(grades.reduce((sum, grade) => sum + Number(grade.score || 0), 0) / grades.length) : null;
    return `<article class="subject-card"><h3><span style="color:${esc(item.color || '#9188bd')}">✦</span> ${esc(item.name)}</h3><p>${esc(item.teacher || 'Преподаватель не указан')}</p><span class="badge">${average === null ? 'Нет оценок' : `Средний балл: ${average}`}</span>
      <div class="subject-actions"><button class="small" data-action="detail" data-id="${esc(item.id)}">Материалы и оценки</button><button class="small" data-action="edit-subject" data-id="${esc(item.id)}" aria-label="Изменить дисциплину">✎</button><button class="small danger" data-action="delete-subject" data-id="${esc(item.id)}" aria-label="Удалить дисциплину">×</button></div></article>`;
  }).join('') || '<p>Дисциплин пока нет</p>'; renderNames();
}
function editSubject(id = '') {
  const item = state.subjects.find((subject) => subject.id === id); $('#subjectId').value = id; $('#subjectName').value = item?.name || '';
  $('#subjectTeacher').value = item?.teacher || ''; $('#subjectColor').value = item?.color || '#9188bd'; $('#subjectModal').showModal();
}
window.editSubject = editSubject;
$('#subjectForm').addEventListener('submit', (event) => {
  event.preventDefault(); const name = $('#subjectName').value.trim(); if (!name) return;
  const id = $('#subjectId').value || newId(); const previous = state.subjects.find((item) => item.id === id);
  const item = { id, name, teacher:$('#subjectTeacher').value.trim(), color:$('#subjectColor').value, grades:previous?.grades || [], files:previous?.files || [] };
  state.subjects = state.subjects.filter((subject) => subject.id !== id); state.subjects.push(item); save(); $('#subjectModal').close(); renderSubjects(); renderSchedule();
});
$('#subjectsGrid').addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]'); if (!button) return; const { action, id } = button.dataset;
  if (action === 'detail') showDetail(id); if (action === 'edit-subject') editSubject(id);
  if (action === 'delete-subject' && confirm('Удалить дисциплину?')) { state.subjects = state.subjects.filter((item) => item.id !== id); save(); renderSubjects(); renderSchedule(); }
});
let currentSubjectId = '';
function showDetail(id) { const item = state.subjects.find((subject) => subject.id === id); if (!item) return; currentSubjectId = id; $('#detailTitle').textContent = item.name; renderDetail(); $('#detailModal').showModal(); }
function renderDetail() {
  const item = state.subjects.find((subject) => subject.id === currentSubjectId); if (!item) return; item.grades ||= []; item.files ||= [];
  const grades = item.grades.map((grade, index) => `<div class="grade-row"><input aria-label="Название оценки" value="${esc(grade.title)}" data-grade-title="${index}"><input aria-label="Балл" class="check" type="number" min="0" max="100" value="${Number(grade.score) || 0}" data-grade-score="${index}"><button class="small danger" data-remove-grade="${index}" aria-label="Удалить оценку">×</button></div>`).join('');
  const files = item.files.map((file, index) => `<div class="file-row ${file.submitted ? 'submitted' : ''}"><label><input class="check" type="checkbox" data-file-submitted="${index}" ${file.submitted ? 'checked' : ''}><span class="${file.submitted ? 'submitted-name' : ''}">${esc(file.name)}</span></label><a href="${file.data}" download="${esc(file.name)}">Скачать</a><button class="small danger" data-remove-file="${index}" aria-label="Удалить файл">×</button></div>`).join('');
  $('#detailContent').innerHTML = `<div class="detail-section"><h3>Оценки</h3>${grades}<button class="small" id="addGrade">＋ Добавить оценку</button></div><div class="detail-section"><h3>Лабы, практики и отчёты</h3><p>Поставьте галочку рядом с работой, чтобы отметить её как сданную.</p>${files || '<p>Файлов пока нет</p>'}<label>Загрузить файл<input id="uploadFiles" type="file" multiple></label></div>`;
  $('#addGrade').addEventListener('click', () => { item.grades.push({ title:'Работа', score:0 }); save(); renderDetail(); renderSubjects(); });
  $('#detailContent').querySelectorAll('[data-grade-title]').forEach((input) => input.addEventListener('change', () => { item.grades[Number(input.dataset.gradeTitle)].title = input.value; save(); }));
  $('#detailContent').querySelectorAll('[data-grade-score]').forEach((input) => input.addEventListener('change', () => { item.grades[Number(input.dataset.gradeScore)].score = Number(input.value); save(); renderSubjects(); }));
  $('#detailContent').querySelectorAll('[data-file-submitted]').forEach((input) => input.addEventListener('change', () => { item.files[Number(input.dataset.fileSubmitted)].submitted = input.checked; save(); renderDetail(); }));
  $('#detailContent').querySelectorAll('[data-remove-grade]').forEach((button) => button.addEventListener('click', () => { item.grades.splice(Number(button.dataset.removeGrade), 1); save(); renderDetail(); renderSubjects(); }));
  $('#detailContent').querySelectorAll('[data-remove-file]').forEach((button) => button.addEventListener('click', () => { item.files.splice(Number(button.dataset.removeFile), 1); save(); renderDetail(); }));
  $('#uploadFiles').addEventListener('change', async (event) => { for (const file of event.target.files) { const data = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(reader.error); reader.readAsDataURL(file); }); item.files.push({ name:file.name, data, submitted:false }); } save(); renderDetail(); });
}
function renderSessions() {
  const list = [...state.sessions].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  $('#sessions').innerHTML = list.map((item) => { const date = item.date ? new Date(`${item.date}T12:00:00`) : null;
    return `<article class="session-card ${item.attendance ? `attendance-${item.attendance}` : ''}"><div><b>${date ? date.getDate() : '—'}</b><br><small>${date ? date.toLocaleDateString('ru-RU', { month:'short' }) : ''}</small></div><div><h3>${esc(item.name)}</h3><p>${esc(item.time || 'Время не указано')} · ${esc(item.room || 'Аудитория не указана')}<br>${esc(item.notes || '')}</p></div><span class="badge">${esc(item.type)}</span><button class="attendance ${item.attendance || ''}" data-session-attendance="${esc(item.id)}" title="Нажмите, чтобы отметить посещение">${attendanceLabel(item.attendance)}</button><button class="small" data-edit-session="${esc(item.id)}" aria-label="Изменить запись">✎</button><button class="small danger" data-delete-session="${esc(item.id)}" aria-label="Удалить запись">×</button></article>`;
  }).join('') || '<p>Записей пока нет</p>';
  $('#sessions').querySelectorAll('[data-session-attendance]').forEach((button) => button.addEventListener('click', () => { const item = state.sessions.find((session) => session.id === button.dataset.sessionAttendance); if (!item) return; item.attendance = attendanceNext(item.attendance); save(); renderSessions(); }));
}
window.editSession = (id = '') => { const item = state.sessions.find((session) => session.id === id); $('#sessionId').value = id; $('#sessionName').value = item?.name || ''; $('#sessionType').value = item?.type || 'Экзамен'; $('#sessionDate').value = item?.date || ''; $('#sessionTime').value = item?.time || ''; $('#sessionRoom').value = item?.room || ''; $('#sessionNotes').value = item?.notes || ''; $('#sessionModal').showModal(); };
$('#sessionForm').addEventListener('submit', (event) => { event.preventDefault(); const name = $('#sessionName').value.trim(); if (!name) return; const id = $('#sessionId').value || newId(); const previous = state.sessions.find((session) => session.id === id); const item = { id, name, type:$('#sessionType').value, date:$('#sessionDate').value, time:$('#sessionTime').value, room:$('#sessionRoom').value.trim(), notes:$('#sessionNotes').value.trim(), attendance:previous?.attendance || '' }; state.sessions = state.sessions.filter((session) => session.id !== id); state.sessions.push(item); save(); $('#sessionModal').close(); renderSessions(); });
$('#sessions').addEventListener('click', (event) => { const edit = event.target.closest('[data-edit-session]'); const remove = event.target.closest('[data-delete-session]'); if (edit) window.editSession(edit.dataset.editSession); if (remove && confirm('Удалить запись?')) { state.sessions = state.sessions.filter((item) => item.id !== remove.dataset.deleteSession); save(); renderSessions(); } });
document.querySelectorAll('.nav').forEach((button) => button.addEventListener('click', () => { document.querySelectorAll('.nav').forEach((item) => item.classList.toggle('active', item === button)); document.querySelectorAll('.tab').forEach((item) => item.classList.toggle('active', item.id === button.dataset.tab)); $('#title').textContent = { schedule:'Расписание', subjects:'Дисциплины', session:'Сессия' }[button.dataset.tab]; }));
$('.weeks').addEventListener('click', (event) => { const button = event.target.closest('[data-week]'); if (!button) return; state.week = Number(button.dataset.week); save(); renderSchedule(); });
$('#addPair').addEventListener('click', () => openPair(0, 1)); $('#addSubject').addEventListener('click', () => editSubject()); $('#addSession').addEventListener('click', () => window.editSession());
document.querySelectorAll('.cancel').forEach((button) => button.addEventListener('click', () => button.closest('dialog')?.close()));
$('#theme').addEventListener('click', () => { document.body.classList.toggle('dark'); localStorage.setItem('studyTheme', document.body.classList.contains('dark') ? 'dark' : 'light'); });
if (localStorage.getItem('studyTheme') === 'dark') document.body.classList.add('dark');
renderSchedule(); renderSubjects(); renderSessions();
