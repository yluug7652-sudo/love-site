import { $, el, qsa } from '../core/dom.js';

export function setupSteps() {
  const form = $('invite-form');
  const sections = qsa('.editor-section', form);
  const nav = el('nav', { class:'invite-steps', 'aria-label':'Шаги приглашения' });
  const back = el('button', { type:'button', class:'btn btn-secondary', text:'Назад' });
  const next = el('button', { type:'button', class:'btn btn-primary', text:'Далее' });
  const actions = el('div', { class:'invite-move' }, back, next);
  const labels = ['Праздник', 'Текст и место', 'Детали и гости'];
  let step = 0;
  const tabs = labels.map((name,i) => el('button', { type:'button', onclick:()=>show(i) },
    el('span', { text:'0'+(i+1) }), name));
  nav.append(...tabs);
  form.prepend(nav);
  $('mk').before(actions);
  function show(i, scroll = true) {
    step = i;
    tabs.forEach((b,n) => b.setAttribute('aria-current', n===i?'step':'false'));
    sections.forEach((section,n) => { section.hidden = Math.floor(n/2) !== i; });
    back.hidden = i === 0;
    next.hidden = i === 2;
    $('mk').hidden = i !== 2;
    if (scroll) {
      nav.scrollIntoView({ behavior:"instant", block:'start' });
      tabs[i].focus({preventScroll:true});
    }
  }
  function validate() {
    for (const id of ['ttl','sdt','edt','ext','rby']) {
      const field = $(id);
      if (id === 'ttl') field.setCustomValidity(field.value.trim() ? '' : 'Введите заголовок приглашения');
      if (id === 'rby') {
        if (!$('rsv').checked) continue;
        field.setCustomValidity(field.value > $('sdt').value.slice(0,10) ? 'Выберите дату не позднее праздника' : '');
      }
      if (!field.checkValidity()) {
        show(Math.floor(sections.indexOf(field.closest('.editor-section'))/2));
        field.reportValidity(); return false;
      }
    }
    return true;
  }
  back.onclick = () => show(step-1);
  next.onclick = () => { if (step !== 1 || validate()) show(step+1); };
  form.noValidate = true;
  form.addEventListener('submit', e => {
    if (step !== 2 || !validate()) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (step !== 2 && !e.submitter?.id) next.click();
    }
  }, true);
  $('clear').addEventListener('click', () => { if (!$('ttl').value) show(0); });
  show(0, false);
}
