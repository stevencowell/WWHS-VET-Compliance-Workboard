// One planning marker per original occurrence. Never create a progress record,
// a completion tick or a copy of next year's duty.
(() => {
  'use strict';

  function read(value = {}) {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length > 2000 ||
        Object.entries(value).some(([key, year]) => !key.trim() || key.length > 2000 ||
          /[\u0000-\u001f\u007f]/.test(key) || ['__proto__', 'prototype', 'constructor'].includes(key) ||
          !Number.isInteger(year) || year < 2001 || year > 9999)) {
      throw new Error('Check the saved carry forward years before editing.');
    }
    return value;
  }
  function sourceYear(item, currentYear) {
    return item.year === 'ongoing'
      ? Number(item.recordKey?.split('::')[1]?.match(/^\d{4}/)?.[0] || currentYear)
      : Number(item.year);
  }
  function eligible(item) {
    return !!item?.recordKey && !item.complete && !item.reviewComplete && !item.procedureOnly &&
      !item.historyOnly && item.progressAvailable !== false && item.status !== 'unavailable';
  }

  // Patch the original JSON, not the normalised display state. Even an older
  // record with extra fields must round-trip unaltered when only planning.
  function write(key, previousRaw, fresh, targets) {
    const storage = window.WWHS_STORAGE || localStorage;
    const next = previousRaw === null ? fresh() : JSON.parse(previousRaw);
    if (Object.keys(targets).length) next.carryForward = read(targets);
    else delete next.carryForward;
    const team = window.WWHS_TEAM_SESSION;
    if (team && !team.allowWrite(key, next)) throw new Error(team.reason());
    if (storage.getItem(key) !== previousRaw) throw new Error('This board changed. Keep your notes and reload before trying again.');
    const raw = JSON.stringify(next);
    storage.setItem(key, raw);
    return raw;
  }

  function control(key, year, target, title) {
    const wrap = document.createElement('span');
    wrap.className = 'carry-control';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'carry-button';
    button.dataset.carryKey = key;
    button.dataset.carryYear = String(year);
    button.dataset.carryTitle = title;
    button.dataset.carryTarget = String(target || '');
    button.textContent = target ? 'Undo carry forward' : 'Carry forward';
    const when = target || year + 1;
    button.title = target ? `Remove from the ${when} carry forward list. Keep the original task open.` :
      `Keep this task open for ${when}. Leave dates, notes and progress unchanged.`;
    button.setAttribute('aria-label', `${button.textContent} · ${when} · ${title}`);
    const label = document.createElement('span');
    label.className = 'carry-caption';
    label.textContent = target ? `Open · Carried to ${target}` : `To ${when} · stays open`;
    wrap.append(button, label);
    return wrap;
  }

  // The task list can retain an older occurrence after its forecast has moved
  // on. Its exact saved source is valid even without any native step checks.
  function originOf(card, state = {}) {
    const ref = card?.origin;
    if (!ref || card.personal || card.duplicateOf || !['review','added'].includes(card.status) ||
        ref.wing !== card.workstream || typeof ref.taskId !== 'string' || typeof ref.recordKey !== 'string') return null;
    const {wing,taskId:id,recordKey:key} = ref;
    if (wing === 'tas') {
      const task = window.HT_TAS_WORKBOARD?.tasks.find(t => t.id === id);
      if (!task || task.procedureOnly || task.historyOnly || !key.startsWith(id + '::')) return null;
      const period = key.slice(id.length + 2);
      if (ref.cycle && ref.cycle !== period) return null;
      const cycle = task.cycle || (task.phase === 'ongoing' ? 'term' : task.phase === 'triggered' ? 'event' : 'year');
      const fixed = task.allocationYear || task.dueDate?.slice(0,4);
      const valid = fixed ? period === String(fixed) :
        cycle === 'term' ? /^20\d{2}-t[1-4]$/.test(period) :
        cycle === 'year' ? /^20\d{2}$/.test(period) :
        cycle === 'week' ? window.WWHS_TASK_REVIEW.date(period) && new Date(period+'T12:00:00Z').getUTCDay() === 1 :
        cycle === 'event' && /^(?:current-event|event-[a-z0-9-]{1,100})$/i.test(period);
      if (!valid) return null;
      return {key, wing, task, period, year:Number(period.match(/^\d{4}/)?.[0]) || null};
    }
    if (wing !== 'vet' || key !== id) return null;
    const board = window.VET_WORKBOARD;
    if (!board) return null;
    const cycle = board.operatingCycle2027;
    let task = board.taskRegister.tasks.find(t => t.id === id) || cycle.tasks.find(t => t.id === id);
    if (!task && /^2027-event-[a-z0-9-]+-[a-z0-9]+$/i.test(id)) {
      const event = state.eventOccurrences?.find(entry => entry.id === id);
      const template = event && cycle.eventTemplates.find(entry => entry.id === event.templateId);
      if (template) task = {...template,id,occurrenceTemplate:false};
    }
    if (!task || task.procedureOnly || task.historyOnly || task.occurrenceTemplate) return null;
    const year = task.operatingYear === 2027 || id.startsWith('2027-') ? 2027 : 2026;
    if (ref.cycle && String(year) !== ref.cycle) return null;
    return {key, wing, task, period:String(year), year};
  }

  function savedTasKeys() {
    try {
      const inbox = JSON.parse((window.WWHS_STORAGE || localStorage).getItem(window.WWHS_TASK_REVIEW.INBOX_KEY) || 'null');
      if (![1,2].includes(inbox?.version) || !Array.isArray(inbox.items)) return [];
      const cards = inbox.items.filter(item => item?.origin?.wing === 'tas');
      return cards.filter(card => !cards.some(other => other !== card && other.origin.recordKey === card.origin.recordKey))
        .map(item => originOf(item)?.key).filter(Boolean);
    } catch { return []; }
  }

  // Only the public task definitions are needed on standalone Daily Launchpad.
  // Do not boot a second board, refresh the forecast or create a progress record.
  function listEntries(items, today) {
    const entries = new Map(), storage = window.WWHS_STORAGE || localStorage;
    const review = window.WWHS_TASK_REVIEW, reviews = review.read();
    if (!reviews.readable) return entries;
    for (const wing of ['tas','vet']) {
      const board = wing === 'tas' ? window.HT_TAS_WORKBOARD : window.VET_WORKBOARD;
      if (!board || !items.some(card => card.origin?.wing === wing)) continue;
      try {
        const storageKey = board.config.storageKey, raw = storage.getItem(storageKey);
        const version = wing === 'tas' ? 2 : 3;
        const state = raw === null ? {schemaVersion:version,linkDefaultsVersion:2,records:{}} : JSON.parse(raw);
        if (state?.schemaVersion !== version || !state.records || Array.isArray(state.records) || typeof state.records !== 'object') continue;
        const targets = read(state.carryForward);
        const cards = items.filter(card => card.origin?.wing === wing);
        for (const card of cards) {
          const source = originOf(card,state);
          if (!source || cards.some(other => other !== card && other.origin.recordKey === source.key)) continue;
          const {task,key,period} = source, target = targets[key];
          const year = source.year || (target ? target-1 : Number(today.slice(0,4)));
          const record = state.records[key];
          if (['completed','verified','not-applicable'].includes(record?.status) ||
              (!card.progressOverride && ['done','completed','completed-externally','verified','not-applicable'].includes(card.forecast?.sourceStatus))) continue;
          if (target && target !== year+1) continue;
          const info = wing === 'vet' ? review.requirementsInfo(task) : undefined;
          const tick = reviews.records[wing + ':' + year + ':' + encodeURIComponent(key)];
          if (tick?.completed && review.reviewMatches(tick,info)) continue;
          entries.set(card.id, {wing, key, year, period, target, storageKey, raw, state, reviewsRaw:reviews.raw});
        }
      } catch { /* An unreadable board cannot offer a change from a card. */ }
    }
    return entries;
  }

  function cardControl(card, entry) {
    const {wing,key,year,period,target} = entry;
    const wrap = control(key,year,target,card.title);
    const button = wrap.querySelector('button');
    button.dataset.carryItem = card.id;
    button.dataset.carryWing = wing;
    const term = period.match(/^(\d{4})-t([1-4])$/);
    const label = term ? term[1] + ' · Term ' + term[2] : /^\d{4}-\d{2}-\d{2}$/.test(period) ? 'Week of ' + period : String(year);
    wrap.querySelector('.carry-caption').textContent = label + ' → ' + (target || year+1) + (target ? ' · Open' : ' · Stays open');
    button.setAttribute('aria-label',button.getAttribute('aria-label') + ' · ' + label);
    return wrap;
  }

  function checkedCard(button, list) {
    const storage = window.WWHS_STORAGE || localStorage, review = window.WWHS_TASK_REVIEW;
    const raw = storage.getItem(review.INBOX_KEY);
    if (!list || list.blocked || list.raw !== raw) throw new Error('The task list changed. Reload saved work before continuing.');
    const id = button.dataset.carryItem, entry = list.carryEntries?.get(id);
    const today = new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Sydney'}).format(new Date());
    // Use the validated list to include defaults for older cards. The raw list was matched above.
    const fresh = listEntries(list.inbox.items,today).get(id);
    if (!entry || !fresh || entry.raw !== fresh.raw || entry.reviewsRaw !== fresh.reviewsRaw ||
        fresh.wing !== button.dataset.carryWing || fresh.key !== button.dataset.carryKey ||
        fresh.year !== Number(button.dataset.carryYear) || (fresh.target || '') !== (Number(button.dataset.carryTarget) || '')) {
      throw new Error('This task or its saved progress changed. Reload the board and check the original period.');
    }
    return fresh;
  }

  function toggle(button) {
    const {carryKey:key, carryYear, carryTarget} = button.dataset;
    const list = button.closest('summary-import');
    const entry = list ? checkedCard(button,list) : null;
    const adapter = window.WWHS_WORKBOARD_ADAPTER;
    if (list && (!adapter || adapter.wing !== entry.wing)) {
      // One board write, through the same team and stale-data guards as the
      // native register. Never change the inbox or retarget the current term.
      const next = {...entry.state.carryForward};
      if (entry.target) delete next[key];
      else next[key] = entry.year + 1;
      write(entry.storageKey,entry.raw,()=>({...entry.state}),next);
      notify(entry.wing, key, entry.year, entry.target, next[key], button);
      return;
    }
    const snapshot = adapter.getTaskRegister();
    const item = snapshot.items.find(row => row.recordKey === key);
    const previous = snapshot.carryForward || {};
    const target = previous[key];
    const year = item && sourceYear(item, snapshot.currentYear);
    const review = window.WWHS_TASK_REVIEW;
    const inbox = JSON.parse((window.WWHS_STORAGE || localStorage).getItem(review.INBOX_KEY) || 'null');
    const done = inbox?.items?.some(task => task.origin?.wing === snapshot.wing && task.origin.recordKey === key &&
      task.status === 'done' && review.reviewMatches({requirementsKey:task.completedRequirementsKey},item?.requirementsInfo));
    if (!eligible(item) || done || !review.read().readable || String(target || '') !== carryTarget || Number(carryYear) !== year) {
      throw new Error('Check the current task and reload before changing its carry forward year.');
    }
    const next = {...previous};
    if (target) delete next[key];
    else next[key] = year + 1;
    if (!adapter.saveCarryForward(next)) return;
    notify(adapter.wing, key, year, target, next[key], button);
  }

  function notify(wing, key, year, target, destination, button) {
    // Update only the controls. Do not rebuild open forms or personal cards
    // while a colleague has a draft, focus, or a partly completed checklist.
    for (const copy of document.querySelectorAll('button[data-carry-key]')) {
      if (copy.dataset.carryKey !== key || copy.dataset.carryItem) continue;
      const replacement = control(key, year, destination, copy.dataset.carryTitle);
      copy.closest('.carry-control').replaceWith(replacement);
      if (copy === button) replacement.querySelector('button').focus({preventScroll:true});
    }
    const message = target ? `Removed from the ${target} carry forward list. Still open.` :
      `Carried forward to ${destination}. The original task stays open.`;
    window.dispatchEvent(new CustomEvent('wwhs:carry-updated', {detail:{wing, key, message, fromList:!!button.dataset.carryItem}}));
    window.WWHS_WORKBOARD_ADAPTER?.carryNotice(message);
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('button[data-carry-key]');
    if (!button || button.disabled) return;
    event.preventDefault();
    try { toggle(button); }
    catch (error) {
      const message = error.name === 'Error' ? error.message : 'Keep your notes and check browser storage before trying again.';
      const text = 'Could not save carry forward. ' + message;
      const list = button.closest('summary-import');
      if (list) list.say(text,true);
      window.WWHS_WORKBOARD_ADAPTER?.carryNotice(text,'error');
    }
  });

  window.WWHS_CARRY = Object.freeze({read, sourceYear, eligible, write, control, savedTasKeys, listEntries, cardControl});
})();
