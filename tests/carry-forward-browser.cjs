// Run against a static preview. All progress lives in a new, disposable browser context.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = (process.env.BOARD_URL || 'http://127.0.0.1:4173').replace(/\/$/, '');
const reviewKey = 'wwhs-task-register-review:v1';

async function exercise(browser, wing) {
  const vet = wing === 'vet';
  const storageKey = vet ? 'wwhs-vet-compliance-workboard:v3' : 'wwhs-head-teacher-tas-workboard:v2';
  const source = vet ? 'a-01-confirm-authority-set' : 'class-readiness::2026';
  const next = vet ? '2027-g01-authority' : 'class-readiness::2027';
  const steps = vet ? 'stepChecks' : 'steps';
  const note = vet ? 'exceptionSummary' : 'exceptionReason';
  const records = {
    [source]: {status:'in-progress', [steps]:{0:true}, [note]:'Keep the source note', evidenceRef:'Example 42', verifier:'AB'},
    [next]: {status:'in-progress', [steps]:{1:true}, [note]:'Different note for next year'}
  };
  const original = {schemaVersion:vet ? 3 : 2, linkDefaultsVersion:2, records, weekly:{}, links:{}};
  const reviews = {version:1, records:{'tas:2026:weekly-scan-0%3A%3A2026-12-14':{completed:true, reviewedOn:'2026-12-17'}}};
  const context = await browser.newContext({
    timezoneId:'Australia/Sydney',
    storageState:{cookies:[], origins:[{origin:new URL(base).origin, localStorage:[
      {name:storageKey, value:JSON.stringify(original)}, {name:reviewKey, value:JSON.stringify(reviews)}
    ]}]}
  });
  try {
    const page = await context.newPage(), errors = [];
    page.setDefaultTimeout(12000);
    page.on('pageerror', error => errors.push(error.message));
    await page.clock.setFixedTime(new Date('2026-12-19T02:00:00Z'));
    await page.goto(base + (vet ? '/#vet-home' : '/head-teacher-tas/#home'));
    const panel = page.locator('.workspace-register');
    const year = panel.getByLabel('Register year', {exact:true});
    const view = panel.getByLabel('Register view', {exact:true});
    const sourceButton = `button[data-carry-key="${source}"]`;
    const carry = panel.locator(sourceButton);
    const row = panel.locator('.register-row').filter({has:page.locator(sourceButton)});
    const read = key => page.evaluate(key => JSON.parse(window.WWHS_STORAGE.getItem(key)), key);
    async function openRegister() {
      await page.getByRole('button', {name:`All ${wing.toUpperCase()} tasks`, exact:true}).click();
      await panel.locator('.register-row').first().waitFor();
    }
    async function checkPreserved(carried) {
      const saved = await read(storageKey);
      assert.deepEqual(saved.records, records, 'Carry must preserve both original task records, steps and notes');
      assert.deepEqual(saved.carryForward || {}, carried ? {[source]:2027} : {});
      assert.deepEqual(await read(reviewKey), reviews, 'Carry must not create or change any completion ticks');
    }
    await openRegister();
    await year.selectOption('all');
    const references = await page.evaluate(() => window.WWHS_WORKBOARD_ADAPTER.getTaskRegister().items
      .filter(item => item.procedureOnly || item.historyOnly).map(item => item.id));
    assert.ok(references.length);
    for (const id of references) {
      assert.equal(await panel.locator(`[data-register-id="${id}"] button[data-carry-key]`).count(), 0);
    }
    await year.selectOption('2026');
    // Carry from an open task must not clear draft text or submit its form.
    await page.evaluate(id => window.WWHS_WORKBOARD_ADAPTER.openTask(id), source.split('::')[0]);
    const dialog = page.locator('#task-dialog');
    const draft = dialog.locator('textarea[name="' + note + '"]');
    assert.equal(await draft.inputValue(), records[source][note]);
    const selected = await dialog.locator('[data-task-step]:checked').count();
    await draft.fill('Draft — not saved');
    const dialogCarry = dialog.locator(sourceButton);
    await dialogCarry.click();
    await checkPreserved(true);
    assert.equal(await draft.inputValue(), 'Draft — not saved');
    assert.equal(await dialog.locator('[data-task-step]:checked').count(), selected);
    await dialogCarry.click();
    await checkPreserved(false);
    await draft.fill(records[source][note]);
    await dialog.locator('.dialog-close').click();

    assert.equal((await carry.innerText()).trim(), 'Carry forward');
    await carry.click();
    await checkPreserved(true);
    await view.selectOption('open');
    assert.equal((await carry.innerText()).trim(), 'Undo carry forward');
    assert.equal(await row.locator('.register-tick input').isChecked(), false);
    await view.selectOption('complete');
    assert.equal(await carry.count(), 0);
    await view.selectOption('carried');
    for (const value of ['2026', '2027', 'all']) {
      await year.selectOption(value);
      assert.equal(await panel.locator('.register-row').count(), 1);
      assert.equal(await carry.count(), 1);
      assert.match(await row.innerText(), /2027/);
    }

    // In January the ongoing TAS duty gets its own new record key.
    await page.clock.setFixedTime(new Date('2027-01-18T02:00:00Z'));
    await page.reload();
    await openRegister();
    await year.selectOption('2027');
    await checkPreserved(true);
    const nextRow = panel.locator(`[data-register-id="${next.split('::')[0]}"]`);
    assert.equal(await nextRow.locator('.register-tick input').isChecked(), false);
    assert.equal(await nextRow.locator('button[data-carry-key]').count(), 1);
    assert.equal(await nextRow.locator('button[data-carry-key]').getAttribute('data-carry-key'), next);
    assert.equal(await nextRow.locator('button[data-carry-key]').innerText(), 'Carry forward');
    await view.selectOption('carried');
    assert.equal(await carry.count(), 1);
    await carry.click();
    assert.equal(await panel.locator('.register-row').count(), 0);
    await checkPreserved(false);

    // Only the separate review checkbox may sign off the original occurrence.
    await view.selectOption('all');
    await year.selectOption('2026');
    await carry.click();
    const label = await row.locator('.register-tick input').getAttribute('aria-label');
    const review = panel.getByRole('checkbox', {name:label, exact:true});
    await review.click();
    assert.equal(await carry.count(), 0, 'Reviewed work is no longer eligible');
    const saved = await read(reviewKey);
    assert.equal(saved.records[`${wing}:2026:${encodeURIComponent(source)}`].completed, true);
    assert.equal(saved.records[`${wing}:2027:${encodeURIComponent(next)}`], undefined);
    await review.click();
    assert.equal(await carry.innerText(), 'Undo carry forward', 'Unticking reopens the carried occurrence');
    assert.deepEqual((await read(storageKey)).records, records);

    // A later edit in storage must win over a stale Undo click in this tab.
    const newer = await read(storageKey);
    newer.records[source][note] = 'Subsequent edit';
    await page.evaluate(({key, newer}) => window.WWHS_STORAGE.setItem(key, JSON.stringify(newer)), {key:storageKey, newer});
    await carry.click();
    assert.deepEqual(await read(storageKey), newer);
    assert.deepEqual(errors, []);
    console.log(`PASS ${wing.toUpperCase()} carry forward, saved progress, renewal, undo and independent review`);
  } finally {
    await context.close();
  }
}

