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

  function toggle(button) {
    const {carryKey:key, carryYear, carryTarget} = button.dataset;
    const adapter = window.WWHS_WORKBOARD_ADAPTER;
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

    // Update only the controls. Do not rebuild open forms or personal cards
    // while a colleague has a draft, focus, or a partly completed checklist.
    for (const copy of document.querySelectorAll('button[data-carry-key]')) {
      if (copy.dataset.carryKey !== key) continue;
      const replacement = control(key, year, next[key], copy.dataset.carryTitle);
      copy.closest('.carry-control').replaceWith(replacement);
      if (copy === button) replacement.querySelector('button').focus({preventScroll:true});
    }
    const message = target ? `Removed from the ${target} carry forward list. Still open.` :
      `Carried forward to ${next[key]}. The original task stays open.`;
    window.dispatchEvent(new CustomEvent('wwhs:carry-updated', {detail:{key, message}}));
    adapter.carryNotice(message);
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('button[data-carry-key]');
    if (!button || button.disabled) return;
    event.preventDefault();
    try { toggle(button); }
    catch (error) {
      const message = error.name === 'Error' ? error.message : 'Keep your notes and check browser storage before trying again.';
      window.WWHS_WORKBOARD_ADAPTER.carryNotice('Could not save carry forward. ' + message, 'error');
    }
  });

  window.WWHS_CARRY = Object.freeze({read, sourceYear, eligible, write, control});
})();
