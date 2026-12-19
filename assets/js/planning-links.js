// Public planning aids only. No storage, network requests or progress writes.
(function (root) {
  'use strict';
  const hub = 'https://stevencowell.github.io/Main-Page/';
  const urls = {
    programs: hub + 'subject-program-library/',
    classroom: hub + 'classroom-library/',
    workbook: hub + 'textbook-library/',
    vet: hub + '#resources',
    nesa: 'https://www.nsw.gov.au/education-and-training/nesa/key-dates/timetable-of-actions/2027',
    terms: 'https://education.nsw.gov.au/schooling/calendars/2027'
  };
  const studentDates = 'Eastern Division student dates · 3 Feb–9 Apr, 29 Apr–2 Jul, 20 Jul–24 Sep and 11 Oct–17 Dec. Staff development on 20 Dec. Confirm WWHS dates and week patterns against the approved local timetable.';
  const nesaNote = 'Use the current Detailed TOA worksheet. Check amendments and the school hand-off separately.';
  const vetScope = {
    '2027-w02-external': '17 March · Years 10–12 only where TAFE NSW delivers EVET Funded or SBAT. Use 98201 for the outside-school entry. Check other providers separately.',
    '2027-w02-usi': '2 April · School-delivered VET, Years 10–12. Use Schools Online or RTOs Online as directed by the sector RTO. External RTOs using RTOs Online follow the date published there.',
    '2027-t2-w03-usi-exceptions': 'The 2 April date applies to school-delivered VET. This follow-up gives no extension. External RTOs using RTOs Online follow the date published there.'
  };
  const classroomStatus = 'Public listings checked 19 Dec 2026. Five packages explicitly say posted, 31 are drafts, Hose Reel Holder is mixed and 14 lack a clear individual status. Subject totals suggest three more posted. Check the package, current class and student availability before use.';
  const programTasks = new Set(['program-currency','class-readiness','t1-year-opening-readiness','technology-rotations','senior-monitoring']);
  function plan(wing, task, registration) {
    const id = task.canonicalTaskId || task.id;
    const resources = [], notes = [];
    function add(name, label, url = urls[name]) {
      if (url && !resources.some(entry => entry.url === url)) resources.push({name,label,url});
    }
    if (task.historyOnly || task.procedureOnly || task.occurrenceTemplate) return {resources,notes};
    const edition = /^2027-/.test(task.id) || task.operatingYear === 2027;
    if (wing === 'tas') {
      if (task.dueDate?.startsWith('2026-') || (task.allocationYear && task.allocationYear !== 2027)) return {resources,notes};
      if (programTasks.has(id)) {
        add('registration','Programs and registration hub',registration);
        add('programs','Subject Program Library');
        notes.push('Check the approved version and registration in the school hub. Year 10 Food Technology still needs teacher review.');
        if (id === 'class-readiness' || id === 't1-year-opening-readiness') {
          add('classroom','Classroom Library');
          notes.push('Check posted and draft items separately. A listed package alone cannot confirm class access.');
          if (id === 'class-readiness') add('workbook','Student Workbook Library · optional');
        }
      }
      if (['annual-calendar-control','faculty-allocations-timetable','t1-year-opening-readiness'].includes(id)) {
        add('terms','NSW term dates');
        notes.push(id === 't1-year-opening-readiness' ? 'Eastern Division students start 3 February. Check local setup and class dates.' : studentDates);
      }
      if (id === 'annual-calendar-control' || (edition && task.systemIds?.includes('nesa-actions'))) {
        add('nesa','NESA timetable of actions');
        notes.push(nesaNote);
      }
    } else if (wing === 'vet' && edition) {
      const calendar = id === 'a-02-build-live-calendar' || /^2027-t[234]-w01-open$/.test(task.id);
      const closing = task.id === '2027-t4-attendance' || task.id.startsWith('2027-t4-w11-');
      if (calendar || closing || task.id === '2027-t4-w01-daily-updates') {
        add('terms','NSW term dates');
        notes.push(closing ? 'Students finish on 17 December. The 20 December staff development day is for local staff arrangements only. Confirm the school timetable.' :
          task.id === '2027-t4-w01-daily-updates' ? 'Include Monday 11 October in the opening check. The saved checklist starts on Tuesday 12 October. Confirm the WWHS timetable.' : studentDates);
      }
      if (calendar || id === 'a-01-confirm-authority-set' || task.officialDeadline || vetScope[task.id] || task.id.endsWith('-nesa-check')) {
        add('nesa','NESA timetable of actions');
        const control = task.officialDeadline;
        const scope = vetScope[task.id] || control?.label;
        notes.push(scope || nesaNote);
        if (control) notes.push('Detailed TOA · ' + (control.rows.includes('–') ? 'rows ' : 'row ') + control.rows + ' · 27 Oct 2026 edition. Recheck before acting.');
      }
      if (['2027-w01-onboarding','2027-g08-assessment'].includes(task.id)) {
        add('vet','Learning Hub · VET');
        notes.push('Optional orientation and practice only. Use the current controlled RTO resources for training, assessment and evidence.');
      }
    }
    return {resources,notes};
  }

  function install(wing, task, container, registration) {
    const {resources,notes} = plan(wing,task,registration);
    if (!resources.length) return;
    const section = document.createElement('section');
    section.className = 'planning-links';
    section.setAttribute('aria-label','2027 task links');
    const title = document.createElement('h3');
    title.textContent = '2027 · ' + (resources.some(r=>r.name==='vet') ? 'Supplementary learning' :
      resources.some(r=>r.name==='programs') ? 'Teaching resources' : 'Dates to check');
    const nav = document.createElement('div');
    nav.className = 'planning-destinations';
    section.append(title,nav);
    for (const item of resources) {
      const link = document.createElement('a');
      link.href = item.url;
      if (!['https:', 'http:'].includes(link.protocol) || link.username || link.password) continue;
      link.textContent = item.label + ' ↗';
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.dataset.planning = item.name;
      nav.append(link);
    }
    for (const note of notes) {
      const p = document.createElement('p');
      p.textContent = note;
      section.append(p);
    }
    const classroom = nav.querySelector('[data-planning="classroom"]');
    if (classroom) {
      const more = document.createElement('details'), summary = document.createElement('summary');
      summary.textContent = 'Classroom package availability';
      const p = document.createElement('p');
      p.textContent = classroomStatus;
      more.append(summary,p);
      const optional = nav.querySelector('[data-planning="workbook"]');
      if (optional) more.append(optional);
      section.append(more);
    }
    // Keep the links with unique uses on their steps. For a repeated URL,
    // retain the exact destination once and collect the distinct instructions
    // with the numbers of the steps to which each instruction applies.
    const grouped = new Map(), shared = document.createElement('details');
    shared.className = 'planning-shared';
    const heading = document.createElement('summary');
    shared.append(heading);
    const primary = new Map([...nav.querySelectorAll('a'),...section.querySelectorAll('details a')].map(a=>[a.href,a]));
    const steps = [...container.querySelectorAll('.task-clarity-steps ol > li')];
    const linkName = link => link.textContent.replace(/↗.*$/,'').trim();
    for (const a of container.querySelectorAll('a[href]')) {
      if (!['https:', 'http:'].includes(a.protocol) || a.getAttribute('href').startsWith('#')) continue;
      if (!grouped.has(a.href)) grouped.set(a.href,[]);
      grouped.get(a.href).push(a);
    }
    let count = 0;
    for (const [url,links] of grouped) {
      if (links.length < 2 && !primary.has(url)) continue;
      const uses = links.filter(a=>a.closest('.step-guidance') && steps.includes(a.closest('li')));
      const main = primary.get(url);
      const target = main || uses[0] || links[0];
      if (uses.length) {
        const group = document.createElement('div');
        const refs = new Map();
        for (const a of uses) {
          const row = a.parentElement;
          const hint = row.querySelector('small')?.textContent.trim() || '';
          const caption = linkName(a) === linkName(target) ? '' : linkName(a);
          const key = [caption,hint].filter(Boolean).join(' · ');
          const indices = refs.get(key) || new Set();
          indices.add(steps.indexOf(a.closest('li'))+1);
          refs.set(key,indices);
          row.remove();
        }
        if (main) {
          const label = document.createElement('strong');
          label.textContent = linkName(main);
          group.append(label);
        } else group.append(target);
        for (const [hint,indices] of refs) {
          const note = document.createElement('p');
          const step = document.createElement('strong');
          step.textContent = (indices.size===1?'Step ':'Steps ') + [...indices].join(', ');
          note.append(step);
          if (hint) note.append(' · ' + hint);
          group.append(note);
        }
        shared.append(group);
        count++;
      }
      // A source can have further evidence and version notes. Retain those
      // at their original position even when its link has been collected above.
      for (const a of links) {
        if (a===target || uses.includes(a)) continue;
        const label=document.createElement('span');
        label.textContent = linkName(a);
        if (main || uses.length) label.title = 'Linked above under ' + linkName(target);
        a.replaceWith(label);
      }
    }
    if (count) {
      heading.textContent = 'Links by step (' + count + ')';
      section.append(shared);
    }
    container.querySelectorAll('.step-guidance:empty').forEach(el=>el.remove());
    container.querySelector('.task-clarity-meta')?.after(section);
  }
  root.WWHS_PLANNING = Object.freeze({install,plan,urls});
})(typeof window === 'object' ? window : globalThis);