// No prior task record. A weekly check and an undated event must both
// survive a change of year, with no invented progress or new deadlines.
async function exercisePeriods(browser) {
  const context = await browser.newContext({timezoneId:'Australia/Sydney'});
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    await page.clock.setFixedTime(new Date('2026-12-19T02:00:00Z'));
    await page.goto(base + '/head-teacher-tas/#home');
    const open = () => page.getByRole('button', {name:'All TAS tasks', exact:true}).click();
    await open();
    const register = page.locator('.workspace-register');
    const event = register.locator('button[data-carry-key$="::current-event"]').first();
    const eventKey = await event.getAttribute('data-carry-key');
    await event.click();
    const weeklyKey = 'weekly-scan-0::2026-12-14';
    await register.locator(`button[data-carry-key="${weeklyKey}"]`).click();
    const state = () => page.evaluate(() => JSON.parse(window.WWHS_STORAGE.getItem('wwhs-head-teacher-tas-workboard:v2')));
    const stored = await state();
    assert.deepEqual(stored.carryForward, {[weeklyKey]:2027, [eventKey]:2027});
    assert.deepEqual(stored.records, {});
    assert.deepEqual(stored.weekly, {});
    await page.clock.setFixedTime(new Date('2027-01-18T02:00:00Z'));
    await page.reload();
    await open();
    await register.getByRole('button',{name:'Carried forward to 2027 (2)'}).click();
    assert.equal(await register.locator('.register-row').count(), 2);
    assert.deepEqual(await register.locator('.carry-badge').allTextContents(),
      Array(2).fill('Carried forward · 2026 → 2027 · Still open'));
    assert.equal(await register.locator('.register-tick input:checked').count(), 0);
    const row = register.locator('.register-row').filter({has:page.locator(`button[data-carry-key="${eventKey}"]`)});
    await row.locator('.register-tick input').click();
    const reviews = await page.evaluate(key => JSON.parse(window.WWHS_STORAGE.getItem(key)), reviewKey);
    assert.deepEqual(Object.keys(reviews.records), ['tas:2026:' + encodeURIComponent(eventKey)]);
    assert.equal(await register.locator('.register-row').count(), 1);
    assert.deepEqual(await state(), stored);
    console.log('PASS TAS undated event and weekly rollover without pre-existing progress');
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_PATH});
  try {
    for (const wing of ['vet', 'tas']) await exercise(browser, wing);
    await exercisePeriods(browser);
  } finally {
    await browser.close();
  }
})().catch(error => {console.error(error); process.exitCode = 1;});
