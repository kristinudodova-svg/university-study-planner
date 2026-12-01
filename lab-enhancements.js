(() => {
  'use strict';
  const STORAGE_KEY = 'studyPlanner';
  const readState = () => {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); }
    catch { return {}; }
  };
  const clean = value => String(value || '').replace(/^◆\s*/, '').trim().toLocaleLowerCase('ru');
  const currentSubject = () => {
    const title = document.querySelector('#detailTitle')?.textContent;
    if (!title) return null;
    return (readState().subjects || []).find(subject => clean(subject.name) === clean(title)) || null;
  };
  const points = values => values.reduce((total, item) => {
    if (item?.score === '' || item?.score == null || !Number.isFinite(Number(item.score))) return total;
    return total + Number(item.score);
  }, 0);
  const format = value => Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');

  function updateDetail() {
    const subject = currentSubject();
    const section = document.querySelector('#detailContent .lab-section');
    if (!subject || !section) return;
    const labs = Array.isArray(subject.labs) ? subject.labs : [];
    const scoredLabs = labs.filter(lab => lab.score !== '' && lab.score != null && Number.isFinite(Number(lab.score)));
    const labPoints = points(labs);
    const gradePoints = points(Array.isArray(subject.grades) ? subject.grades : []);
    const average = scoredLabs.length ? format(labPoints / scoredLabs.length) : '—';
    const heading = section.querySelector('h3');
    if (heading && heading.textContent !== 'Лаба/отчёт') heading.textContent = 'Лаба/отчёт';
    let summary = section.querySelector('.lab-summary');
    if (!summary) {
      summary = document.createElement('p');
      summary.className = 'lab-summary';
      section.insertBefore(summary, section.children[1] || null);
    }
    const text = `Сдано: ${labs.filter(lab => lab.submitted).length} из ${labs.length} · защищено: ${labs.filter(lab => lab.defended).length} из ${labs.length} · средняя оценка за лабу/отчёт: ${average} · баллы за лабу/отчёт: ${format(labPoints)} · баллы за оценки: ${format(gradePoints)} · всего баллов: ${format(labPoints + gradePoints)}`;
    if (summary.textContent !== text) summary.textContent = text;
  }

  function updateSubjectCards() {
    const state = readState();
    document.querySelectorAll('#subjectsGrid .subject-card').forEach(card => {
      const name = clean(card.querySelector('h3')?.textContent);
      const subject = (state.subjects || []).find(item => clean(item.name) === name);
      if (!subject) return;
      const labs = Array.isArray(subject.labs) ? subject.labs : [];
      const scoredLabs = labs.filter(lab => lab.score !== '' && lab.score != null && Number.isFinite(Number(lab.score)));
      const labPoints = points(labs);
      const gradePoints = points(Array.isArray(subject.grades) ? subject.grades : []);
      const average = scoredLabs.length ? format(labPoints / scoredLabs.length) : '—';
      let overview = card.querySelector('[data-lab-score-overview]');
      if (!overview) {
        overview = document.createElement('span');
        overview.className = 'badge lab-score-overview';
        overview.dataset.labScoreOverview = '';
        const existing = card.querySelector('.badge');
        if (existing) existing.insertAdjacentElement('afterend', overview);
        else card.appendChild(overview);
      }
      const text = `Лаба/отчёт: средняя ${average} · баллы за лабы ${format(labPoints)} · за оценки ${format(gradePoints)} · всего ${format(labPoints + gradePoints)}`;
      if (overview.textContent !== text) overview.textContent = text;
    });
  }

  let refreshQueued = false;
  function refresh() {
    if (refreshQueued) return;
    refreshQueued = true;
    queueMicrotask(() => {
      refreshQueued = false;
      updateDetail();
      updateSubjectCards();
    });
  }

  const observer = new MutationObserver(refresh);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('change', refresh, true);
  document.addEventListener('click', event => {
    if (event.target.closest('#addLab, #addGrade, [data-remove-lab], [data-remove-grade]')) refresh();
  }, true);
  window.addEventListener('storage', refresh);
  refresh();
})();
