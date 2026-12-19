(function () {
  "use strict";
  const browserStorage = () => window.WWHS_STORAGE || localStorage;

  const data = window.VET_WORKBOARD;
  const register = data.taskRegister;
  const tasks = register.tasks;
  function presentation(task) {
    return window.WWHS_TASK_CLARITY?.describe('vet', task) || {
      title: task.title, purpose: task.guidance?.why || task.doneWhen || '',
      finished: task.doneWhen || '', steps: task.actionSteps || [], kindLabel: ''
    };
  }
  const cycle2027 = data.operatingCycle2027 || data.termOne2027 || { tasks: [], terms: [], gates: [], interruptWorkflows: [], sourceWarnings: [] };
  const cycleTasks = cycle2027.tasks || [];
  const eventTemplates = cycle2027.eventTemplates || [];
  let eventOccurrenceTasks = [];
  let allTasks = [...tasks, ...cycleTasks];
  const route = document.getElementById("route-content");
  const taskDialog = document.getElementById("task-dialog");
  const taskDialogContent = document.getElementById("task-dialog-content");
  const settingsDialog = document.getElementById("settings-dialog");
  const settingsContent = document.getElementById("settings-content");
  const roleFilter = document.getElementById("role-filter");
  const mobileRoleFilter = document.getElementById("mobile-role-filter");
  const toastRegion = document.getElementById("toast-region");
  let boardToday = new Date();
  let boardTodayIso = localIsoDate(boardToday);
  let lastTaskTrigger = null;
  let lastSettingsTrigger = null;
  const directVetEntry = new URLSearchParams(location.search).get("workboard") === "vet";
  let titleOpen = !directVetEntry && !location.hash;
  let startOpen = directVetEntry;

  const phaseMeta = {
    annual_setup: { short: "Set up", title: "Get ready for the year", description: "Confirm approvals, responsibilities, access, current dates and planned courses." },
    term_1: { short: "Term 1", title: "Establish delivery and learner records", description: "Get the School Profile, trainers, courses, learners, evidence systems and workplace learning ready." },
    term_2: { short: "Term 2", title: "Lock data and test delivery quality", description: "Complete core NESA data actions, sample evidence and prepare next-year delivery decisions early." },
    term_3: { short: "Term 3", title: "Reconcile, report and prepare next year", description: "Keep evidence ahead of outcomes, manage placement and HSC milestones, and confirm future delivery authority." },
    term_4: { short: "Term 4", title: "Close outcomes and carry work forward", description: "Meet final NESA milestones, close records and move unresolved actions into a verified handover." },
    continuous: { short: "Ongoing", title: "Keep up with ongoing work", description: "Check ongoing work each week and term so issues are picked up early." },
    event_driven: { short: "If needed", title: "Respond to events and exceptions", description: "Respond to urgent safety, privacy, approval or handover issues as they arise." },
    term1_2027: { short: "2027 Term 1", title: "Work through the 2027 plan", description: "Finish the required setup before each term. Confirm 2027 deadlines from current sources." },
    term2_2027: { short: "2027 Term 2", title: "Complete the mid-year checks", description: "Check data and reports against current sources, including the 30 June Stage 6 entry deadline." },
    term3_2027: { short: "2027 Term 3", title: "Check HSC work and outcomes", description: "Keep evidence, outcomes, workplace learning and HSC actions in their verified sequence." },
    term4_2027: { short: "2027 Term 4", title: "Close the year safely", description: "Finalise outcomes, records, assurance and a clean 2028 handover." },
    annual_2027: { short: "2027 setup", title: "Get ready for the year", description: "Confirm sources, authority, roles and delivery before Term 1 opens." },
    continuous_2027: { short: "2027 interrupt", title: "Respond to a live event", description: "Act safely now and keep the evidence in the official system." }
  };

  const roleMatchers = {
    htvet: ["head teacher vet"],
    coordinator: ["vet coordinator"], assistant: ["assistant"], trainer: ["trainer", "assessor"],
    principal: ["principal", "authorised delegate"], workplace: ["workplace learning", "wpsp"], nesa: ["nesa", "schools online"]
  };
  const workRoles = ["Head Teacher VET", "VET Coordinator", "VET Coordinator Assistant", "Trainer/assessor", "Principal or delegate", "Workplace learning coordinator", "Authorised NESA staff", "RTO/VSO support"];

  const sourceAliases = {
    "NESA-TOA": "NESA-TOA-2026-MAY", "NESA-TOA-2026": "NESA-TOA-2026-MAY",
    "NESA-CHECKS-SOP-2025": "WWHS-NESA-CHECKS-SOP-2025", "WWHS-AUDIT-CHECKLIST": "WWHS-INTERNAL-AUDIT",
    "WWHS-CROSSCHECK-TEMPLATE": "WWHS-CROSSCHECK", "WWHS-USI-PROCEDURE": "WWHS-USI-LOCAL"
  };

  const exactSystemIds = {
    "vet schools hub": "vet-schools-hub", "rto document library": "document-library", "evidence central": "evidence-central",
    "evidence central as applicable": "evidence-central", "nesa schools online": "schools-online", "nesa schools online as applicable": "schools-online",
    "my vet workplace": "my-vet-workplace", "go2workplacement": "go2workplacement", "lln robot": "lln-robot", "evet portal": "evet-portal",
    "approved workplace-learning system": "placement-provider-portal", "work-placement provider portal": "placement-provider-portal",
    "nesa timetable of actions": "nesa-toa", "training.gov.au": "tga", "school class/pxp system": "sentral", "approved markbook": "sentral",
    "school reporting system": "sentral", "school timetable system": "sentral", "approved school timetable/records": "sentral",
    "approved school calendar": "wwhs-drive", "approved school document repository": "wwhs-drive", "approved team action record": "wwhs-drive",
    "approved team record": "wwhs-drive", "approved school records": "wwhs-drive", "approved staff handover record": "wwhs-drive",
    "approved school finance system": "finance-system", "sbar": "finance-system"
  };

  const taskSystemFallbacks = {
    "t3-07-exit-survey": ["vet-schools-hub", "wwhs-drive"],
    "e-06-discrepancy-corrective-action": ["document-library", "wwhs-drive"]
  };

  const statusMeta = {
    "not-started": { label: "Not started", className: "status-neutral" },
    "in-progress": { label: "In progress", className: "status-progress" }, waiting: { label: "Waiting", className: "status-waiting" },
    performed: { label: "Performed", className: "status-performed" }, recorded: { label: "Recorded", className: "status-recorded" },
    completed: { label: "Task complete", className: "status-completed" },
    verified: { label: "Verified", className: "status-verified" }, exception: { label: "Exception", className: "status-exception" },
    "not-applicable": { label: "Not applicable", className: "status-muted" }
  };

  const defaultState = {
    schemaVersion: 3, role: "all", guidance: false, experience: "", selectedPhase: "term_3", yearSearch: "",
    activeCycle: "", cycle2027Mode: "guided", selected2027Term: 1, selected2027Week: 0,
    term1Mode: "guided", selectedTerm1Week: 0, eventOccurrences: [],
    linkDefaultsVersion: 2, links: {}, records: {}, statuses: {}, assignments: {}, weekly: {}, gaps: {}, resetArmed: false, lastBackup: ""
  };
  let loadedStorageRaw = null;
  let storageReadable = true;
  let state = loadState();
  const completionUndo = new Map();
  let activeWorkflow = null;
  const REVIEW_KEY = "wwhs-task-register-review:v1";
  const EXTERNAL_REVIEW_STATUS = "completed-externally";
  let reviewCache = { raw: undefined, readable: false, records: {} };
  let taskFormReviewSnapshot = null;

  function freshState() {
    return { ...defaultState, links: {}, records: {}, statuses: {}, assignments: {}, weekly: {}, gaps: {}, eventOccurrences: [] };
  }
  function localIsoDate(value) {
    const parts = new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(value);
    return ["year", "month", "day"].map(type => parts.find(part => part.type === type).value).join("-");
  }
  function refreshBoardDate() {
    const next = new Date(), nextIso = localIsoDate(next), changed = nextIso !== boardTodayIso;
    boardToday = next; boardTodayIso = nextIso;
    if (changed) window.dispatchEvent(new CustomEvent("wwhs:forecast-updated", { detail: { wing: "vet" } }));
    return changed;
  }
  function boundedString(value, length = 500) { return String(value || "").slice(0, length); }
  function recordText(value, limit = 200000) {
    const text = String(value || "");
    if (text.length > limit) throw new Error("Saved task text is too long to read safely; the original data has been kept.");
    return text;
  }
  function safeIsoDate(value) { const text = boundedString(value, 10); return /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(`${text}T12:00:00`)) ? text : ""; }
  function safeTimestamp(value) { const text = boundedString(value, 40); return text && !Number.isNaN(Date.parse(text)) ? text : ""; }
  function safeObject(value) { return value && typeof value === "object" && !Array.isArray(value) ? value : {}; }
  function occurrenceTask(item) {
    const template = eventTemplates.find(task => task.id === item.templateId);
    if (!template) return null;
    const started = new Date(item.createdAt);
    const startedLabel = Number.isNaN(started.getTime()) ? "time to confirm" : new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }).format(started);
    return {
      ...template,
      id: item.id,
      occurrenceTemplate: false,
      occurrenceOf: template.id,
      workflowId: item.workflowId,
      createdAt: item.createdAt,
      term: item.term,
      cycle: "2027-cycle",
      timing: `${template.timing} · occurrence started ${startedLabel}`
    };
  }
  function sanitiseEventOccurrences(value) {
    const input = Array.isArray(value) ? value.slice(-100) : [], seen = new Set(), output = [];
    input.forEach(raw => {
      const item = safeObject(raw), id = boundedString(item.id, 180), templateId = boundedString(item.templateId, 120), workflowId = boundedString(item.workflowId, 80), createdAt = boundedString(item.createdAt, 40);
      const term = Number(item.term);
      if (!/^2027-event-[a-z0-9-]+-[a-z0-9]+$/i.test(id) || seen.has(id) || !eventTemplates.some(task => task.id === templateId) || !cycle2027.interruptWorkflows.includes(workflowId) || Number.isNaN(Date.parse(createdAt))) return;
      seen.add(id); output.push({ id, templateId, workflowId, createdAt, term: Number.isInteger(term) && term >= 1 && term <= 4 ? term : 1 });
    });
    return output;
  }
  function refreshAllTasks(occurrences = []) {
    eventOccurrenceTasks = occurrences.map(occurrenceTask).filter(Boolean);
    allTasks = [...tasks, ...cycleTasks, ...eventOccurrenceTasks];
  }
  function sanitiseHistory(value) {
    return (Array.isArray(value) ? value : []).slice(-30).map(raw => ({
      when: boundedString(safeObject(raw).when, 40),
      action: boundedString(safeObject(raw).action, 240)
    })).filter(item => item.when && !Number.isNaN(Date.parse(item.when)) && item.action);
  }
  function sanitiseAssignments(value) {
    const input = safeObject(value), known = new Set(allTasks.map(task => task.id));
    return Object.fromEntries(Object.entries(input).filter(([id]) => known.has(id)).map(([id, role]) => [id, boundedString(role, 100)]).filter(([, role]) => workRoles.includes(role)));
  }
  function sanitiseRecords(value) {
    const input = safeObject(value), result = {};
    allTasks.forEach(task => {
      const saved = safeObject(input[task.id]);
      if (!Object.keys(saved).length) return;
      const raw = window.WWHS_TASK_REVIEW.migrateRequirements(saved, task);
      const record = {
        status: statusMeta[raw.status] ? raw.status : "not-started",
        evidenceRef: recordText(raw.evidenceRef), verifier: recordText(raw.verifier, 2000),
        sourceChecked: raw.sourceChecked === true, doneWhenConfirmed: raw.doneWhenConfirmed === true,
        independentVerifierConfirmed: raw.independentVerifierConfirmed === true,
        dependencyExceptionConfirmed: raw.dependencyExceptionConfirmed === true,
        sourceCheckedAt: safeTimestamp(raw.sourceCheckedAt), reviewDate: safeIsoDate(raw.reviewDate),
        escalationDate: safeIsoDate(raw.escalationDate), waitingForRole: workRoles.includes(raw.waitingForRole) ? raw.waitingForRole : "",
        handoffTo: workRoles.includes(raw.handoffTo) ? raw.handoffTo : "", handoffState: ["none", "sent", "accepted", "returned", "verified"].includes(raw.handoffState) ? raw.handoffState : "none",
        exceptionSummary: recordText(raw.exceptionSummary), stepChecks: {}, history: sanitiseHistory(raw.history),
        requirements: raw.requirements, requirementsHistory: raw.requirementsHistory, requirementsReview: raw.requirementsReview
      };
      (task.actionSteps || []).forEach((_, index) => { if (safeObject(raw.stepChecks)[index] === true || safeObject(raw.stepChecks)[String(index)] === true) record.stepChecks[index] = true; });
      const allStepsComplete = (task.actionSteps || []).every((_, index) => record.stepChecks[index] === true || record.stepChecks[String(index)] === true);
      if (record.status === "completed" && !(allStepsComplete && record.sourceChecked && record.doneWhenConfirmed)) {
        record.status = "in-progress";
        record.doneWhenConfirmed = false;
      }
      const independentVerified = !task.independentVerificationRequired || record.independentVerifierConfirmed === true;
      const hasVerifiedTrail = Boolean(String(record.evidenceRef || "").trim() && String(record.verifier || "").trim() && record.sourceChecked === true && record.doneWhenConfirmed === true && allStepsComplete && independentVerified);
      if (record.status === "verified" && !hasVerifiedTrail) record.status = "in-progress";
      if (record.status === "exception" && !(record.exceptionSummary && record.verifier && record.waitingForRole && record.reviewDate && (task.priority !== "critical" || record.escalationDate))) record.status = "in-progress";
      if (record.status === "waiting" && !(record.waitingForRole && record.reviewDate && (task.priority !== "critical" || record.escalationDate))) record.status = "in-progress";
      if (record.status === "not-applicable" && !(String(record.exceptionSummary || "").trim() && String(record.evidenceRef || "").trim() && String(record.verifier || "").trim() && record.sourceChecked === true && independentVerified)) record.status = "in-progress";
      if (["verified", "not-applicable"].includes(record.status) && is2027Task(task) && task.windowStart && boardTodayIso < task.windowStart) record.status = "in-progress";
      if (["verified", "not-applicable"].includes(record.status) && task.lateMode === "exception-only" && task.windowEnd && boardTodayIso > task.windowEnd && (!record.sourceCheckedAt || record.sourceCheckedAt.slice(0, 10) > task.windowEnd)) record.status = "in-progress";
      result[task.id] = record;
    });
    let changed;
    const dependencyComplete = id => {
      const dependency = taskById(id);
      return Boolean(dependency) && (["completed","verified","not-applicable"].includes(result[id]?.status) || Boolean(externalReview(dependency,result)));
    };
    do {
      changed = false;
      allTasks.forEach(task => {
        const record = result[task.id];
        if (!record || !["verified", "not-applicable"].includes(record.status)) return;
        const unresolved = (task.dependencies || []).filter(id => !dependencyComplete(id));
        const missing = (task.dependencies || []).some(id => !taskById(id)) || (task.hardDependencies || []).some(id => !taskById(id));
        const hardOpen = (task.hardDependencies || []).some(id => !dependencyComplete(id));
        const hasOpenDependency = task.dependencyMode !== "follow-up" && unresolved.length > 0;
        const authorisedVerifiedBypass = record.status === "verified" && record.dependencyExceptionConfirmed === true && record.exceptionSummary;
        if ((hardOpen || hasOpenDependency) && (missing || hardOpen || !authorisedVerifiedBypass)) { record.status = "in-progress"; changed = true; }
        const earlierGateOpen = is2027Task(task) && task.gate && task.lane !== "interrupt" && cycleTasks.some(item => item.gate && item.gate < task.gate && !dependencyComplete(item.id));
        if (earlierGateOpen) { record.status = "in-progress"; changed = true; }
      });
    } while (changed);
    return result;
  }
  function sanitiseGaps(value) {
    const input = safeObject(value), result = {};
    data.knownGaps.forEach(gap => {
      const rawValue = input[gap.id], raw = typeof rawValue === "string" ? { status: rawValue } : safeObject(rawValue);
      if (!Object.keys(raw).length) return;
      const status = ["unconfirmed", "in-progress", "resolved"].includes(raw.status) ? raw.status : "unconfirmed";
      const gatedStatus = status === "resolved" && !(String(raw.reference || "").trim() && String(raw.verifier || "").trim() && raw.sourceChecked === true) ? "in-progress" : status;
      result[gap.id] = { status: gatedStatus, reference: recordText(raw.reference), verifier: recordText(raw.verifier, 2000), sourceChecked: raw.sourceChecked === true, updatedAt: safeTimestamp(raw.updatedAt) };
    });
    return result;
  }
  function normaliseState(saved, deviceLinks) {
    const input = safeObject(saved), allowedRoles = new Set(["all", "htvet", "coordinator", "assistant", "trainer", "principal", "workplace", "nesa"]);
    const savedLinks = input.linkDefaultsVersion === 2 ? safeObject(input.links) : {};
    const eventOccurrences = sanitiseEventOccurrences(input.eventOccurrences);
    refreshAllTasks(eventOccurrences);
    return {
      ...freshState(), schemaVersion: 3, linkDefaultsVersion: 2,
      role: allowedRoles.has(input.role) ? input.role : "all",
      guidance: input.guidance === true,
      experience: ["", "guided", "full"].includes(input.experience) ? input.experience : "",
      selectedPhase: input.selectedPhase in phaseMeta ? input.selectedPhase : "term_3",
      yearSearch: boundedString(input.yearSearch, 120),
      activeCycle: ["", "2026", "2027"].includes(input.activeCycle) ? input.activeCycle : "",
      cycle2027Mode: ["guided", "full"].includes(input.cycle2027Mode) ? input.cycle2027Mode : (["guided", "full"].includes(input.term1Mode) ? input.term1Mode : "guided"),
      selected2027Term: [1, 2, 3, 4].includes(Number(input.selected2027Term)) ? Number(input.selected2027Term) : 1,
      selected2027Week: Number.isInteger(Number(input.selected2027Week ?? input.selectedTerm1Week)) && Number(input.selected2027Week ?? input.selectedTerm1Week) >= 0 && Number(input.selected2027Week ?? input.selectedTerm1Week) <= 11 ? Number(input.selected2027Week ?? input.selectedTerm1Week) : 0,
      term1Mode: ["guided", "full"].includes(input.term1Mode) ? input.term1Mode : "guided",
      selectedTerm1Week: Number.isInteger(Number(input.selectedTerm1Week)) && Number(input.selectedTerm1Week) >= 0 && Number(input.selectedTerm1Week) <= 10 ? Number(input.selectedTerm1Week) : 0,
      links: Object.fromEntries(Object.entries(safeObject(deviceLinks === undefined ? savedLinks : deviceLinks)).map(([id, url]) => [boundedString(id, 80), safeUrl(url)]).filter(([id, url]) => url && data.systems.some(system => system.id === id))),
      ...(input.carryForward !== undefined ? { carryForward: window.WWHS_CARRY.read(input.carryForward) } : {}),
      eventOccurrences, records: sanitiseRecords(input.records), assignments: sanitiseAssignments(input.assignments),
      weekly: {}, gaps: sanitiseGaps(input.gaps), resetArmed: false,
      lastBackup: safeTimestamp(input.lastBackup)
    };
  }
  function loadState() {
    try {
      loadedStorageRaw = browserStorage().getItem(data.config.storageKey);
      if (loadedStorageRaw === null) return freshState();
      const saved = JSON.parse(loadedStorageRaw);
      if (!saved || Array.isArray(saved) || saved.schemaVersion !== 3) { storageReadable = false; return freshState(); }
      return normaliseState(saved);
    } catch (_) { storageReadable = false; return freshState(); }
  }

  function storageIsCurrent() {
    if (!storageReadable) {
      toast("Saved VET progress could not be read. Nothing has been overwritten. Recover the saved data before making changes.", "error");
      return false;
    }
    try {
      if (browserStorage().getItem(data.config.storageKey) !== loadedStorageRaw) {
        toast("VET progress changed in another tab. Keep any unsaved notes, then reload this page before saving.", "error");
        return false;
      }
      return true;
    } catch (_) {
      toast("This browser could not read saved VET progress. Nothing has been overwritten.", "error");
      return false;
    }
  }

  function saveState() {
    if (window.WWHS_TEAM_SESSION && !window.WWHS_TEAM_SESSION.allowWrite(data.config.storageKey, state)) { toast(window.WWHS_TEAM_SESSION.reason(), "error"); return false; }
    if (!storageIsCurrent()) return false;
    try {
      const previousRole = loadedStorageRaw === null ? "all" : JSON.parse(loadedStorageRaw).role;
      const nextRaw = JSON.stringify(state);
      browserStorage().setItem(data.config.storageKey, nextRaw);
      loadedStorageRaw = nextRaw;
      window.dispatchEvent(new CustomEvent("wwhs:records-updated", { detail: { wing: "vet" } }));
      if (previousRole !== state.role) window.dispatchEvent(new CustomEvent("wwhs:forecast-updated", { detail: { wing: "vet" } }));
      return true;
    }
    catch (_) { toast("This browser could not save the latest change. Export a backup before continuing.", "error"); return false; }
  }
  function slugStatus(label) {
    const value = String(label || "not started").toLowerCase().replace(/\s+/g, "-").replace("blocked", "waiting");
    return statusMeta[value] ? value : "not-started";
  }
  function esc(value) { return String(value ?? "").replace(/[&<>'"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[c])); }
  function safeUrl(value) {
    const url = String(value || "").trim();
    if (/^https:\/\//i.test(url) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//i.test(url)) return url;
    return "";
  }
  function longDate(value) { return value ? new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "long", year: "numeric" }).format(new Date(`${value}T12:00:00`)) : "No fixed date"; }
  function shortDate(value) { return value ? new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short" }).format(new Date(`${value}T12:00:00`)) : "Live source"; }
  function displayToday() { return new Intl.DateTimeFormat("en-AU", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(boardToday); }
  function daysUntil(value) { return value ? Math.round((new Date(`${value}T12:00:00`) - boardToday) / 86400000) : null; }
  function getRecord(id) { return state.records[id] || { status: "not-started", stepChecks: {}, history: [] }; }
  function hasRecord(task) { return Object.prototype.hasOwnProperty.call(state.records, task.id); }
  function getStatus(task) { return getRecord(task.id).status || "not-started"; }
  function requirementsNotice(task) {
    if (isNativeTaskComplete(task) || externalReview(task)) return '';
    const info = window.WWHS_TASK_REVIEW.requirementsInfo(task), year = is2027Task(task) ? 2027 : 2026;
    const tick = window.WWHS_TASK_REVIEW.read().records[`vet:${year}:${encodeURIComponent(task.id)}`];
    let previousDone = false;
    try {
      const inbox = JSON.parse(browserStorage().getItem(window.WWHS_TASK_REVIEW.INBOX_KEY) || 'null');
      previousDone = inbox?.items?.some(item => item.origin?.wing === 'vet' && item.origin.recordKey === task.id && ((item.status === 'done' && !window.WWHS_TASK_REVIEW.reviewMatches({requirementsKey:item.completedRequirementsKey}, info)) || item.requirementsReview === true));
    } catch (_) { /* The native saved record remains available if the task list is unreadable. */ }
    return getRecord(task.id).requirementsReview || (tick?.completed && !window.WWHS_TASK_REVIEW.reviewMatches(tick, info)) || previousDone
      ? 'Updated steps need review. Your earlier progress, notes and completion record are kept; check the new requirements before signing off again.' : '';
  }
  function isClosed(task) { return isNativeTaskComplete(task) || Boolean(externalReview(task)); }
  function isNativeTaskComplete(task) { return ["completed", "verified", "not-applicable"].includes(getStatus(task)); }
  function isTaskComplete(task) { return isNativeTaskComplete(task) || Boolean(externalReview(task)); }
  function strictReviewDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
    const date = new Date(`${value}T12:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : "";
  }
  function readReviewState() {
    let raw;
    try { raw = browserStorage().getItem(REVIEW_KEY); }
    catch (_) { reviewCache = { raw: undefined, readable: false, records: {} }; return reviewCache; }
    if (reviewCache.readable && raw === reviewCache.raw) return reviewCache;
    const records = {};
    try {
      const value = raw === null ? { version: 1, records: {} } : JSON.parse(raw);
      if (value?.version !== 1 || !value.records || typeof value.records !== "object" || Array.isArray(value.records)) throw new Error("Invalid review store");
      for (const [key, item] of Object.entries(value.records)) {
        if (/^vet:\d{4}:.+$/.test(key) && item && typeof item === "object" && !Array.isArray(item) && typeof item.completed === "boolean" && strictReviewDate(item.reviewedOn) && (item.completedEarly === undefined || typeof item.completedEarly === "boolean")) records[key] = { completed: item.completed, reviewedOn: item.reviewedOn, ...(typeof item.completedEarly === "boolean" ? { completedEarly: item.completedEarly } : {}) };
      }
    } catch (_) { /* Invalid review data cannot imply completion. Native progress stays separate. */ }
    reviewCache = { raw, readable: true, records };
    return reviewCache;
  }
  function externalReview(task, records = state.records) {
    if (!task || task.occurrenceTemplate || task.procedureOnly || ["completed","verified","not-applicable"].includes(records[task.id]?.status)) return null;
    const year = is2027Task(task) ? 2027 : 2026;
    const record = records[task.id] || {};
    const followDate = [strictReviewDate(record.reviewDate), strictReviewDate(record.escalationDate)].filter(Boolean).sort()[0];
    const scheduledDate = strictReviewDate(task.windowEnd) || strictReviewDate(task.dueDate) || strictReviewDate(task.windowStart);
    const taskDate = [followDate, scheduledDate].filter(Boolean).sort().at(-1);
    const info = window.WWHS_TASK_REVIEW.requirementsInfo(task);
    const review = window.WWHS_TASK_REVIEW.resolve(window.WWHS_TASK_REVIEW.read().records, 'vet', task.id, year, boardTodayIso, taskDate, info);
    if (review?.completedEarly) return review;
    if (year > Number(boardTodayIso.slice(0, 4))) return null;
    if (strictReviewDate(task.windowStart) > boardTodayIso || taskDate > boardTodayIso) return null;
    return review || window.WWHS_TASK_REVIEW.savedCompletion('vet', task.id, year, boardTodayIso, taskDate, info);
  }
  function externalReviewNote(task) {
    const review = externalReview(task);
    return window.WWHS_TASK_REVIEW.note(review);
  }
  function reviewNotes(task, record = getRecord(task.id)) {
    return [record.exceptionSummary || "", externalReviewNote(task)].filter(Boolean).join("\n\n");
  }
  function stripGeneratedReviewNote(value, note) {
    const text = String(value || "").trim();
    if (!note) return text;
    // Remove only the exact generated paragraph, once; edited wording is a user note.
    const index = text.lastIndexOf(note), before = text.slice(0, index), after = text.slice(index + note.length);
    if (index < 0 || (before && !before.endsWith("\n\n")) || (after && !after.startsWith("\n\n"))) return text;
    return (before ? before.slice(0, -2) + after : after.slice(2)).trim();
  }
  function taskFormReviewIsCurrent(form) {
    const snapshot = taskFormReviewSnapshot, current = readReviewState();
    if (snapshot?.taskId === form?.dataset.taskId && snapshot.readable && current.readable && snapshot.raw === current.raw && snapshot.note === externalReviewNote(taskById(snapshot.taskId))) return true;
    const error = form?.querySelector("#task-form-error");
    if (error) { error.textContent = "Review ticks changed or could not be read. Your draft is still here. Copy any unsaved notes, then close and reopen this task before saving."; error.hidden = false; }
    return false;
  }
  function rolesFor(task) { return Object.values(task.roles || {}).flat().join(" ").toLowerCase(); }
  function roleMatches(task) { return state.role === "all" || (roleMatchers[state.role] || []).some(term => rolesFor(task).includes(term)); }
  function assignedRole(task) { return state.assignments[task.id] || task.roles?.doer?.[0] || "Role to confirm"; }
  function accountableRole(task) { return task.roles?.accountable?.join(" / ") || "Accountable role to confirm"; }
  function verifierRole(task) { return task.roles?.verifier?.join(" / ") || "Verifier to confirm"; }
  function is2027Task(task) { return Boolean(task && (task.operatingYear === 2027 || /^2027-/.test(task.id || ""))); }
  function sourceFor(id, task) {
    if (is2027Task(task) && cycle2027.sourceFamilies?.[id]) return cycle2027.sourceFamilies[id];
    const original = data.sources.find(source => source.id === (sourceAliases[id] || id)) || null;
    const linked = window.WWHS_TASK_SOURCES?.source(sourceAliases[id] || id, original || {});
    return linked?.title ? linked : original;
  }
  function taskSourcePanel(task) {
    return window.WWHS_TASK_SOURCES?.panel('vet',task,(task.sourceIds || []).map(id=>({id,...sourceFor(id,task)}))) || '';
  }
  function taskSourceLabel(task) {
    const row=window.WWHS_TASK_SOURCES?.rowFor('vet',task);
    if (is2027Task(task)) return '2027 planning task';
    return row?.provenanceStatus==='specific-citation'?'Source-linked task':row?.provenanceStatus==='inferred-local-control'?'Local workboard control':'Source check needed';
  }
  function taskById(id) { return allTasks.find(task => task.id === id) || null; }
  function describeWorkTask(id) {
    const task = taskById(id);
    if (!task) return null;
    const record = getRecord(id), nativeStatus = getStatus(task), sourceStatus = externalReview(task) ? EXTERNAL_REVIEW_STATUS : nativeStatus;
    const nextStep = !isTaskComplete(task) && (task.actionSteps || []).find((_, index) => !record.stepChecks?.[index]);
    return {
      wing: "vet", taskId: task.id, recordKey: task.id, title: presentation(task).title,
      requirementsInfo: window.WWHS_TASK_REVIEW.requirementsInfo(task), requirementsReview: Boolean(requirementsNotice(task)),
      action: nextStep || task.doneWhen || task.title,
      notes: reviewNotes(task, record),
      dueDate: record.reviewDate || task.dueDate || task.windowEnd || null,
      waitingOn: record.waitingForRole || "",
      status: isTaskComplete(task) ? "done" : ["waiting", "exception"].includes(nativeStatus) ? "waiting" : "review",
      sourceStatus,
      taskHelp: {
        version: 1, wing: "vet", taskId: task.id, canonicalTaskId: task.canonicalTaskId || task.id,
        title: task.title, recordKey: task.id, cycle: is2027Task(task) ? "2027" : "2026",
        asOf: boardTodayIso, sourceAsAt: is2027Task(task) ? "2027 planning framework; current sources require checking" : register.asAt,
        sourceStatus, nextStep: nextStep || task.doneWhen || task.title, objective: task.doneWhen || task.title,
        steps: task.actionSteps || [],
        roles: Object.entries(task.roles || {}).map(([role, values]) => `${role}: ${values.join(" / ")}`),
        sources: (task.sourceIds || []).map(id => sourceFor(id, task)).filter(Boolean).map(source => `${source.title}${source.note ? " — " + source.note : ""}`),
        // Static source routes only. Private saved links and evidence references are never copied.
        links: [...(task.sourceIds || []).map(id => sourceFor(id, task)).filter(Boolean).map(source => ({ label: source.title, url: source.url })),
          ...(window.WWHS_TASK_SOURCES?.publicLinks('vet',task) || []),
          ...taskSystems(task).map(system => ({ label: system.label, url: system.url }))]
          .filter((link, index, links) => /^https:\/\//.test(link.url || "") && links.findIndex(other => other.url === link.url) === index).slice(0,20)
      },
      cycle: is2027Task(task) ? "2027" : "2026",
      route: "#task/" + encodeURIComponent(task.id)
    };
  }
  function trackTaskButton(task) {
    if (!task) return "";
    return `<button class="button secondary compact" type="button" data-action="track-work-task" data-task-id="${esc(task.id)}" aria-label="Add to my work: ${esc(presentation(task).title)}">Add to my work</button>`;
  }
  function forecastRoleMatches(task) {
    if (state.role === "all") return true;
    const assigned = state.assignments[task.id];
    if (!assigned) return roleMatches(task);
    const assignedKeys = { "Head Teacher VET": "htvet", "VET Coordinator": "coordinator", "VET Coordinator Assistant": "assistant", "Trainer/assessor": "trainer", "Principal or delegate": "principal", "Workplace learning coordinator": "workplace", "Authorised NESA staff": "nesa" };
    return assignedKeys[assigned] === state.role;
  }
  function getForecast({ refreshDate = true } = {}) {
    if (refreshDate) refreshBoardDate();
    const date = boardTodayIso, year = Number(date.slice(0, 4)), horizonDays = 21;
    const end = new Date(`${date}T12:00:00Z`); end.setUTCDate(end.getUTCDate() + horizonDays);
    const throughDate = end.toISOString().slice(0, 10);
    const sourceYear = year === 2026 || year === 2027 ? year : null;
    const roleLabels = { all: "All work", htvet: "Head Teacher VET", coordinator: "Coordinator", assistant: "Assistant", trainer: "Trainer / assessor", principal: "Principal / delegate", workplace: "Workplace learning", nesa: "NESA / data role" };
    const context = {
      wing: "vet", date, year, role: state.role, roleLabel: roleLabels[state.role] || "All work",
      sourceYear, sourceAsAt: year === 2026 ? register.asAt : null,
      sourceStateKey: data.config.storageKey, horizonDays, throughDate, simulation: false,
      mode: sourceYear ? "current" : "unavailable", title: "VET scheduled work",
      note: year === 2026
        ? `Tasks dated in the ${register.asAt} VET list, plus your saved follow-ups. Check the current source before acting. A blank status does not mean the work was missed. Tasks without dates are in Workflows.`
        : year === 2027
          ? "Your 2027 term and week plan, setup tasks and saved follow-ups. Confirm dates with NESA, the RTO and WWHS; planning dates are not official deadlines."
          : `No ${year} VET schedule is loaded. Only explicitly recorded follow-ups can be shown; older dates are not rolled into this year.`
    };
    try {
      if (!storageReadable || browserStorage().getItem(data.config.storageKey) !== loadedStorageRaw) {
        return { entries: [], context: { ...context, mode: "unavailable", note: "Saved VET progress is unreadable or changed in another tab. Reload or recover it before your task list can be prepared." } };
      }
    } catch (_) {
      return { entries: [], context: { ...context, mode: "unavailable", note: "Saved VET progress cannot be read. Existing work is untouched; your task list is unavailable." } };
    }
    const sourceTasks = year === 2027 ? [...cycleTasks, ...eventOccurrenceTasks] : year === 2026 ? tasks : [];
    const candidates = new Map(sourceTasks.map(task => [task.id, task]));
    allTasks.filter(hasRecord).forEach(task => { if (!is2027Task(task) || year >= 2027) candidates.set(task.id, task); });
    const gate = year === 2027 ? currentCycleGate() : null;
    const entries = [];
    for (const task of candidates.values()) {
      if (task.historyOnly || task.procedureOnly || isTaskComplete(task) || !forecastRoleMatches(task)) continue;
      const record = getRecord(task.id), saved = hasRecord(task), taskYear = is2027Task(task) ? 2027 : 2026;
      if (taskYear > year) continue;
      const sourceDate = taskYear === year ? safeIsoDate(task.dueDate || task.windowEnd) : "";
      const windowStart = taskYear === year ? safeIsoDate(task.windowStart) : "";
      const windowEnd = taskYear === year ? safeIsoDate(task.windowEnd) : "";
      const followDates = saved ? [safeIsoDate(record.reviewDate), safeIsoDate(record.escalationDate)].filter(Boolean).sort() : [];
      const followDate = followDates[0] || "";
      let kind, reason, scheduledDate = followDate || sourceDate || windowStart || null;
      if (followDate) {
        if (followDate > throughDate) continue;
        kind = "follow-up";
        reason = `${followDate <= date ? "Recorded follow-up is due" : "Recorded follow-up scheduled"} ${shortDate(followDate)}${record.waitingForRole ? ` · waiting for ${record.waitingForRole}` : ""}.`;
      } else if (sourceDate || windowStart) {
        if ((windowStart || sourceDate) > throughDate) continue;
        const elapsed = (sourceDate || windowEnd || windowStart) < date;
        kind = elapsed ? saved ? "overdue" : "source-check" : windowStart ? "window" : "due";
        reason = elapsed
          ? saved ? `The recorded source date ${shortDate(sourceDate || windowStart)} has passed and this browser still shows open progress. Check the official record.` : `Source date ${shortDate(sourceDate || windowStart)} has passed; its official status has not been confirmed here. Check the record before assuming work is outstanding.`
          : windowStart ? `Scheduled ${task.week ? `Term ${task.term} Week ${task.week}` : "planning"} window ${shortDate(windowStart)}${windowEnd ? `–${shortDate(windowEnd)}` : ""}. Confirm current sources before acting.` : `Source-dated reminder for ${shortDate(sourceDate)}. Confirm the current NESA/RTO or school date.`;
      } else if (saved && !["not-started"].includes(record.status)) {
        kind = "follow-up"; reason = "Open progress is already recorded here; confirm its next action and review date.";
      } else if (year === 2027 && task.gate === gate && isTaskReady(task) && earlier2027GatesComplete(task) && !task.week) {
        kind = "sequence"; reason = `Next setup task in stage ${gate}. Earlier required checks are complete. This task has no fixed deadline.`;
      } else continue;
      const dependency = dependencyState(task), previousGateOpen = is2027Task(task) && !earlier2027GatesComplete(task);
      const blocked = Boolean(dependency.open.length || dependency.hardOpen.length || dependency.missing.length || previousGateOpen);
      const blockerReason = dependency.missing.length ? "A required earlier task is missing from this plan."
        : dependency.hardOpen.length ? `Required earlier task not verified: ${dependency.hardOpen.map(item => item.title).join("; ")}`
          : previousGateOpen ? "An earlier setup stage still needs checking."
            : dependency.open.length ? `Earlier task not verified: ${dependency.open.map(item => item.title).join("; ")}` : "";
      const waiting = ["waiting", "exception"].includes(record.status) && (!followDate || followDate > date);
      const future = followDate ? followDate > date : windowStart ? windowStart > date : sourceDate ? sourceDate > date : false;
      const section = blocked || waiting ? "waiting" : future ? "upcoming" : "ready";
      const period = task.term ? `Term ${task.term}${task.week ? ` · Week ${task.week}` : ""} · ${taskYear}` : `${phaseMeta[task.phase]?.short || "Recorded follow-up"} · ${taskYear}`;
      entries.push({ ...describeWorkTask(task.id), dueDate: followDate || sourceDate || null,
        forecast: { section, kind, reason, scheduledDate, windowStart: windowStart || null, windowEnd: windowEnd || null, period, sourceStatus: getStatus(task), blocked, blockerReason, assignedRole: assignedRole(task), sourceAuthority: task.dueAuthority || "Current authorised source" }
      });
    }
    // A scheduled blocker should lead to the next useful source control, rather
    // than make staff search the entire register for the beginning of its chain.
    function nextPrerequisite(task, visited, otherOwners) {
      if (visited.has(task.id)) return null;
      visited.add(task.id);
      const required = [...new Set([...(task.dependencies || []), ...(task.hardDependencies || [])])].map(taskById).filter(Boolean);
      if (is2027Task(task) && !earlier2027GatesComplete(task)) {
        const firstGate = currentCycleGate();
        cycleTasks.filter(item => item.gate === firstGate && !isClosed(item)).sort((a, b) => (a.order ?? 9999) - (b.order ?? 9999)).forEach(item => { if (!required.some(existing => existing.id === item.id)) required.push(item); });
      }
      for (const prerequisite of required) {
        const prerequisiteYear = is2027Task(prerequisite) ? 2027 : 2026;
        if (visited.has(prerequisite.id) || isClosed(prerequisite) || prerequisiteYear !== year || prerequisite.historyOnly || prerequisite.procedureOnly || prerequisite.occurrenceTemplate) continue;
        if (prerequisite.phase === "event_driven" && !hasRecord(prerequisite)) continue;
        if (prerequisite.windowStart && prerequisite.windowStart > date) continue;
        if (isTaskReady(prerequisite) && earlier2027GatesComplete(prerequisite)) {
          if (isWaitingParked(prerequisite)) { otherOwners.add(getRecord(prerequisite.id).waitingForRole || assignedRole(prerequisite)); continue; }
          if (forecastRoleMatches(prerequisite)) return prerequisite;
          otherOwners.add(assignedRole(prerequisite));
        } else {
          const next = nextPrerequisite(prerequisite, visited, otherOwners);
          if (next) return next;
        }
      }
      return null;
    }
    for (const scheduled of [...entries]) {
      if (!scheduled.forecast.blocked) continue;
      const otherOwners = new Set(), prerequisite = nextPrerequisite(taskById(scheduled.taskId), new Set(), otherOwners);
      if (!prerequisite) {
        if (otherOwners.size) scheduled.forecast.blockerReason += ` Next prerequisite action belongs to ${[...otherOwners].join("; ")}.`;
        continue;
      }
      const existing = entries.find(entry => entry.taskId === prerequisite.id);
      if (existing?.forecast.kind === "prerequisite") {
        existing.forecast.prerequisiteFor.push(scheduled.taskId);
        continue;
      }
      const prerequisiteRecord = getRecord(prerequisite.id);
      const recordedDates = [safeIsoDate(prerequisiteRecord.reviewDate), safeIsoDate(prerequisiteRecord.escalationDate)].filter(Boolean).sort();
      const nativeDate = recordedDates[0] || safeIsoDate(prerequisite.dueDate) || null;
      const entry = { ...describeWorkTask(prerequisite.id), dueDate: nativeDate,
        forecast: {
          section: "ready", kind: "prerequisite", reason: `Needed before ${scheduled.title}. Check the current source and official status before repeating work; this planning step does not verify or unlock the dependent task.`,
          scheduledDate: nativeDate, windowStart: safeIsoDate(prerequisite.windowStart) || null, windowEnd: safeIsoDate(prerequisite.windowEnd) || null,
          period: prerequisite.term ? `Term ${prerequisite.term}${prerequisite.week ? ` · Week ${prerequisite.week}` : ""} · ${year}` : `${phaseMeta[prerequisite.phase]?.short || "Source control"} · ${year}`,
          sourceStatus: getStatus(prerequisite), blocked: false, blockerReason: "", assignedRole: assignedRole(prerequisite),
          sourceAuthority: prerequisite.dueAuthority || "Current authorised source", prerequisiteFor: [scheduled.taskId]
        }
      };
      if (existing) Object.assign(existing, entry); else entries.push(entry);
    }
    entries.sort((a, b) => Number(b.forecast.kind === "prerequisite") - Number(a.forecast.kind === "prerequisite") || Number(b.forecast.kind === "follow-up") - Number(a.forecast.kind === "follow-up") || String(a.forecast.scheduledDate || "9999").localeCompare(String(b.forecast.scheduledDate || "9999")) || a.title.localeCompare(b.title));
    return { entries, context };
  }
  function getTaskRegister() {
    // Read the complete definition set without creating reminders or saving a
    // route, occurrence or progress record. Templates are visible procedures.
    const forecast = getForecast({ refreshDate: false });
    // A later year can lack a published schedule while saved work is readable.
    let progressAvailable = false;
    try { progressAvailable = storageReadable && browserStorage().getItem(data.config.storageKey) === loadedStorageRaw; } catch {}
    const focused = new Map(forecast.entries.map(entry => [entry.taskId, entry.forecast]));
    const definitions = [...allTasks, ...eventTemplates];
    const coverageNotes = [
      `All ${tasks.length} actions in the ${register.asAt} reference register, ${cycleTasks.length} separate 2027 planning instances and ${eventTemplates.length} event procedures are available here, together with saved event occurrences. This is the loaded register, not certification that every current school requirement is covered.`,
      "The current task list is a focus view. Later dates, recurring duties and event-triggered work remain in this register even when they are outside its 21-day window.",
      "Ongoing and event tasks from 2026 do not create new reminders automatically. Open the task and set its next review date, or add it to your task list when needed.",
      "The 2027 weekly plan does not set official NESA, RTO or school deadlines. The 2027 NESA timetable, current RTO guidance and complete WWHS calendar still need confirmation.",
      "School-specific delivery, delegations, evidence destinations, reporting and placement dates need checking in the authorised systems. New source notices and events are not detected automatically.",
      "Coverage review added a separate historical 30 June 2026 Stage 6 VET entry cut-off check. Review its official recorded result; a missing local tick does not mean the deadline was missed. 2027 has its own separate control.",
      "The 2026 Principal HSC results certification handover is now a separate dated action. The equivalent 2027 certification action and date still need to be added when the current NESA source is confirmed; submitting VET estimates alone does not establish Principal certification."
    ];
    coverageNotes.push("This catalogue includes all VET roles. Your saved role filters the current task list, not this full register.");
    if (forecast.context.mode === "unavailable") coverageNotes.push(forecast.context.note);
    const items = definitions.map(task => {
      const clarity = presentation(task);
      const record = getRecord(task.id), focus = focused.get(task.id);
      const template = task.occurrenceTemplate === true;
      const procedureOnly = template || task.procedureOnly === true;
      const entryKind = procedureOnly ? "procedure" : task.occurrenceOf ? "event" : is2027Task(task) ? "scheduled" : "core";
      const year = is2027Task(task) ? "2027" : "2026";
      const start = safeIsoDate(task.windowStart), end = safeIsoDate(task.windowEnd), due = safeIsoDate(task.dueDate);
      const timing = String(task.timing || "").trim(), trigger = String(task.trigger || "").trim();
      const followDates = [safeIsoDate(record.reviewDate), safeIsoDate(record.escalationDate)].filter(Boolean).sort();
      const followDate = followDates[0] || "";
      const repeating = !template && (task.phase === "continuous" || /\bweekly\b|\bongoing\b|\beach term\b|\bevery term\b|\bannually\b|\bat least once per term\b/i.test(timing));
      let schedule;
      if (followDate) schedule = { kind: "date", label: `Recorded follow-up: ${shortDate(followDate)}${timing ? ` · ${timing}` : ""}`, startDate: followDate, endDate: followDate };
      else if (start || end) schedule = { kind: "window", label: `${year} planning window: ${timing || [start, end].filter(Boolean).join(" to ")}${due ? ` · source date ${shortDate(due)}` : ""}`, ...(start ? { startDate: start } : {}), ...(end || due ? { endDate: end || due } : {}) };
      else if (due) schedule = { kind: "date", label: `Source date: ${shortDate(due)}${timing ? ` · ${timing}` : ""}`, startDate: due, endDate: due };
      else if (repeating) schedule = { kind: "recurring", label: timing || trigger };
      else if (trigger || timing) schedule = { kind: "trigger", label: [timing, trigger && trigger !== timing ? `When: ${trigger}` : ""].filter(Boolean).join(" · ") };
      else schedule = { kind: "undated", label: "Timing or trigger needs confirmation" };
      const complete = !template && isTaskComplete(task), review = externalReview(task);
      const gaps = [];
      const updatedRequirements = requirementsNotice(task);
      if (updatedRequirements) gaps.push(updatedRequirements);
      if (schedule.kind === "undated") gaps.push("No date, review rule or trigger is recorded.");
      if (task.liveVerification?.required && !record.sourceChecked) gaps.push("Current source not confirmed in this browser.");
      if (!(task.sourceIds || []).length || (task.sourceIds || []).some(id => !sourceFor(id, task))) gaps.push("A source reference needs checking.");
      if (year === "2027" && (task.sourceIds || []).includes("NESA-TOA") && !record.sourceChecked) gaps.push("Confirm the exact 2027 NESA action and date; the planning window is not its deadline.");
      if (year === "2026" && ["t1-01-usi-verification", "t2-04-finalise-usi-exceptions"].includes(task.id)) gaps.push("Resolve the local USI procedure conflict against current RTO instructions.");
      if (year === "2026" && task.phase === "term_4") gaps.push("Current Term 4 RTO guidance and local dates need reconciliation.");
      let focusReason = focus?.reason || (complete ? "This task is marked complete in the VET workboard." : template ? "Use this procedure when needed. Start a new record each time." : task.historyOnly ? "Historical reference; excluded from current reminders." : task.procedureOnly ? "Procedure reference; excluded from current reminders." : year !== String(forecast.context.year) ? "From another year; available for planning or review." : schedule.kind === "recurring" ? "Ongoing duty: follow its timing instructions and save the next review date." : schedule.kind === "trigger" ? "Open when the stated situation arises. The app does not detect it automatically." : "Outside the current focus window or waiting for its recorded review date.");
      if (forecast.context.mode === "unavailable" && !complete && !template) focusReason = "The current task list is unavailable. You can still open every saved task.";
      return {
        id: task.id, recordKey: task.id, title: clarity.title, clarity, year,
        requirementsInfo: window.WWHS_TASK_REVIEW.requirementsInfo(task), requirementsReview: Boolean(updatedRequirements),
        route: "#task/" + encodeURIComponent(task.id),
        area: template ? "Event procedure" : task.term ? `Term ${task.term}` : phaseMeta[task.phase]?.short || "Annual setup",
        owner: assignedRole(task), status: template ? "Procedure - start when needed" : review ? "Task complete · reviewed" : statusMeta[getStatus(task)]?.label || "Not started", progressAvailable,
        complete, externallyReviewed: Boolean(review), reviewedOn: review?.reviewedOn || "", historyOnly: task.historyOnly === true, procedureOnly, entryKind,
        schedule, inFocus: focused.has(task.id), focusReason, sourceIds: [...(task.sourceIds || [])], gaps
      };
    });
    return { wing: "vet", carryForward: state.carryForward, currentYear: Number(localIsoDate(new Date()).slice(0, 4)), roleLabel: "All VET roles", sourceNote: `Saved 2026 reference: ${register.asAt}. Check the 2027 plan against current sources. Progress is saved in this browser.`, items, coverageNotes };
  }
  window.WWHS_WORKBOARD_ADAPTER = {
    wing: "vet",
    getEntries: () => allTasks.filter(hasRecord).map(task => describeWorkTask(task.id)),
    describeTask: describeWorkTask,
    describeRecord: describeWorkTask,
    getHelpContext: key => {
      refreshBoardDate();
      try { if (!storageReadable || browserStorage().getItem(data.config.storageKey) !== loadedStorageRaw) return null; } catch (_) { return null; }
      return describeWorkTask(key)?.taskHelp || null;
    },
    getForecast,
    getTaskRegister,
    carryControl,
    carryNotice: toast,
    saveCarryForward(targets) {
      if (!storageIsCurrent()) return false;
      loadedStorageRaw = window.WWHS_CARRY.write(data.config.storageKey, loadedStorageRaw, freshState, targets);
      if (Object.keys(targets).length) state.carryForward = targets;
      else delete state.carryForward;
      return true;
    },
    openTask: id => openTask(id)
  };
  function dependencyState(task) {
    if (task.dependencyMode === "follow-up") return { open: [], hardOpen: [], missing: [] };
    const hard = new Set(task.hardDependencies || []), open = [], hardOpen = [], missing = [];
    (task.dependencies || []).forEach(id => {
      const dependency = taskById(id);
      if (!dependency) { missing.push(id); if (hard.has(id)) hardOpen.push({ id, title: `Missing prerequisite: ${id}`, missing: true }); return; }
      if (!isClosed(dependency)) (hard.has(id) ? hardOpen : open).push(dependency);
    });
    (task.hardDependencies || []).filter(id => !(task.dependencies || []).includes(id)).forEach(id => {
      const dependency = taskById(id);
      if (!dependency) { missing.push(id); hardOpen.push({ id, title: `Missing prerequisite: ${id}`, missing: true }); }
      else if (!isClosed(dependency)) hardOpen.push(dependency);
    });
    return { open, hardOpen, missing };
  }
  function openDependencies(task) { const result = dependencyState(task); return [...result.hardOpen, ...result.open]; }
  function openDependenciesForCompletion(task) { return dependencyState(task); }
  function isTaskReady(task) { const result = dependencyState(task); return result.open.length === 0 && result.hardOpen.length === 0 && result.missing.length === 0; }
  function cycleDateState(task) {
    if (!is2027Task(task) || !task.windowStart) return "available";
    if (boardTodayIso < task.windowStart) return "future";
    if (task.windowEnd && boardTodayIso > task.windowEnd && !isClosed(task)) return "overdue";
    return "current";
  }
  function earlier2027GatesComplete(task) {
    if (!task.gate || task.lane === "interrupt") return true;
    return cycleTasks.filter(item => item.gate && item.gate < task.gate).every(isClosed);
  }
  function isCycleTaskReady(task) {
    return isTaskReady(task) && earlier2027GatesComplete(task) && cycleDateState(task) !== "future";
  }
  function isChaseDue(task) {
    const record = getRecord(task.id);
    return Boolean(record.reviewDate && record.reviewDate <= boardTodayIso && ["waiting", "exception", "in-progress"].includes(record.status));
  }
  function isEscalationDue(task) {
    const record = getRecord(task.id);
    return Boolean(record.escalationDate && record.escalationDate <= boardTodayIso && !isTaskComplete(task));
  }
  function isWaitingParked(task) {
    const record = getRecord(task.id);
    return record.status === "waiting" && record.reviewDate && record.reviewDate > boardTodayIso;
  }

  function taskSystems(task) {
    const ids = [];
    (task.systems || []).forEach(label => {
      const id = exactSystemIds[String(label).trim().toLowerCase()];
      if (id && !ids.includes(id)) ids.push(id);
    });
    (taskSystemFallbacks[task.id] || taskSystemFallbacks[task.canonicalTaskId] || []).forEach(id => { if (!ids.includes(id)) ids.push(id); });
    return ids.map(id => data.systems.find(system => system.id === id)).filter(Boolean);
  }
  function effectiveLink(system) { return safeUrl(state.links[system.id]) || safeUrl(system.url); }
  function guidanceTarget(item, task) {
    if (!item) return null;
    const source = item.sourceId ? sourceFor(item.sourceId, task) : null;
    const system = data.systems.find(entry => entry.id === item.systemId || (source?.url && entry.url === source.url));
    let localRoute = /^(?:#(?:(?:systems|issues|year)(?:\?year=202[67])?|vet-home|my-work|cycle-2027|task\/[a-z0-9-]+)|\.\/task-sources\/\?wing=vet)$/.test(item.route || "") ? item.route : "";
    if (task && /^#(?:systems|issues|year)$/.test(localRoute)) localRoute += `?year=${is2027Task(task) ? 2027 : 2026}`;
    const url = localRoute || (system ? effectiveLink(system) : safeUrl(source?.url));
    if (!url) return null;
    let label = item.label || source?.title || system?.label || "Open guidance";
    let hint = item.hint || "";
    const replacement = system && safeUrl(state.links[system.id]) && state.links[system.id] !== system.url;
    const search = /^https:\/\/drive\.google\.com\/drive\/search\?/i.test(url);
    if (search) {
      if (!/search|find in drive/i.test(label)) label = `Find in Drive: ${label}`;
      if (!hint) hint = source ? `Search the approved work area for “${source.title}”.` : "Opens a Drive search; choose the current approved work folder.";
    } else if (/^Search /i.test(label)) label = label.replace(/^Search /i, "Open ");
    if (replacement) hint = "Opens the approved replacement saved in this browser. Select the current source or record for this step.";
    if (!hint && source && system && source.title !== system.label) hint = `Open ${system.label}, then find “${source.title}”. Check the current version.`;
    return { url, label, hint, sourceId: item.sourceId || "", systemId: system?.id || "" };
  }
  function guidanceLinks(items, task, label = "Useful places for this step") {
    const seen = new Set();
    const notes = (items || []).filter(item => item.hint && !item.systemId && !item.sourceId && !item.route).map(item => `<p class="step-guidance-note">${esc(item.hint)}</p>`).join("");
    const links = (items || []).map(item => guidanceTarget(item, task)).filter(item => item && !seen.has(item.url) && seen.add(item.url));
    if (!links.length) return notes;
    return `${notes}<nav class="step-guidance" aria-label="${esc(label)}">${links.map(item => `<div><a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer" data-guidance-link><span>${esc(item.label)}</span><span aria-hidden="true"> ↗</span><span class="sr-only"> (opens in a new tab)</span></a>${item.hint ? `<small>${esc(item.hint)}</small>` : ""}</div>`).join("")}</nav>`;
  }
  function stepGuidance(task, index) {
    return guidanceLinks(window.VET_STEP_GUIDANCE?.forStep(task, task.actionSteps?.[index], index), task, `Useful places for step ${index + 1}`);
  }
  function sourceGuidance(source, task, sourceId = source?.id) {
    const system = data.systems.find(item => source?.url && item.url === source.url);
    return guidanceLinks([{ ...(sourceId ? {sourceId} : {systemId: system?.id}), label: source?.linkKind==='guide'?'Open Head Teacher reference guide':system ? `Open ${system.label}` : `Open ${source?.linkTitle || source?.title || "source"}`, hint:source?.accessNote || source?.locator || '' }], task, "Source access");
  }
  function gapGuidance(gap) {
    const destinations = {
      "gap-reference-guide-sharing": ["head-teacher-guide", "wwhs-drive"],
      "gap-term4": ["document-library", "vet-schools-hub"],
      "gap-delegation": ["wwhs-drive"],
      "gap-course-matrix": ["vet-schools-hub", "my-vet-workplace"],
      "gap-evidence-destinations": ["wwhs-drive", "document-library"],
      "gap-retention": ["document-library"],
      "gap-evet-sbat": ["evet-portal", "vet-schools-hub"],
      "gap-sharing": ["wwhs-drive"],
      "gap-cig-current": ["document-library", "vet-schools-hub"],
      "gap-2027-nesa-toa": ["nesa-toa", "schools-online"],
      "gap-2027-rto-guidance": ["document-library", "vet-schools-hub"],
      "gap-2027-wwhs-calendar": ["staff-calendar", "wwhs-drive"],
      "gap-2027-delegation": ["wwhs-drive"],
      "gap-2027-shared-state": ["wwhs-drive"],
      "gap-2027-staff-links": []
    };
    const links = (destinations[gap.id] || []).map(systemId => ({systemId}));
    if (gap.id === "gap-retention") links.push({sourceId: "DOE-FA387"});
    if (gap.id === "gap-2027-staff-links") links.push({route: "#systems", label: "Open the staff system directory"});
    return guidanceLinks(links, {operatingYear: gap.operatingYear}, "Places to resolve this gap");
  }
  function openSystem(id, trigger) {
    const system = data.systems.find(item => item.id === id);
    if (!system) return;
    const url = effectiveLink(system);
    if (url) { window.open(url, "_blank", "noopener,noreferrer"); return; }
    lastSettingsTrigger = trigger || null;
    openSettings();
    toast(`Add the approved ${system.label} link for this browser`);
  }
  function priorityTasks() { return register.currentPriorities.taskIds.map(taskById).filter(Boolean).filter(roleMatches).filter(task => !isTaskComplete(task)); }
  function guidedQueue() {
    const current = priorityTasks(), targetIds = new Set();
    function addTarget(task) {
      if (!task || targetIds.has(task.id)) return;
      targetIds.add(task.id);
      (task.dependencies || []).forEach(id => addTarget(taskById(id)));
    }
    current.forEach(addTarget);
    const ready = tasks.filter(task => roleMatches(task) && !isTaskComplete(task) && isTaskReady(task) && !isWaitingParked(task));
    const ranked = [...ready].sort((a, b) =>
      Number(getStatus(b) !== "not-started" && b.phase === "event_driven") - Number(getStatus(a) !== "not-started" && a.phase === "event_driven") ||
      Number(isEscalationDue(b)) - Number(isEscalationDue(a)) ||
      Number(isChaseDue(b)) - Number(isChaseDue(a)) ||
      Number(getStatus(b) !== "not-started") - Number(getStatus(a) !== "not-started") ||
      Number(targetIds.has(b.id)) - Number(targetIds.has(a.id)) ||
      Number(["term_3", "continuous"].includes(b.phase)) - Number(["term_3", "continuous"].includes(a.phase)) ||
      priorityRank(a.priority) - priorityRank(b.priority) ||
      String(a.dueDate || "9999").localeCompare(String(b.dueDate || "9999"))
    );
    const seen = new Set();
    return ranked.filter(task => task && !seen.has(task.id) && seen.add(task.id));
  }
  function reminderDate(task) { return task.dueDate || task.windowEnd || ""; }
  function historicalUnconfirmed(task) { return Boolean(reminderDate(task) && reminderDate(task) < boardTodayIso && !hasRecord(task)); }
  function priorityRank(value) { return ({ critical: 0, high: 1, medium: 2, low: 3 })[value] ?? 4; }

  function dueBadge(task) {
    if (getStatus(task) === "completed") return `<span class="badge local">Verification separate</span>`;
    if (!hasRecord(task) && (task.dueDate || task.windowEnd || "9999") < boardTodayIso) return `<span class="badge local">Date passed · status not confirmed</span>`;
    if (isEscalationDue(task)) return `<span class="badge overdue">Escalation due</span>`;
    if (isChaseDue(task)) return `<span class="badge overdue">Chase / review due</span>`;
    if (is2027Task(task)) {
      if (task.lane === "interrupt") return `<span class="badge overdue">Active interrupt</span>`;
      if (!task.week) return `<span class="badge local">2027 setup</span>`;
      const dateState = cycleDateState(task);
      if (dateState === "future") return `<span class="badge local">Opens ${esc(shortDate(task.windowStart))}</span>`;
      if (dateState === "overdue") return `<span class="badge overdue">T${esc(task.term)} W${esc(task.week)} overdue</span>`;
      return `<span class="badge due">T${esc(task.term)} W${esc(task.week)} current</span>`;
    }
    if (historicalUnconfirmed(task)) return `<span class="badge local">Confirm earlier milestone</span>`;
    if (!task.dueDate) return `<span class="badge local">${esc(task.timing)}</span>`;
    const days = daysUntil(task.dueDate);
    if (days < 0 && !isClosed(task)) return `<span class="badge overdue">Past due · ${esc(shortDate(task.dueDate))}</span>`;
    if (days === 0) return `<span class="badge overdue">Due today</span>`;
    if (days <= 21) return `<span class="badge due">Due ${esc(shortDate(task.dueDate))} · ${days} days</span>`;
    return `<span class="badge due">Due ${esc(shortDate(task.dueDate))}</span>`;
  }
  function applicabilityLabel(task) {
    const condition = task.applicability?.conditions || "Required when applicable";
    if (/optional/i.test(condition)) return "optional";
    if (/where|if |applicable|course specific|scheduled|proposed/i.test(condition)) return "if applicable";
    return "required";
  }
  function statusPill(task) { if (externalReview(task)) return `<span class="status-pill status-completed">Task complete · reviewed</span>`; if (!hasRecord(task)) return `<span class="status-pill status-neutral">Not reviewed here</span>`; const meta = statusMeta[getStatus(task)] || statusMeta["not-started"]; return `<span class="status-pill ${meta.className}">${esc(meta.label)}</span>`; }

  function completionBlockReason(task) {
    if (task.historyOnly || task.procedureOnly) return "This entry is read-only.";
    return "";
  }

  function carryControl(key) {
    const task = taskById(key);
    if (!window.WWHS_CARRY || !task || task.historyOnly || task.procedureOnly || isClosed(task)) return null;
    return window.WWHS_CARRY.control(key, is2027Task(task) ? 2027 : 2026, state.carryForward?.[key], presentation(task).title);
  }

  function taskCompletionActions(task) {
    if (externalReview(task)) return `<span class="task-complete-label">✓ Task complete · reviewed</span>`;
    if (!task || task.historyOnly || task.procedureOnly || ["verified", "not-applicable"].includes(getStatus(task))) return "";
    if (getStatus(task) === "completed") return `<span class="task-complete-label">✓ Task Complete</span>${completionUndo.get(task.id)?.after === getRecord(task.id) ? `<button class="button secondary compact" type="button" data-action="undo-complete-task" data-task-id="${esc(task.id)}" aria-label="Undo completion: ${esc(presentation(task).title)}">Undo</button>` : ""}`;
    const reason = completionBlockReason(task);
    return `${carryControl(task.id)?.outerHTML || ""}<button class="button compact complete-task-button" type="button" data-action="complete-task" data-task-id="${esc(task.id)}" aria-label="Task Complete: ${esc(presentation(task).title)}" title="${esc(reason || "Tick every action step and your source and result checks. Verification stays separate.")}" ${reason ? "disabled" : ""}>Task Complete</button>`;
  }

  function refreshTaskCompletion(task) {
    const expanded = [...route.querySelectorAll("details[open]")].map(panel => panel.querySelector("summary")?.textContent);
    render();
    route.querySelectorAll("details").forEach(panel => { if (expanded.includes(panel.querySelector("summary")?.textContent)) panel.open = true; });
    if (taskDialog.open && activeWorkflow) openWorkflow(activeWorkflow.id, activeWorkflow.context);
    const scope = taskDialog.open ? taskDialogContent : route;
    const id = CSS.escape(task.id);
    const replacement = scope.querySelector(`[data-action="undo-complete-task"][data-task-id="${id}"]`)
      || scope.querySelector(`[data-action="complete-task"][data-task-id="${id}"]`)
      || scope.querySelector(`[data-action="open-task"][data-task-id="${id}"]`);
    replacement?.focus();
  }

  function completeTask(id) {
    const task = taskById(id);
    if (!task || isTaskComplete(task)) return;
    const reason = completionBlockReason(task);
    if (reason) { toast(reason, "error"); return; }
    const before = state.records[id], previous = getRecord(id), now = new Date().toISOString();
    const after = {
      ...previous, status: "completed",
      requirements: window.WWHS_TASK_REVIEW.requirements(task), requirementsReview: false,
      stepChecks: Object.fromEntries((task.actionSteps || []).map((_, index) => [index, true])),
      sourceChecked: true, doneWhenConfirmed: true,
      sourceCheckedAt: previous.sourceCheckedAt || now,
      history: [...(previous.history || []), { when: now, action: "Task checklist completed" }].slice(-30)
    };
    state.records[id] = after;
    if (!saveState()) { if (before) state.records[id] = before; else delete state.records[id]; return; }
    completionUndo.set(id, { before, after });
    refreshTaskCompletion(task);
    toast("Task complete — checklist saved. Verification stays separate.");
  }

  function undoTaskCompletion(id) {
    const task = taskById(id), snapshot = completionUndo.get(id);
    if (!task || !snapshot || state.records[id] !== snapshot.after) return;
    if (snapshot.before) state.records[id] = snapshot.before; else delete state.records[id];
    if (!saveState()) { state.records[id] = snapshot.after; return; }
    completionUndo.delete(id);
    refreshTaskCompletion(task);
    toast("Completion undone — previous progress restored");
  }

  function completedTasksPanel() {
    const completed = allTasks.filter(task => roleMatches(task) && (getStatus(task) === "completed" || externalReview(task)));
    if (!completed.length) return "";
    return `<section class="completed-tasks-panel"><div class="section-heading"><div><h2>Completed tasks</h2><p>Completed checklists and work reviewed as completed outside this app. Official verification is recorded separately.</p></div></div><div class="task-list">${completed.map(task => taskCard(task, {compact: true})).join("")}</div></section>`;
  }

  function taskCard(task, options = {}) {
    const clarity = presentation(task);
    const compact = options.compact ? " is-compact" : "";
    const depState = dependencyState(task), dependencies = [...depState.hardOpen, ...depState.open], future = cycleDateState(task) === "future", earlierGate = is2027Task(task) && !earlier2027GatesComplete(task);
    const blocked = depState.missing.length > 0 || dependencies.length > 0 || future || earlierGate;
    const blockedLabel = depState.missing.length ? "Blocked · prerequisite configuration error" : dependencies.length ? `Blocked · ${dependencies.length} open` : earlierGate ? "Earlier gate open" : future ? `Opens ${shortDate(task.windowStart)}` : "";
    return `<article class="task-card priority-${esc(task.priority)}${compact}${blocked ? " is-blocked" : ""}"><div class="priority-rail" aria-hidden="true"></div><div class="task-main"><div class="task-meta"><span class="badge">${esc(applicabilityLabel(task))}</span>${dueBadge(task)}${blocked ? `<span class="badge blocked">${esc(blockedLabel)}</span>` : ""}${statusPill(task)}</div><h3>${esc(clarity.title)}</h3><p class="task-clarity-purpose">${esc(clarity.purpose)}</p><p class="task-clarity-meta"><span>${esc(task.timing)}</span><span>${esc(assignedRole(task))}</span></p></div><div class="task-card-actions">${taskCompletionActions(task)}${trackTaskButton(task)}<button class="task-action" type="button" data-action="open-task" data-task-id="${esc(task.id)}">${blocked ? future ? "View timing" : "View blockers" : !hasRecord(task) ? "Review task" : getStatus(task) === "not-started" ? "Start task" : "Open task"}</button></div></article>`;
  }

  function renderTitle() {
    route.innerHTML = `<section class="page dash-home dash-gateway">
      <header class="page-heading gateway-heading">
        <div><p class="eyebrow"><span aria-hidden="true"></span> YOUR WORK, WITH DIRECTION</p><h1>WWHS<br><span>TAS/VET HUB</span></h1></div>
        <p class="gateway-intro">A clear starting point for VET and faculty leadership. Choose VET or TAS to open your tasks and useful links.</p>
      </header>
      <nav class="dash-boards" aria-label="Choose a workboard">
        <a class="dash-board-card" href="#vet-home" aria-label="Enter the VET wing" aria-describedby="gateway-vet-description">
          <div class="gateway-art"><img src="assets/images/landing-vet-v1.webp" width="1536" height="1024" alt="" fetchpriority="high" decoding="async"><span class="gateway-wing-label"><span aria-hidden="true"></span> VET WING</span><span class="gateway-number" aria-hidden="true">01</span></div>
          <div class="gateway-card-body">
            <h2><span class="gateway-role">Vocational education &amp; training</span><span class="gateway-name">VET</span></h2>
            <p id="gateway-vet-description">Delivery, evidence, placement and compliance.</p>
            <div class="gateway-card-footer"><span class="dash-board-open">Enter the VET wing</span><span class="gateway-arrow" aria-hidden="true">↗</span></div>
          </div>
        </a>
        <a class="dash-board-card dash-board-tas" href="head-teacher-tas/#home" aria-label="Enter the Head Teacher TAS wing" aria-describedby="gateway-tas-description">
          <div class="gateway-art"><img src="assets/images/landing-tas-v1.webp" width="1536" height="1024" alt="" decoding="async"><span class="gateway-wing-label"><span aria-hidden="true"></span> TAS WING</span><span class="gateway-number" aria-hidden="true">02</span></div>
          <div class="gateway-card-body">
            <h2><span class="gateway-role">Head Teacher</span><span class="gateway-name">TAS</span></h2>
            <p id="gateway-tas-description">Teaching, people and faculty operations.</p>
            <div class="gateway-card-footer"><span class="dash-board-open">Enter the TAS wing</span><span class="gateway-arrow" aria-hidden="true">↗</span></div>
          </div>
        </a>
      </nav>
      <footer class="gateway-foot"><p><span class="gateway-connection" aria-hidden="true"><i></i><i></i></span>Separate workboards. A connected approach.</p><p>Everyday systems <span aria-hidden="true">/</span> Work priorities <span aria-hidden="true">/</span> AI Admin</p></footer>
    </section>`;
  }

  function renderVetHome() {
    const areas = [
      ["today", "VET Today", "Saved follow-ups and upcoming dates to check."],
      ["cycle-2027", "Annual VET cycle", "Plan the year and work through each term."],
      ["workflows", "VET workflows", "Ongoing work, placement and tasks to use when needed."],
      ["systems", "VET systems & documents", "RTO sources, evidence systems and task guidance."],
      ["issues", "Issues & handover", "Source gaps, exceptions and work to carry forward."],
      ["ai-admin", "VET AI Admin", "Prepare a brief for routine VET administration."]
    ];
    route.innerHTML = `<section class="page dash-vet-home"><header class="page-heading"><div><p class="eyebrow">YOUR WORK PATHWAYS</p><h1>VET dashboard</h1><p>Move straight into the part of the job you need.</p></div></header><nav class="dash-workareas" aria-label="VET work areas">${areas.map(([href,title,description])=>`<a class="dash-workarea" data-area="${href}" href="#${href}"><span class="dash-workarea-icon">${window.WWHS_DASHBOARD?.icon?.(href) || ""}</span><span class="dash-workarea-copy"><strong>${title}</strong><span>${description}</span></span><span class="dash-workarea-arrow" aria-hidden="true">→</span></a>`).join("")}</nav><p class="dash-note">VET progress is saved in this browser. Official records remain in the linked school and RTO systems.</p></section>`;
  }

  function renderWelcome() {
    route.innerHTML = `<section class="page welcome-page"><div class="welcome-card"><div class="welcome-copy"><p class="eyebrow">Welcome to the 2026 workboard</p><h1>Start with one thing.</h1><p class="welcome-lead">VET is complex. Your first screen does not need to be. Choose the pace that suits you today—both views use the same yearly plan.</p><div class="welcome-choices"><button class="choice-card is-recommended" type="button" data-action="choose-experience" data-experience="guided"><span class="choice-kicker">New or returning to the role</span><strong>Guide me one step at a time</strong><small>See one next action, a short explanation and what comes after it.</small></button><button class="choice-card" type="button" data-action="choose-experience" data-experience="full"><span class="choice-kicker">Experienced coordinator or assistant</span><strong>Open the fast workboard</strong><small>See upcoming tasks, ongoing work and anything holding them up.</small></button></div><p class="welcome-note">Change pace at any time. The official system remains the record; this workboard tells you what to do next.</p></div><aside class="toe-dip" aria-label="How the guided start works"><p class="eyebrow">A gentle first run</p><ol><li><span>1</span><div><strong>See the next action</strong><small>Plain language, owner and timing.</small></div></li><li><span>2</span><div><strong>Follow short steps</strong><small>Open the correct authorised system.</small></div></li><li><span>3</span><div><strong>Record a safe reference</strong><small>Then the next action appears.</small></div></li></ol></aside></div></section>`;
  }

  function renderGuidedToday() {
    const ordered = guidedQueue();
    const current = ordered[0];
    const upcoming = ordered.slice(1, 3);
    const earlierCount = tasks.filter(task => roleMatches(task) && historicalUnconfirmed(task) && !isTaskComplete(task)).length;
    route.innerHTML = `<section class="page"><header class="page-heading calm-heading"><div><p class="eyebrow">${esc(data.config.currentTerm)} · ${esc(data.config.currentWeek)}</p><h1>Your next step</h1><p>Do this one action first. The rest of the workboard will wait.</p></div><button class="button quiet compact" type="button" data-action="choose-experience" data-experience="full">Explore the full workboard</button></header><aside class="privacy-line"><strong>Keep personal information out of this workboard.</strong> Complete the real action and keep its evidence in the authorised system.</aside>${earlierCount ? `<details class="prior-status-note"><summary>Earlier-year status has not been imported</summary><p>This new workboard does not assume those actions were missed. Confirm them in the official systems as they enter the guided queue.</p></details>` : ""}${current ? focusTask(current) : `<div class="empty-state"><h2>Every applicable action in this view is closed.</h2><p>Use the full workboard to review exceptions, future work or source changes.</p><button class="button" type="button" data-action="choose-experience" data-experience="full">Explore the full workboard</button></div>`}${upcoming.length ? `<section class="coming-next"><div class="section-heading"><div><h2>Coming next</h2><p>A preview only—nothing else to act on yet.</p></div></div>${upcoming.map((task, index) => `<div class="next-row"><span>0${index + 2}</span><div><strong>${esc(presentation(task).title)}</strong><small>${esc(task.timing)}</small></div></div>`).join("")}</section>` : ""}<button class="guidance-footer" type="button" data-action="choose-experience" data-experience="full"><span>Already know the role?</span><strong>Switch to the fast workboard →</strong></button></section>`;
  }
  function focusTask(task) {
    const clarity = presentation(task);
    return `<section class="focus-task"><div class="focus-top"><span class="focus-number">01</span><div><span class="badge">${esc(applicabilityLabel(task))}</span>${dueBadge(task)}</div></div><h2>${esc(clarity.title)}</h2><p class="task-clarity-purpose">${esc(clarity.purpose)}</p><p class="task-clarity-meta"><span>${esc(task.timing)}</span><span>${esc(assignedRole(task))}</span></p><div class="task-card-actions">${taskCompletionActions(task)}${trackTaskButton(task)}<button class="button secondary focus-button" type="button" data-action="open-task" data-task-id="${esc(task.id)}">Show me this task</button></div></section>`;
  }

  function renderFullToday() {
    const active = priorityTasks();
    const visible = active.slice(0, 4), more = active.slice(4);
    const dueSoon = tasks.filter(task => roleMatches(task) && task.dueDate && daysUntil(task.dueDate) >= 0 && daysUntil(task.dueDate) <= 21 && !isTaskComplete(task)).length;
    const waiting = tasks.filter(task => roleMatches(task) && ["waiting", "exception"].includes(getStatus(task))).length;
    const unresolvedGaps = data.knownGaps.filter(gap => (!gap.operatingYear || gap.operatingYear === 2026) && getGapRecord(gap.id).status !== "resolved").length;
    const configured = data.systems.filter(system => effectiveLink(system)).length;
    route.innerHTML = `<section class="page"><header class="page-heading"><div><p class="eyebrow">${esc(data.config.currentTerm)} · ${esc(data.config.currentWeek)}</p><h1>What needs doing now?</h1><p>Priority work from the saved 2026 reference. Open guidance when you need it.</p></div><div class="date-block"><strong>${esc(displayToday())}</strong><span>2026 source snapshot</span></div></header><div class="mode-strip"><span><strong>Fast workboard</strong> · guidance is ${state.guidance ? "available" : "hidden"}</span><button type="button" class="text-button" data-action="choose-experience" data-experience="guided">Use one-step view</button></div><aside class="notice compact-notice"><span class="notice-icon" aria-hidden="true">!</span><div><strong>Official systems remain the record</strong><p>Record only a privacy-safe reference here—never learner, assessment, health, placement, incident, password or credential data.</p></div></aside><div class="stats" aria-label="Work summary"><div class="stat is-urgent"><span>Active now</span><strong>${active.length}</strong><small>priority tasks</small></div><div class="stat is-next"><span>Next 21 days</span><strong>${dueSoon}</strong><small>dated milestones</small></div><div class="stat"><span>Waiting / exception</span><strong>${waiting}</strong><small>assigned follow-up</small></div><div class="stat"><span>Authority gaps</span><strong>${unresolvedGaps}</strong><small>${configured}/${data.systems.length} links ready</small></div></div><div class="section-heading"><div><h2>Do now</h2><p>Current priorities for Wednesday 26 August 2026.</p></div><button class="text-button" type="button" data-action="print">Print current view</button></div><div class="task-list">${visible.map(task => taskCard(task)).join("")}</div>${more.length ? `<details class="more-tasks"><summary>${more.length} other active task${more.length === 1 ? "" : "s"}</summary><div class="task-list">${more.map(task => taskCard(task, { compact: true })).join("")}</div></details>` : ""}<div class="split-grid dashboard-lower">${weeklyPanel()}${quickSystemsPanel()}</div>${changePanel()}</section>`;
  }
  function weeklyPanel() {
    const items = [["c-01-rto-updates", "Review current RTO Updates and Hub To Do"], ["c-02-team-meetings", "Review team actions and follow-up"], ["e-06-discrepancy-corrective-action", "Review exceptions and changed-source actions"]];
    return `<section class="panel"><div class="section-heading"><div><h2>Weekly checks</h2><p>Open the action or complete its checklist here.</p></div></div><div class="weekly-list">${items.map(([id, label]) => `<div class="weekly-task-row"><button class="weekly-item" type="button" data-action="open-task" data-task-id="${id}"><span>${esc(label)}</span><strong>Open</strong></button><div class="task-card-actions">${taskCompletionActions(taskById(id))}${trackTaskButton(taskById(id))}</div></div>`).join("")}</div></section>`;
  }
  function quickSystemsPanel() {
    const ids = ["vet-schools-hub", "document-library", "evidence-central", "schools-online", "nesa-toa", "wwhs-drive"];
    return `<section class="panel"><div class="section-heading"><div><h2>Quick systems</h2><p>Your saved links stay in this browser.</p></div><button class="text-button" type="button" data-action="open-settings">Set links</button></div><div class="system-grid">${ids.map(id => data.systems.find(system => system.id === id)).filter(Boolean).map(systemButton).join("")}</div></section>`;
  }
  function systemButton(system) {
    const url = effectiveLink(system);
    return url ? `<a class="system-link" href="${esc(url)}" target="_blank" rel="noopener"><span>${esc(system.label)}</span><span aria-hidden="true">↗</span></a>` : `<button class="system-link is-unset" type="button" data-action="open-settings"><span>${esc(system.label)}</span><span>Set link</span></button>`;
  }
  function changePanel() { return `<section class="change-panel"><div><p class="eyebrow">Source watch</p><h2>A source date changed</h2><p>The current NESA workbook moved the 2026 school-delivered VET USI due date to <strong>2 April</strong>. The older WWHS copy still shows 27 February and should not control future action.</p></div><a href="#issues" class="button secondary">See changes and gaps</a></section>`; }
  function renderToday() {
    const saved = allTasks.filter(task => roleMatches(task) && hasRecord(task) && !isTaskComplete(task));
    saved.sort((a,b) => Number(isEscalationDue(b)) - Number(isEscalationDue(a)) || Number(isChaseDue(b)) - Number(isChaseDue(a)) || String(getRecord(a.id).reviewDate || a.dueDate || "9999").localeCompare(String(getRecord(b.id).reviewDate || b.dueDate || "9999")));
    const currentYearTasks = boardToday.getFullYear() === 2027 ? cycleTasks : boardToday.getFullYear() === 2026 ? tasks : [];
    const dated = currentYearTasks.filter(task => roleMatches(task) && !isTaskComplete(task) && reminderDate(task) && daysUntil(reminderDate(task)) >= 0 && daysUntil(reminderDate(task)) <= 21).sort((a,b) => reminderDate(a).localeCompare(reminderDate(b)));
    const unreviewed = currentYearTasks.filter(task => roleMatches(task) && historicalUnconfirmed(task));
    route.innerHTML = `<section class="page"><header class="page-heading"><div><p class="eyebrow">${esc(displayToday())}</p><h1>VET Today</h1><p>Follow up the work you have recorded and check upcoming dates in the live source.</p></div><a class="button secondary" href="#cycle-2027">Open the 2027 plan</a></header><div class="section-heading"><div><h2>Recorded follow-ups</h2><p>Only tasks with a saved status in this browser appear here.</p></div></div><div class="task-list">${saved.length ? saved.slice(0,6).map(task => taskCard(task,{compact:true})).join("") : '<p class="dash-note">No open follow-ups recorded here. Your everyday links are ready to use.</p>'}</div>${saved.length > 6 ? '<details class="dash-review"><summary>Show all '+saved.length+' recorded follow-ups</summary><div class="task-list">'+saved.slice(6).map(task => taskCard(task,{compact:true})).join('')+'</div></details>' : ''}<section class="dash-review"><h2>Dates to check · next 21 days</h2><p>These reminders use the workboard’s dated source material. Check the current school calendar and NESA/RTO source before acting.</p><div class="task-list">${dated.length ? dated.map(task=>taskCard(task,{compact:true})).join("") : '<p>No dated reminders in this window. Check the live calendar for additions or changes.</p>'}</div><a href="https://www.nsw.gov.au/education-and-training/nesa/key-dates/timetable-of-actions" target="_blank" rel="noopener noreferrer">Open NESA live dates ↗</a></section>${unreviewed.length ? '<details class="dash-review"><summary>Review earlier dates · '+unreviewed.length+' statuses not confirmed</summary><p>These dates have passed, but no status has been recorded here. Check the official record and save the applicable status; the dashboard does not assume the work was missed.</p><div class="task-list">'+unreviewed.map(task=>taskCard(task,{compact:true})).join('')+'</div></details>' : ''}<div class="dash-workareas"><a class="dash-workarea" href="#workflows"><strong>Ongoing work &amp; tasks for when needed →</strong><span>Open a workflow when it is needed.</span></a><a class="dash-workarea" href="#reference"><strong>2026 reference snapshot →</strong><span>The saved August reference and guided introduction.</span></a><a class="dash-workarea" href="#vet-home"><strong>VET dashboard →</strong><span>Return to your VET systems and work areas.</span></a></div></section>`;
  }

  function cycleReadyQueue() {
    return [...eventOccurrenceTasks, ...cycleTasks]
      .filter(task => roleMatches(task) && !isTaskComplete(task) && isCycleTaskReady(task) && !isWaitingParked(task))
      .sort((a, b) =>
        Number(b.lane === "interrupt") - Number(a.lane === "interrupt") ||
        Number(isEscalationDue(b)) - Number(isEscalationDue(a)) ||
        Number(isChaseDue(b)) - Number(isChaseDue(a)) ||
        Number(getStatus(b) !== "not-started") - Number(getStatus(a) !== "not-started") ||
        Number(a.order || 9999) - Number(b.order || 9999)
      );
  }
  function cycleGateState(gate) {
    const gateTasks = cycleTasks.filter(task => task.gate === gate);
    const closed = gateTasks.filter(isClosed).length;
    const ready = gateTasks.some(task => !isClosed(task) && isCycleTaskReady(task) && !isWaitingParked(task));
    return { total: gateTasks.length, closed, complete: gateTasks.length > 0 && closed === gateTasks.length, ready };
  }
  function currentCycleGate(term = null) {
    const gates = cycle2027.gates.filter(item => !term || item.term === term);
    for (const gate of gates) if (!cycleGateState(gate.number).complete) return gate.number;
    return gates.at(-1)?.number || 1;
  }
  function selectedTerm() { return cycle2027.terms.find(term => term.number === state.selected2027Term) || cycle2027.terms[0]; }
  function cycleWeekState(termNumber, number) {
    const weekTasks = cycleTasks.filter(task => task.term === termNumber && task.week === number);
    const closed = weekTasks.filter(isClosed).length;
    if (weekTasks.length && closed === weekTasks.length) return { key: "complete", label: "complete", closed, total: weekTasks.length };
    const week = cycle2027.terms.find(term => term.number === termNumber)?.weeks[number - 1];
    if (week && boardTodayIso < week.start) return { key: "upcoming", label: `opens ${shortDate(week.start)}`, closed, total: weekTasks.length };
    if (week && boardTodayIso > week.end) return { key: "overdue", label: "overdue", closed, total: weekTasks.length };
    if (weekTasks.some(task => !isClosed(task) && isCycleTaskReady(task) && !isWaitingParked(task))) return { key: "ready", label: "current", closed, total: weekTasks.length };
    return { key: "locked", label: "locked", closed, total: weekTasks.length };
  }
  function weekRange(week) { return `${shortDate(week.start)}–${shortDate(week.end)}`; }
  function cycleTermStrip() {
    return `<nav class="cycle-term-strip" aria-label="2027 school terms">${cycle2027.terms.map(term => { const scoped = cycleTasks.filter(task => task.term === term.number || (term.number === 1 && !task.term)), closed = scoped.filter(isClosed).length, selected = state.selected2027Term === term.number; return `<button type="button" class="cycle-term ${selected ? "is-selected" : ""}" data-action="select-cycle-term" data-term="${term.number}" aria-pressed="${selected}"><strong>${esc(term.label)}</strong><small>${closed}/${scoped.length} closed · ${esc(weekRange({ start: term.studentStart, end: term.end }))}</small></button>`; }).join("")}</nav>`;
  }
  function cycleWeekStrip() {
    const term = selectedTerm(), setup = term.number === 1 ? `<button type="button" class="term-week setup-week ${state.selected2027Week === 0 ? "is-selected" : ""}" data-action="select-cycle-week" data-week="0" aria-pressed="${state.selected2027Week === 0}"><strong>Setup</strong><small>Stages 1–2</small></button>` : "";
    return `<nav class="term-week-strip" aria-label="2027 ${esc(term.label)} weeks">${setup}${term.weeks.map(week => { const result = cycleWeekState(term.number, week.number), selected = state.selected2027Week === week.number; return `<button type="button" class="term-week state-${result.key} ${selected ? "is-selected" : ""}" data-action="select-cycle-week" data-week="${week.number}" aria-pressed="${selected}" aria-label="${esc(term.label)} Week ${week.number}, ${result.label}, ${result.closed} of ${result.total} checks verified"><strong>W${week.number}</strong><small>${esc(result.label)}</small></button>`; }).join("")}</nav>`;
  }
  function cycleGateStrip() {
    const gates = cycle2027.gates.filter(item => item.term === state.selected2027Term);
    return `<div class="term-gates" aria-label="2027 ${esc(selectedTerm().label)} stages">${gates.map(gate => { const result = cycleGateState(gate.number), stateLabel = result.complete ? "complete" : result.ready ? "open" : "locked"; return `<div class="term-gate state-${stateLabel}"><span>${gate.number}</span><div><strong>${esc(gate.label)}</strong><small>${result.closed}/${result.total} · ${stateLabel}</small></div></div>`; }).join("")}</div>`;
  }
  function cycleFocusTask(task) {
    if (!task) {
      const nextOpening = cycleTasks.filter(item => roleMatches(item) && !isTaskComplete(item) && isTaskReady(item) && earlier2027GatesComplete(item) && cycleDateState(item) === "future").sort((a, b) => String(a.windowStart).localeCompare(String(b.windowStart)))[0];
      return `<div class="empty-state"><h2>No action is open for this role right now.</h2><p>${nextOpening ? `The next task with its earlier checks complete opens ${esc(shortDate(nextOpening.windowStart))}.` : "Review the blockers below or switch to All work."} A blocked or future action will not be presented as your next step.</p></div>`;
    }
    const clarity = presentation(task);
    const positionLabel = task.lane === "interrupt" ? "When needed" : task.week ? `Term ${esc(task.term)} · Week ${esc(task.week)}` : `Setup stage ${esc(task.gate)}`;
    return `<section class="focus-task term-focus"><div class="focus-top"><span class="focus-number">01</span><div><span class="badge">${positionLabel}</span>${isEscalationDue(task) ? `<span class="badge overdue">Escalation due</span>` : isChaseDue(task) ? `<span class="badge overdue">Chase due</span>` : task.lane === "interrupt" ? `<span class="badge overdue">Respond now</span>` : `<span class="badge due">Ready now</span>`}</div></div><h2>${esc(clarity.title)}</h2><p class="task-clarity-purpose">${esc(clarity.purpose)}</p><p class="task-clarity-meta"><span>${esc(task.timing)}</span><span>${esc(assignedRole(task))}</span></p><div class="task-card-actions">${taskCompletionActions(task)}${trackTaskButton(task)}<button class="button secondary focus-button" type="button" data-action="open-task" data-task-id="${esc(task.id)}">Open this task</button></div></section>`;
  }
  function cycleBlockers() {
    const gate = currentCycleGate();
    const blocked = cycleTasks.filter(task => task.gate === gate && !isClosed(task) && (!isCycleTaskReady(task) || isWaitingParked(task) || getStatus(task) === "completed")).sort((a, b) => a.order - b.order).slice(0, 4);
    if (!blocked.length) return "";
    return `<section class="term-blockers"><div class="section-heading"><div><h2>Complete these first</h2><p>Visible for planning—these are not ready to act on yet.</p></div></div>${blocked.map(task => { const dependencies = openDependencies(task), record = getRecord(task.id); const reason = getStatus(task) === "completed" ? "Task checklist complete · awaiting verification" : isWaitingParked(task) ? `Waiting for ${record.waitingForRole || "the recorded role/system"}; chase ${shortDate(record.reviewDate)}` : dependencies.length ? `Waiting for ${dependencies.map(item => presentation(item).title).join(" · ")}` : cycleDateState(task) === "future" ? `Opens ${shortDate(task.windowStart)}` : "An earlier stage must be completed first"; return `<article><div><strong>${esc(presentation(task).title)}</strong><small>${esc(reason)}</small></div><button class="text-button" type="button" data-action="open-task" data-task-id="${esc(task.id)}">View related tasks</button></article>`; }).join("")}</section>`;
  }
  function cycleBoundaryNotice() {
    return `<aside class="term-boundary"><div><strong>${esc(cycle2027.state)}</strong><p>${esc(cycle2027.sharedState.message)}</p></div><span>Keep evidence in official systems</span></aside>`;
  }
  function cycleSourcePanel() {
    return `<details class="term-source-status"><summary>2027 sources · check before starting</summary><div><p>${esc(cycle2027.calendar.basis)}</p><ul>${cycle2027.sourceWarnings.map(warning => `<li>${esc(warning)}</li>`).join("")}</ul>${guidanceLinks([{systemId:"nesa-toa",label:"Open current NESA dates"},{systemId:"document-library",label:"Open current RTO guides",hint:"After staff sign-in, choose the current term guide and check later notices."},{systemId:"staff-calendar",label:"Open school staff calendar"}], {operatingYear:2027}, "2027 sources to check")}<a href="${esc(cycle2027.calendar.sourceUrl)}" target="_blank" rel="noopener">Open published NSW 2027 term dates ↗</a></div></details>`;
  }
  function cycleInterruptPanel() {
    const workflows = cycle2027.interruptWorkflows.map(id => data.workflows.find(item => item.id === id)).filter(Boolean);
    return `<section class="term-interrupt"><div><p class="eyebrow">Urgent or unexpected work</p><h2>Something changed?</h2><p>Safety, privacy, staffing, delivery, enrolment and handover changes do not wait for the normal sequence.</p></div><div>${workflows.map(workflow => `<button type="button" class="button secondary" data-action="open-workflow" data-workflow-id="${esc(workflow.id)}" data-cycle-context="2027-cycle">${esc(workflow.title)}</button>`).join("")}</div></section>`;
  }
  function renderCycleGuided() {
    const ready = cycleReadyQueue(), current = ready[0], upcoming = ready.slice(1, 3), gate = currentCycleGate(), gateState = cycleGateState(gate);
    const focusTerm = current?.term || cycle2027.gates.find(item => item.number === gate)?.term || 1;
    if (state.selected2027Term !== focusTerm) { state.selected2027Term = focusTerm; state.selected2027Week = focusTerm === 1 ? 0 : 1; saveState(); }
    route.innerHTML = `<section class="page term-one-page cycle-2027-page"><header class="page-heading calm-heading"><div><p class="eyebrow">2027 PLAN · FOUR TERMS</p><h1>Your next task</h1><p>Stage ${gate} of ${cycle2027.gates.length} · ${gateState.closed} of ${gateState.total} checks verified.</p></div><button class="button quiet compact" type="button" data-action="set-cycle-mode" data-mode="full">Switch to fast term view</button></header>${cycleBoundaryNotice()}${cycleSourcePanel()}${cycleTermStrip()}${cycleFocusTask(current)}${cycleBlockers()}${upcoming.length ? `<section class="coming-next"><div class="section-heading"><div><h2>Also ready</h2><p>Preview the tasks that follow your next action.</p></div></div>${upcoming.map((task, index) => `<div class="next-row"><span>0${index + 2}</span><div><strong>${esc(presentation(task).title)}</strong><small>${esc(task.timing)}</small></div></div>`).join("")}</section>` : ""}${cycleInterruptPanel()}</section>`;
  }
  function renderCycleFull() {
    const term = selectedTerm(), termTasks = cycleTasks.filter(task => task.term === term.number || (term.number === 1 && !task.term));
    const ready = cycleReadyQueue(), waiting = termTasks.filter(task => ["waiting", "exception"].includes(getStatus(task))).length, closed = termTasks.filter(isClosed).length;
    const selectedTasks = termTasks.filter(task => state.selected2027Week === 0 ? !task.week : task.week === state.selected2027Week).filter(roleMatches).sort((a, b) => a.order - b.order);
    const week = term.weeks[state.selected2027Week - 1], selectedLabel = state.selected2027Week === 0 ? "2027 setup" : `${term.label} Week ${state.selected2027Week} · ${week?.theme || "current week"}`;
    const selectedReady = ready.find(task => (task.term === term.number || (term.number === 1 && !task.term)) && (state.selected2027Week === 0 ? !task.week : task.week === state.selected2027Week));
    route.innerHTML = `<section class="page term-one-page cycle-2027-page"><header class="page-heading"><div><p class="eyebrow">RUN 2027 · ${esc(term.label.toUpperCase())} · ${term.weeks.length} WEEKS</p><h1>2027 year plan</h1><p>Work through each term in order. Weekly tasks have their own records, and urgent work is available when needed.</p></div><button class="button quiet compact" type="button" data-action="set-cycle-mode" data-mode="guided">Use one-step view</button></header>${cycleBoundaryNotice()}${cycleTermStrip()}<div class="stats term-stats" aria-label="2027 ${esc(term.label)} summary"><div class="stat is-urgent"><span>Ready now</span><strong>${ready.filter(task => task.term === term.number || (term.number === 1 && !task.term)).length}</strong><small>earlier checks complete</small></div><div class="stat"><span>Complete / N/A</span><strong>${closed}/${termTasks.length}</strong><small>separate task records</small></div><div class="stat"><span>Waiting / exception</span><strong>${waiting}</strong><small>needs someone to follow up</small></div><div class="stat is-next"><span>Current stage</span><strong>${currentCycleGate(term.number)}/${cycle2027.gates.length}</strong><small>check current sources</small></div></div>${cycleSourcePanel()}${cycleGateStrip()}${cycleWeekStrip()}<section class="phase-intro term-selection"><div><p class="eyebrow">Selected week</p><h2>${esc(selectedLabel)}</h2><p>${state.selected2027Week === 0 ? "Complete the source, staffing, delivery and approval checks before Week 1." : "Each task has earlier checks and a planned start date. Formal verification follows these rules. Use Reviewed complete under All VET tasks to record work finished early."}</p></div>${selectedReady ? `<button class="button" type="button" data-action="open-task" data-task-id="${esc(selectedReady.id)}">Open the next ready task</button>` : ""}</section><div class="task-list term-task-list">${selectedTasks.length ? selectedTasks.map(task => taskCard(task)).join("") : `<div class="empty-state"><h2>No tasks for this role in the selected week.</h2><p>Switch role or choose another week.</p></div>`}</div>${cycleInterruptPanel()}</section>`;
  }
  function renderCycle2027() { state.activeCycle = "2027"; if (state.cycle2027Mode === "full") renderCycleFull(); else renderCycleGuided(); }

  function renderYear() {
    if (navigationYear() === 2027) { renderCycleFull(); return; }
    const selected = state.selectedPhase in phaseMeta ? state.selectedPhase : "term_3";
    const phaseTasks = tasks.filter(task => task.phase === selected && roleMatches(task)).filter(task => !state.yearSearch || taskSearchText(task).includes(state.yearSearch.toLowerCase()));
    const done = phaseTasks.filter(isClosed).length;
    route.innerHTML = `<section class="page"><header class="page-heading"><div><p class="eyebrow">One phase at a time</p><h1>Year plan</h1><p>The ${tasks.length}-action register stays underneath. This page opens only one part of the year so new staff can see the sequence without facing the whole minefield.</p></div><div class="date-block"><strong>${done}/${phaseTasks.length} closed</strong><span>${esc(phaseMeta[selected].short)}</span></div></header><nav class="phase-nav" aria-label="Annual workflow phases">${register.phaseOrder.map(phase => `<button type="button" class="phase-button ${phase === selected ? "is-current" : ""}" data-action="select-phase" data-phase="${phase}"><span>${esc(phaseMeta[phase].short)}</span><small>${tasks.filter(task => task.phase === phase).length}</small></button>`).join("")}</nav><section class="phase-intro"><div><p class="eyebrow">${esc(phaseMeta[selected].short)}</p><h2>${esc(phaseMeta[selected].title)}</h2><p>${esc(phaseMeta[selected].description)}</p></div><label class="search-field"><span>Find in this phase</span><input id="year-search" type="search" value="${esc(state.yearSearch)}" placeholder="e.g. USI, trainer, reports"></label></section><div class="phase-status-line"><span>${phaseTasks.length} actions in sequence</span><span>${done} complete or not applicable</span><span>${phaseTasks.filter(historicalUnconfirmed).length} earlier milestones need status confirmation</span></div><div class="task-list year-task-list">${phaseTasks.length ? phaseTasks.map(task => taskCard(task, { compact: true })).join("") : `<div class="empty-state"><h2>No matching work in this phase.</h2><p>Clear the search or choose another role.</p></div>`}</div></section>`;
  }
  function taskSearchText(task) { const clarity = presentation(task); return [task.title, clarity.title, clarity.purpose, task.timing, task.trigger, task.dueAuthority, ...(task.actionSteps || []), ...(task.systems || [])].join(" ").toLowerCase(); }

  function renderWorkflows() {
    const groups = ["Most used", "Learner pathway", "Planning", "Urgent", "Continuity"];
    const context = state.activeCycle === "2027" ? "2027-cycle" : "";
    route.innerHTML = `<section class="page"><header class="page-heading"><div><p class="eyebrow">Start from the situation · ${context ? "2027 cycle" : "2026 reference"}</p><h1>Workflows</h1><p>Choose what is happening. Each workflow pulls together relevant ${context ? "2027 instances" : "canonical reference actions"}; it does not create another checklist.</p></div></header><section class="urgent-strip"><div><strong>Urgent help</strong><span>Use this shortcut if a safety, privacy or unauthorised delivery issue needs an immediate response.</span></div><button type="button" class="button urgent-button" data-action="open-workflow" data-workflow-id="safety-incident" data-cycle-context="${context}">Open urgent response</button></section>${groups.map(group => { const items = data.workflows.filter(workflow => workflow.group === group); return items.length ? `<section class="workflow-group"><div class="section-heading"><div><h2>${esc(group)}</h2></div></div><div class="workflow-grid">${items.map(workflow => `<article class="workflow-card ${group === "Urgent" ? "is-urgent" : ""}"><p class="eyebrow">${esc(workflow.trigger)}</p><h3>${esc(workflow.title)}</h3><p>${esc(workflow.summary)}</p><button type="button" class="button secondary" data-action="open-workflow" data-workflow-id="${esc(workflow.id)}" data-cycle-context="${context}">Open workflow</button></article>`).join("")}</div></section>` : ""; }).join("")}</section>`;
  }
  function workflowTasks(workflow) {
    if (workflow.taskIds?.length) return workflow.taskIds.map(taskById).filter(Boolean);
    return tasks.filter(task => roleMatches(task) && workflow.keywords.some(keyword => taskSearchText(task).includes(keyword))).sort((a, b) => Number(isClosed(a)) - Number(isClosed(b)) || priorityRank(a.priority) - priorityRank(b.priority)).slice(0, 10);
  }
  function cycleWorkflowParts(workflow) {
    const canonicalIds = new Set(workflow.taskIds || []), mapped = [];
    canonicalIds.forEach(canonicalId => {
      cycleTasks.filter(task => task.canonicalTaskId === canonicalId).forEach(task => { if (!mapped.some(item => item.id === task.id)) mapped.push(task); });
    });
    const templates = eventTemplates.filter(template => canonicalIds.has(template.canonicalTaskId));
    const occurrences = eventOccurrenceTasks.filter(task => task.workflowId === workflow.id);
    const termScoped = mapped.filter(task => !task.term || task.term === state.selected2027Term);
    const selectedWeek = state.selected2027Week || 1;
    const scopedMapped = workflow.id === "weekly-control" ? termScoped.filter(task => !task.week || task.week === selectedWeek) : termScoped;
    return {
      mapped: scopedMapped.filter(roleMatches).sort((a, b) => Number(isClosed(a)) - Number(isClosed(b)) || a.order - b.order).slice(0, 24),
      templates: templates.filter(roleMatches),
      occurrences: occurrences.filter(task => task.term === state.selected2027Term).filter(roleMatches).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    };
  }
  function workflowTaskButtons(related) {
    return related.map((task, index) => `<article class="workflow-task-row"><button type="button" class="workflow-task" data-action="open-task" data-task-id="${esc(task.id)}"><span>${String(index + 1).padStart(2, "0")}</span><div><strong>${esc(presentation(task).title)}</strong><small>${esc(statusMeta[getStatus(task)].label)} · ${esc(task.timing)}</small></div></button><div class="task-card-actions">${taskCompletionActions(task)}${trackTaskButton(task)}</div></article>`).join("");
  }
  function openWorkflow(id, cycleContext = "") {
    const workflow = data.workflows.find(item => item.id === id); if (!workflow) return;
    activeWorkflow = { id, context: cycleContext };
    if (cycleContext === "2027-cycle") {
      const parts = cycleWorkflowParts(workflow);
      taskDialogContent.innerHTML = `<header class="dialog-head"><div><p class="eyebrow">2027 WHEN NEEDED · TERM ${state.selected2027Term} · ${esc(workflow.trigger)}</p><h2 id="task-dialog-title">${esc(workflow.title)}</h2></div><button class="dialog-close" type="button" data-action="close-dialog" aria-label="Close workflow">×</button></header><div class="dialog-body"><p class="dialog-lead">${esc(workflow.summary)}</p><section class="gate-box"><strong>Checks before completion</strong><p>${esc(workflow.gate)}</p></section>${parts.templates.length ? `<section class="dialog-section"><h3>Start a new record</h3><p>Use a fresh record every time this happens. Personal, learner and incident details stay in the authorised owner system.</p><div class="workflow-task-list">${parts.templates.map((template, index) => `<button type="button" class="workflow-task" data-action="start-event-occurrence" data-template-id="${esc(template.id)}" data-workflow-id="${esc(workflow.id)}"><span>+${index + 1}</span><div><strong>${esc(template.title)}</strong><small>Starts a new 2027 record without confidential details in Term ${state.selected2027Term}</small></div></button>`).join("")}</div></section>` : ""}${parts.occurrences.length ? `<section class="dialog-section"><h3>Open 2027 records</h3><div class="workflow-task-list">${workflowTaskButtons(parts.occurrences)}</div></section>` : ""}${parts.mapped.length ? `<section class="dialog-section"><h3>2027 tasks to reopen</h3><p>These tasks have separate 2027 records.</p><div class="workflow-task-list">${workflowTaskButtons(parts.mapped)}</div></section>` : ""}</div>`;
      taskDialog.showModal();
      return;
    }
    const related = workflowTasks(workflow);
    taskDialogContent.innerHTML = `<header class="dialog-head"><div><p class="eyebrow">${esc(workflow.trigger)}</p><h2 id="task-dialog-title">${esc(workflow.title)}</h2></div><button class="dialog-close" type="button" data-action="close-dialog" aria-label="Close workflow">×</button></header><div class="dialog-body"><p class="dialog-lead">${esc(workflow.summary)}</p><section class="gate-box"><strong>Checks before completion</strong><p>${esc(workflow.gate)}</p></section><section class="dialog-section"><h3>Actions in this workflow</h3><div class="workflow-task-list">${workflowTaskButtons(related) || `<p>No matching action is available for the current role filter.</p>`}</div></section></div>`;
    taskDialog.showModal();
  }
  function createEventOccurrence(templateId, workflowId) {
    const template = eventTemplates.find(task => task.id === templateId);
    if (!template || !cycle2027.interruptWorkflows.includes(workflowId)) return;
    const createdAt = new Date().toISOString();
    const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const item = { id: `2027-event-${template.canonicalTaskId}-${suffix}`, templateId, workflowId, createdAt, term: state.selected2027Term };
    const previous = state.eventOccurrences;
    state.eventOccurrences = [...(state.eventOccurrences || []), item].slice(-100);
    refreshAllTasks(state.eventOccurrences);
    if (!saveState()) { state.eventOccurrences = previous; refreshAllTasks(previous); return; }
    render();
    openTask(item.id);
    toast("A new 2027 record is ready. Keep confidential details in the official system.");
  }

  function renderSystems() {
    const groups = [...new Set(data.systems.map(system => system.group))];
    const sources = sourceLibraryItems();
    route.innerHTML = `<section class="page"><header class="page-heading"><div><p class="eyebrow">Open the right place first · ${navigationYear() === 2027 ? "2027 cycle" : "2026 reference"}</p><h1>Systems &amp; sources</h1><p>Open the systems, documents and Drive searches you need. Your saved links stay in this browser. Use your authorised work account to sign in.</p></div><button class="button" type="button" data-action="open-settings">Review staff links</button></header><aside class="notice compact-notice"><span class="notice-icon" aria-hidden="true">i</span><div><strong>Signed-in work account required</strong><p>Before acting, confirm the authorised education account and the current source version. A familiar saved link can still be stale.</p></div></aside>${headTeacherGuidePanel()}${groups.map(group => { const items = data.systems.filter(system => system.group === group && !system.hideCard && (!system.showWhenReady || effectiveLink(system))); return items.length ? `<section class="system-group"><div class="section-heading"><div><h2>${esc(group)}</h2></div></div><div class="system-cards">${items.map(systemCard).join("")}</div></section>` : ""; }).join("")}<details class="source-library"><summary>Open the ${navigationYear() === 2027 ? "current-cycle" : "reference"} authority and source register <span>${sources.length} mapped sources</span></summary><div class="source-list">${sources.map(sourceCard).join("")}</div></details></section>`;
  }
  function sourceLibraryItems() {
    if (navigationYear() !== 2027) return data.sources;
    const ids = [...new Set([...cycleTasks, ...eventTemplates].flatMap(task => task.sourceIds || []))], seen = new Set(), output = [];
    ids.forEach(id => {
      const item = sourceFor(id, { operatingYear: 2027 });
      if (!item) return;
      const key = item.url || item.title;
      if (seen.has(key)) return;
      seen.add(key);
      output.push({ id, owner: item.owner || "Current authoritative owner", access: item.access || (item.url ? "current launch point" : "controlled"), verified: item.verified || "verify live for 2027", ...item });
    });
    return output;
  }
  function headTeacherGuidePanel() {
    const guide = data.coordinatorReferenceGuide;
    if (!guide?.sections?.length) return "";
    const system = data.systems.find(item => item.id === "head-teacher-guide");
    const ready = system && Boolean(effectiveLink(system));
    return `<details class="reference-map"><summary><span>${esc(guide.title)}</span><small>${guide.sections.length} sections mapped · opens only when needed</small></summary><div class="reference-map-body"><div class="reference-map-intro"><div><p>${esc(guide.description)}</p><small><strong>Direct staff reference:</strong> opens the saved staff destination, or searches Drive for the guide when no direct link is set.</small></div><button class="button ${ready ? "secondary" : "quiet"}" type="button" data-action="open-system" data-system-id="head-teacher-guide">${ready ? "Open reference guide ↗" : "Set private staff link"}</button></div><div class="reference-section-list">${guide.sections.map(section => `<article class="reference-section-row"><span class="reference-section-code">${esc(section.code)}</span><div><h3>${esc(section.title)}</h3><p>${esc(section.covered)}</p><small><strong>Keep in the reference guide:</strong> ${esc(section.keep)}</small><nav aria-label="${esc(section.title)} workboard destinations">${section.links.map(([label, href]) => `<a href="${esc(href)}">${esc(label)}</a>`).join("")}</nav></div></article>`).join("")}</div></div></details>`;
  }
  function systemCard(system) {
    const url = effectiveLink(system);
    const destination = window.WWHS_DASHBOARD.destinationLabel(url);
    return `<article class="system-card"><div class="system-card-head"><span class="system-kind">${esc(system.kind)}</span><span class="link-state ${url ? "is-ready" : ""}">${url ? destination === "Find in Drive" ? "Search link" : "Link available" : "Needs local link"}</span></div><h3>${esc(system.label)}</h3><p>${esc(system.purpose)}</p><small>${esc(system.boundary)}</small>${url ? `<a class="button secondary" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(destination)}</a>` : `<button class="button quiet" type="button" data-action="open-settings">Set link</button>`}</article>`;
  }
  function sourceCard(source) { return `<article class="source-card"><div><span class="source-access">${esc(source.access)}</span><h3>${esc(source.title)}</h3><p>${esc(source.owner)} · checked ${esc(source.verified)}</p><small>${esc(source.note)}</small></div>${sourceGuidance(source, {operatingYear: navigationYear()})}</article>`; }

  function getGapRecord(id) {
    const saved = state.gaps[id];
    if (typeof saved === "string") return { status: saved };
    return saved || { status: "unconfirmed", reference: "", verifier: "", sourceChecked: false };
  }
  function renderIssues() {
    const operatingYear = navigationYear();
    const visibleGaps = data.knownGaps.filter(gap => !gap.operatingYear || gap.operatingYear === operatingYear), visibleAlerts = data.alerts.filter(alert => !alert.operatingYear || alert.operatingYear === operatingYear);
    const counts = visibleGaps.reduce((result, gap) => { const value = getGapRecord(gap.id).status; result[value] = (result[value] || 0) + 1; return result; }, {});
    route.innerHTML = `<section class="page"><header class="page-heading"><div><p class="eyebrow">Keep uncertainty visible · ${operatingYear}</p><h1>Issues &amp; handover</h1><p>A gap is safer when it has an owner and next action. Detailed learner, staff, incident and evidence records stay in their authorised systems.</p></div></header><div class="issue-summary"><span><strong>${counts.unconfirmed || 0}</strong> unconfirmed</span><span><strong>${counts["in-progress"] || 0}</strong> being resolved</span><span><strong>${counts.resolved || 0}</strong> resolved</span></div><section class="alerts-section"><div class="section-heading"><div><h2>Changes and conflicts to act on</h2><p>Check these changed or conflicting instructions before acting.</p></div></div><div class="alert-list">${visibleAlerts.map(alert => `<article class="alert-card level-${esc(alert.level)}"><span>${alert.level === "high" ? "Act" : "Watch"}</span><div><h3>${esc(alert.title)}</h3><p>${esc(alert.detail)}</p>${guidanceLinks((alert.sourceIds || []).map(sourceId => ({sourceId})), {operatingYear}, "Sources for this issue")}</div></article>`).join("")}</div></section><section class="gaps-section"><div class="section-heading"><div><h2>Authority and setup gaps</h2><p>Update status here; keep the detailed action trail in the approved team system.</p></div></div><div class="gap-list">${visibleGaps.map(gapCard).join("")}</div></section>${handoverPanel()}</section>`;
  }
  function gapCard(gap) {
    const current = getGapRecord(gap.id);
    const statusLabel = current.status === "resolved" ? "Resolved in owner system" : current.status === "in-progress" ? "In progress" : "Unconfirmed";
    return `<form class="gap-card" data-gap-form="${esc(gap.id)}"><div class="gap-risk risk-${esc(gap.risk)}">${esc(gap.risk)}</div><div><h3>${esc(gap.title)}</h3><p><strong>Owner:</strong> ${esc(gap.owner)}</p><p>${esc(gap.next)}</p>${gapGuidance(gap)}<p class="print-gap-status"><strong>Status:</strong> ${esc(statusLabel)}</p></div><label><span>Status</span><select name="status"><option value="unconfirmed" ${current.status === "unconfirmed" ? "selected" : ""}>Unconfirmed</option><option value="in-progress" ${current.status === "in-progress" ? "selected" : ""}>In progress</option><option value="resolved" ${current.status === "resolved" ? "selected" : ""}>Resolved in owner system</option></select></label><details class="gap-resolution" ${current.status === "resolved" ? "open" : ""}><summary>Record how this was resolved, without confidential details</summary><div class="form-grid"><label class="span-two"><span>Official record reference</span><input name="reference" type="text" value="${esc(current.reference || "")}" placeholder="e.g. Principal role matrix approved 26 Aug"><small>Never paste the document, personal data or a private link.</small></label><label><span>Verifier role or initials</span><input name="verifier" type="text" value="${esc(current.verifier || "")}"></label><label class="check-line"><input name="sourceChecked" type="checkbox" ${current.sourceChecked ? "checked" : ""}><span>Current authority/source checked.</span></label></div><p class="form-error" role="alert" hidden></p></details><button class="button secondary gap-save" type="submit">Save gap status</button></form>`;
  }
  function saveGapForm(form) {
    const values = new FormData(form), status = String(values.get("status") || "unconfirmed");
    const reference = String(values.get("reference") || "").trim(), verifier = String(values.get("verifier") || "").trim(), sourceChecked = values.get("sourceChecked") === "on";
    const error = form.querySelector(".form-error");
    if (reference.length > 200000 || verifier.length > 2000) { error.textContent = 'Keep references within 200,000 characters and verifier details within 2,000. Your draft is still here and has not been shortened.'; error.hidden = false; form.querySelector('.gap-resolution').open = true; return; }
    if (status === "resolved" && (!reference || !verifier || !sourceChecked)) {
      error.textContent = "Resolving an authority gap requires a privacy-safe owner-system reference, verifier and current-source check."; error.hidden = false; form.querySelector(".gap-resolution").open = true; return;
    }
    const previous = state.gaps[form.dataset.gapForm];
    state.gaps[form.dataset.gapForm] = { status, reference, verifier, sourceChecked, updatedAt: new Date().toISOString() };
    if (!saveState()) { if (previous) state.gaps[form.dataset.gapForm] = previous; else delete state.gaps[form.dataset.gapForm]; return; }
    renderIssues(); toast(status === "resolved" ? "Gap resolution recorded with verification" : "Gap status saved");
  }
  function handoverPanel() {
    const scopedTasks = navigationYear() === 2027 ? cycleTasks : tasks;
    const closed = scopedTasks.filter(isClosed).length, active = scopedTasks.filter(task => !isClosed(task) && getStatus(task) !== "not-started").length;
    return `<section class="handover-panel"><div><p class="eyebrow">Continuity</p><h2>Handover and backup</h2><p>Export privacy-safe workboard metadata before changing devices or roles. This file is not a substitute for official records or a shared team database.</p><div class="handover-stats"><span>${closed} closed actions</span><span>${active} active actions</span><span>${state.lastBackup ? `Last backup ${esc(shortDate(state.lastBackup.slice(0, 10)))}` : "No backup recorded"}</span></div></div><div class="handover-actions"><button class="button" type="button" data-action="export-workspace">Export workboard</button><button class="button secondary" type="button" data-action="import-workspace">Restore backup</button><input id="workspace-import" type="file" accept="application/json" hidden><button class="button quiet" type="button" data-action="print">Print summary</button><button class="button danger-quiet" type="button" data-action="reset-workspace">${state.resetArmed ? "Confirm clear local data" : "Clear local data"}</button></div></section>`;
  }

  function openTask(id) {
    const task = taskById(id); if (!task) return;
    const clarity = presentation(task);
    activeWorkflow = null;
    const review = externalReview(task);
    const record = window.WWHS_TASK_REVIEW.project(getRecord(task.id), review, task.actionSteps || [], 'stepChecks'), systems = taskSystems(task), sources = (task.sourceIds || []).map(idValue => ({ id: idValue, item: sourceFor(idValue, task) }));
    const dependencies = [...new Set([...(task.dependencies || []), ...(task.hardDependencies || [])])].map(dependencyId => taskById(dependencyId) || { id: dependencyId, title: `Missing prerequisite configuration: ${dependencyId}`, missing: true });
    const guidanceOpen = state.guidance || state.experience === "guided";
    const dependency = dependencyState(task), warnings = [];
    if (requirementsNotice(task)) warnings.push(requirementsNotice(task));
    if (dependency.missing.length) warnings.push('A prerequisite is missing from this plan. Check Sources & responsibilities below.');
    else if (dependency.hardOpen.length || dependency.open.length) warnings.push(`${dependency.hardOpen.length + dependency.open.length} prerequisite${dependency.hardOpen.length + dependency.open.length === 1 ? '' : 's'} still need checking. See Sources & responsibilities below.`);
    if (is2027Task(task) && !earlier2027GatesComplete(task)) warnings.push('An earlier setup stage still needs checking.');
    if (cycleDateState(task) === 'future') warnings.push(`This task opens ${shortDate(task.windowStart)}.`);
    if (task.dependencyMode === 'follow-up' && dependencies.length) warnings.push('Respond now. Follow up the related tasks alongside this work.');
    if (task.historyOnly || task.procedureOnly) warnings.push('This entry is read-only. Keep the official record in its authorised system.');
    taskDialogContent.innerHTML = `<header class="dialog-head"><div><p class="eyebrow">${esc(phaseMeta[task.phase]?.short || task.phase)} · ${esc(clarity.kindLabel || taskSourceLabel(task))}</p><h2 id="task-dialog-title">${esc(clarity.title)}</h2></div><button class="dialog-close" type="button" data-action="close-dialog" aria-label="Close task">×</button></header>
      <div class="dialog-body">
        <p class="task-clarity-purpose">${esc(clarity.purpose)}</p>
        <section class="done-when task-clarity-outcome"><strong>Finished when</strong><p>${esc(clarity.finished)}</p></section>
        <p class="task-clarity-meta"><span><strong>When:</strong> ${esc(task.dueDate ? longDate(task.dueDate) : task.timing)}</span><span><strong>Assigned to:</strong> ${esc(assignedRole(task))}</span></p>
        <div class="task-card-actions">${statusPill(task)}${trackTaskButton(task)}</div>
        ${warnings.length ? `<aside class="task-clarity-warning">${warnings.map(text => `<p>${esc(text)}</p>`).join('')}</aside>` : ''}
        ${applicabilityLabel(task) !== 'required' && task.applicability?.conditions ? `<p class="task-clarity-applicability"><strong>Applies when:</strong> ${esc(task.applicability.conditions)}</p>` : ''}
        <section class="dialog-section task-clarity-steps"><h3>What to do</h3>${review ? `<p>The review covers all applicable steps. Untick Reviewed complete to restore the earlier checklist.</p>` : ""}<ol class="step-list">${clarity.steps.map((step, index) => `<li><label><input type="checkbox" data-task-step="${index}" data-task-id="${esc(task.id)}" ${record.stepChecks?.[index] ? "checked" : ""} ${review ? "disabled" : ""}><span class="step-number">${index + 1}</span><span>${esc(step)}</span></label>${stepGuidance(task, index)}</li>`).join("")}</ol></section>
        ${carryControl(task.id)?.outerHTML || ""}
        ${completionForm(task, record)}
        <details class="task-clarity-reference"><summary>Sources &amp; responsibilities</summary><div>
          <div class="task-facts"><div class="fact"><span>When</span><strong>${esc(task.dueDate ? longDate(task.dueDate) : task.timing)}</strong></div><div class="fact"><span>Responsible for the task</span><strong>${esc(accountableRole(task))}</strong></div><div class="fact"><span>Assigned to</span><strong>${esc(assignedRole(task))}</strong></div><div class="fact"><span>Checked by</span><strong>${esc(verifierRole(task))}</strong></div></div>
          ${authorityPanel(task)}${dependencies.length ? dependencyPanel(dependencies, task.dependencyMode) : ""}${taskSourcePanel(task)}${ownerSystemsPanel(task, systems)}
          <details class="guidance-details" ${guidanceOpen ? "open" : ""}><summary>Explain this in plain English</summary><div class="guidance-box"><p><strong>Why it matters:</strong> ${esc(task.guidance?.why || "This action supports the authorised annual VET process.")}</p><p><strong>Common trap:</strong> ${esc(task.guidance?.commonTrap || "Treating the workboard as the official record.")}</p><p><strong>Applies to:</strong> ${esc(task.applicability?.conditions || "Confirm locally")}</p></div></details>
          <details class="source-details"><summary>Show source details</summary><div class="source-mini-list">${sources.map(({ id: sourceId, item }) => item ? `<div><strong>${esc(item.title)}</strong><span>${esc(item.note)}</span>${sourceGuidance(item, task, sourceId)}</div>` : `<p><strong>${esc(sourceId)}</strong><span>Controlled or local source—confirm the current authorised version.</span></p>`).join("")}</div></details>${historyPanel(record)}
        </div></details>
      </div>`;
    window.WWHS_PLANNING?.install("vet", task, taskDialogContent);
    const reviewState = readReviewState();
    taskFormReviewSnapshot = { taskId: task.id, raw: reviewState.raw, readable: reviewState.readable, note: externalReviewNote(task) };
    if (!taskDialog.open) taskDialog.showModal();
    else taskDialogContent.querySelector(".dialog-close")?.focus();
  }
  function authorityPanel(task) {
    const authority = task.dueAuthority || "Current task sources and authorised owner system";
    const liveCheck = task.liveVerification?.check || "Confirm the current source and owner-system state before recording completion.";
    return `<section class="authority-panel"><div><span>Authority</span><strong>${esc(authority)}</strong>${task.liveVerification?.required ? `<em>Verify live</em>` : ""}</div><p>${esc(liveCheck)}</p></section>`;
  }
  function ownerSystemsPanel(task, launchSystems) {
    return `<section class="dialog-section owner-systems"><h3>Official systems and records</h3><ul>${(task.systems || ["Authorised owner system"]).map(label => `<li>${esc(label)}</li>`).join("")}</ul>${launchSystems.length ? `<div class="dialog-system-links">${launchSystems.map(systemButton).join("")}</div>` : `<p class="controlled-label">Open this through the approved staff route. No guessed launch link is provided.</p>`}</section>`;
  }
  function dependencyPanel(dependencies, mode) {
    const open = dependencies.filter(task => task.missing || !isClosed(task));
    const followUp = mode === "follow-up";
    const missing = dependencies.filter(task => task.missing).length;
    return `<section class="dependency-panel ${open.length && !followUp ? "has-open" : "is-clear"}"><strong>${missing ? "Configuration error — this task is locked" : followUp ? "Respond now — follow up these tasks alongside it" : open.length ? `${open.length} prerequisite${open.length === 1 ? "" : "s"} not yet complete` : "Prerequisites complete"}</strong><ul>${dependencies.map(task => `<li><span>${esc(presentation(task).title)}</span><span>${task.missing ? `<span class="status-pill status-exception">Missing</span>` : statusPill(task)}${task.missing ? "" : `<button class="text-button" type="button" data-action="open-task" data-task-id="${esc(task.id)}">Open</button>`}</span></li>`).join("")}</ul></section>`;
  }
  function allowedHandoffStates(current) {
    const transitions = {
      none: [["none", "None"], ["sent", "Send to receiving role"]],
      sent: [["sent", "Sent — awaiting response"], ["accepted", "Accepted by receiving role"], ["returned", "Returned for action"]],
      accepted: [["accepted", "Accepted by receiving role"], ["verified", "Returned and verified"]],
      returned: [["returned", "Returned for action"], ["sent", "Resent after action"]],
      verified: [["verified", "Returned and verified"]]
    };
    return transitions[current] || transitions.none;
  }
  function completionForm(task, record) {
    if (externalReview(task)) return `<section class="completion-panel"><h3>Task complete · reviewed</h3><p>This review covers all applicable steps. To undo it, untick Reviewed complete under All VET tasks. If you marked it Done in your task list, reopen it there.</p><form id="task-record-form" data-task-id="${esc(task.id)}"><div class="form-grid"><label class="check-line"><input type="checkbox" checked disabled><span>The review includes the source checks that apply.</span></label><label class="check-line"><input type="checkbox" checked disabled><span>The review confirms the “Done when” result.</span></label><label><span>Existing verifier role or initials</span><input name="verifier" value="${esc(record.verifier || '')}"></label><label><span>Existing official-record reference</span><input name="evidenceRef" value="${esc(record.evidenceRef || '')}"></label><label class="span-two"><span>Existing notes and completion record</span><textarea name="exceptionSummary" rows="5">${esc(reviewNotes(task,record))}</textarea></label></div><p>No evidence, verifier identity or date of the original work is invented by this sign-off.</p><p class="form-error" id="task-form-error" role="alert" hidden></p><div class="dialog-actions"><button class="button secondary" type="submit" name="commit" value="save">Save notes</button><button class="button quiet" type="button" data-action="close-dialog">Close</button></div></form></section>`;
    const dependency = openDependenciesForCompletion(task), ordinaryOpen = dependency.open;
    const roleOptionList = (selected, emptyLabel) => `<option value="">${esc(emptyLabel)}</option>${workRoles.map(role => `<option value="${esc(role)}" ${selected === role ? "selected" : ""}>${esc(role)}</option>`).join("")}`;
    const currentHandoffState = record.handoffState || "none", review = externalReview(task);
    return `<section class="completion-panel"><div class="section-heading"><div><h3>Record progress safely</h3><p>Use a location, record ID or dated sign-off reference—never paste the evidence itself.</p></div></div><form id="task-record-form" data-task-id="${esc(task.id)}"><div class="form-grid"><label><span>Status</span><select name="status">${review ? `<option value="${EXTERNAL_REVIEW_STATUS}" selected>Task complete · reviewed</option>` : ""}${Object.entries(statusMeta).map(([value, meta]) => `<option value="${value}" ${!review && record.status === value ? "selected" : ""}>${esc(meta.label)}</option>`).join("")}</select>${review ? `<small>Recorded through the task register review. Untick that review to remove this label; checklist and verification remain separate.</small>` : ""}</label><label><span>Working role</span><select name="assignment">${roleOptionList(state.assignments[task.id], "Use source role")}</select></label><label class="span-two"><span>Privacy-safe official-record reference</span><input name="evidenceRef" type="text" value="${esc(record.evidenceRef || "")}" placeholder="e.g. VET Hub status checked; team action register item 14"><small>Do not enter a learner, USI, host, incident, assessment or credential detail.</small></label><label><span>Verifier role or initials</span><input name="verifier" type="text" value="${esc(record.verifier || "")}" placeholder="Expected: ${esc(verifierRole(task))}"></label><label><span>Waiting for role/system</span><select name="waitingForRole">${roleOptionList(record.waitingForRole || "", "Not waiting")}</select></label><label><span>Chase / review date</span><input name="reviewDate" type="date" value="${esc(record.reviewDate || "")}"><small>A waiting or exception task reappears on this date.</small></label><label><span>Escalation date${task.priority === "critical" ? " (required for critical waiting/exception work)" : ""}</span><input name="escalationDate" type="date" value="${esc(record.escalationDate || "")}"></label><label><span>Hand-off to</span><select name="handoffTo">${roleOptionList(record.handoffTo || "", "No hand-off")}</select></label><label><span>Handover status in this browser</span><select name="handoffState">${allowedHandoffStates(currentHandoffState).map(([value, label]) => `<option value="${value}" ${currentHandoffState === value ? "selected" : ""}>${esc(label)}</option>`).join("")}</select><small>Save each hand-off stage before moving to the next.</small></label><label class="check-line span-two"><input name="sourceChecked" type="checkbox" ${record.sourceChecked ? "checked" : ""}><span>I checked the current live source/date before recording completion.</span></label><label class="check-line span-two"><input name="doneWhenConfirmed" type="checkbox" ${record.doneWhenConfirmed ? "checked" : ""}><span>I confirmed the stated “Done when” result in the owner system.</span></label>${task.independentVerificationRequired ? `<label class="check-line span-two"><input name="independentVerifierConfirmed" type="checkbox" ${record.independentVerifierConfirmed ? "checked" : ""}><span>A different authorised person independently checked this closure.</span></label>` : ""}${ordinaryOpen.length ? `<label class="check-line span-two"><input name="dependencyExceptionConfirmed" type="checkbox" ${record.dependencyExceptionConfirmed ? "checked" : ""}><span>An authorised verifier confirmed an owned official-system exception for the ${ordinaryOpen.length} open prerequisite${ordinaryOpen.length === 1 ? "" : "s"}. Hard sequence gates cannot be bypassed.</span></label>` : ""}<label class="span-two"><span>Exception or not-applicable reason (if used)</span><textarea name="exceptionSummary" rows="2" placeholder="Privacy-safe summary only">${esc(reviewNotes(task, record))}</textarea>${review ? `<small>The dated review note is shown automatically while the review tick is set.</small>` : ""}</label></div><p class="form-error" id="task-form-error" role="alert" hidden></p><div class="dialog-actions"><button class="button secondary" type="submit" name="commit" value="save">Save progress</button><button class="button" type="submit" name="commit" value="verify">Verify and close</button><button class="button quiet" type="button" data-action="close-dialog">Close</button></div></form></section>`;
  }
  function historyPanel(record) {
    const history = (record.history || []).slice(-5).reverse();
    const earlier = record.requirementsHistory || [];
    const revisions = earlier.length ? `<details class="history-details"><summary>Earlier instruction versions and progress</summary>${earlier.map(item => `<p><strong>${esc(statusMeta[item.status]?.label || item.status)}</strong> under the earlier instructions. This record has been kept.</p><ul>${item.requirements.steps.map((step,index) => `<li>${item.stepChecks[index] ? '✓ ' : ''}${esc(step)}</li>`).join('')}</ul>`).join('')}</details>` : '';
    return revisions + (history.length ? `<details class="history-details"><summary>Recent changes in this browser</summary><ul>${history.map(item => `<li><span>${esc(item.when.replace("T", " ").slice(0, 16))}</span><strong>${esc(item.action)}</strong></li>`).join("")}</ul></details>` : "");
  }

  function saveTaskForm(form, commit) {
    const task = taskById(form.dataset.taskId); if (!task || !taskFormReviewIsCurrent(form)) return;
    const inputValues = new FormData(form);
    if (String(inputValues.get('evidenceRef') || '').length > 200000 || String(inputValues.get('verifier') || '').length > 2000 || stripGeneratedReviewNote(inputValues.get('exceptionSummary'), taskFormReviewSnapshot?.note).length > 200000) {
      const error = form.querySelector('#task-form-error'); error.textContent = 'This text is too long to save. Keep notes and references within 200,000 characters and verifier details within 2,000. Your draft is still here.'; error.hidden = false; return;
    }
    if (externalReview(task)) {
      // Overall sign-off owns completion. Saving annotations must not turn its
      // projected checks into fabricated native evidence or overwrite progress.
      const values = new FormData(form), before = state.records[task.id], previous = getRecord(task.id);
      if (commit === 'verify') return;
      state.records[task.id] = {...previous,
        evidenceRef:recordText(values.get('evidenceRef')).trim(),
        verifier:recordText(values.get('verifier'),2000).trim(),
        exceptionSummary:stripGeneratedReviewNote(values.get('exceptionSummary'), taskFormReviewSnapshot?.note)};
      if (!saveState()) { if (before) state.records[task.id] = before; else delete state.records[task.id]; return; }
      taskDialog.close(); render(); toast('Notes saved. The completion review is unchanged.'); return;
    }
    const values = new FormData(form); let status = String(values.get("status") || "not-started");
    if (status === EXTERNAL_REVIEW_STATUS) status = getStatus(task);
    if (!statusMeta[status]) status = "not-started";
    const evidenceRef = recordText(values.get("evidenceRef")).trim(), verifier = recordText(values.get("verifier"), 2000).trim();
    const sourceChecked = values.get("sourceChecked") === "on", doneWhenConfirmed = values.get("doneWhenConfirmed") === "on", independentVerifierConfirmed = values.get("independentVerifierConfirmed") === "on", dependencyExceptionConfirmed = values.get("dependencyExceptionConfirmed") === "on", exceptionSummary = stripGeneratedReviewNote(values.get("exceptionSummary"), taskFormReviewSnapshot?.note);
    const waitingForRole = boundedString(values.get("waitingForRole"), 120).trim(), reviewDate = safeIsoDate(values.get("reviewDate")), escalationDate = safeIsoDate(values.get("escalationDate")), handoffTo = boundedString(values.get("handoffTo"), 120).trim(), handoffState = String(values.get("handoffState") || "none");
    const error = form.querySelector("#task-form-error"); if (commit === "verify") status = "verified";
    if (status === "verified" && (!evidenceRef || !verifier || !sourceChecked)) { error.textContent = "To verify this task, add a privacy-safe official-record reference, a verifier and confirm the live source check."; error.hidden = false; return; }
    const hadPrevious = hasRecord(task), previous = getRecord(task.id), allStepsComplete = (task.actionSteps || []).every((_, index) => previous.stepChecks?.[index]);
    if (status === "completed" && previous.status === "completed" && !(allStepsComplete && sourceChecked && doneWhenConfirmed)) status = "in-progress";
    if (status === "completed" && !(allStepsComplete && sourceChecked && doneWhenConfirmed)) { error.textContent = "Tick each action step and confirm the source and result before marking this task complete."; error.hidden = false; return; }
    if (status === "completed" && completionBlockReason(task)) { error.textContent = completionBlockReason(task); error.hidden = false; return; }
    const dependencies = openDependenciesForCompletion(task), anyOpenDependencies = [...dependencies.hardOpen, ...dependencies.open];
    if (status === "verified" && !allStepsComplete) { error.textContent = "Complete each action step before verifying this task."; error.hidden = false; return; }
    if (status === "verified" && !doneWhenConfirmed) { error.textContent = "Confirm the stated Done when result in the owner system before verifying."; error.hidden = false; return; }
    if (status === "not-applicable" && (!evidenceRef || !verifier || !sourceChecked || !exceptionSummary)) { error.textContent = "A not-applicable closure needs the current-source check, an authority reference, a reason and an authorised verifier."; error.hidden = false; return; }
    if (["verified", "not-applicable"].includes(status) && task.independentVerificationRequired && !independentVerifierConfirmed) { error.textContent = "This closure needs confirmation that a different authorised person independently checked it."; error.hidden = false; return; }
    if (["verified", "not-applicable"].includes(status) && cycleDateState(task) === "future") { error.textContent = `Formal verification opens ${shortDate(task.windowStart)}. To record work finished early, use Reviewed complete under All VET tasks.`; error.hidden = false; return; }
    if (["verified", "not-applicable"].includes(status) && task.lateMode === "exception-only" && task.windowEnd && boardTodayIso > task.windowEnd) { error.textContent = `The authorised ${shortDate(task.windowEnd)} deadline has passed. Record an owned exception with chase and escalation dates; do not create a normal green closure.`; error.hidden = false; return; }
    if (["verified", "not-applicable"].includes(status) && !earlier2027GatesComplete(task)) { error.textContent = "An earlier 2027 stage is unfinished. Complete it before formally closing this task."; error.hidden = false; return; }
    if (["verified", "not-applicable"].includes(status) && (dependencies.missing.length || dependencies.hardOpen.length)) { error.textContent = dependencies.missing.length ? "This task has a missing prerequisite configuration and is locked until the workboard is corrected." : "A hard sequence prerequisite is still open. It cannot be bypassed; close or formally own that prerequisite first."; error.hidden = false; return; }
    if (status === "not-applicable" && dependencies.open.length) { error.textContent = "Not-applicable cannot bypass an open prerequisite. Close the prerequisite first."; error.hidden = false; return; }
    if (status === "verified" && dependencies.open.length && (!dependencyExceptionConfirmed || !exceptionSummary)) { error.textContent = "Open prerequisites must be closed, or an authorised verifier must record a privacy-safe official-system exception."; error.hidden = false; return; }
    if (["exception", "not-applicable"].includes(status) && (!exceptionSummary || !verifier)) { error.textContent = "An exception or not-applicable decision needs a privacy-safe reason and an authorised verifier."; error.hidden = false; return; }
    if (["waiting", "exception"].includes(status) && (!waitingForRole || !reviewDate)) { error.textContent = "Waiting and exception work needs a role/system owner and a chase date so it cannot disappear."; error.hidden = false; return; }
    if (["waiting", "exception"].includes(status) && task.priority === "critical" && !escalationDate) { error.textContent = "Critical waiting or exception work also needs an escalation date."; error.hidden = false; return; }
    if (handoffState !== "none" && !handoffTo) { error.textContent = "Choose the role receiving this hand-off."; error.hidden = false; return; }
    const previousHandoffState = previous.handoffState || "none";
    if (!allowedHandoffStates(previousHandoffState).some(([value]) => value === handoffState)) { error.textContent = "Save each hand-off stage in order: sent, accepted or returned, then verified."; error.hidden = false; return; }
    if (status === "verified" && handoffTo && !["accepted", "verified"].includes(handoffState)) { error.textContent = "A handed-off task cannot close until the receiving role has accepted it or returned it verified."; error.hidden = false; return; }
    state.records[task.id] = { requirements: window.WWHS_TASK_REVIEW.requirements(task), requirementsHistory: previous.requirementsHistory || [], requirementsReview: !["completed","verified","not-applicable"].includes(status) && previous.requirementsReview === true, status, evidenceRef, verifier, sourceChecked, doneWhenConfirmed, independentVerifierConfirmed, dependencyExceptionConfirmed, sourceCheckedAt: sourceChecked ? (previous.sourceCheckedAt || new Date().toISOString()) : "", reviewDate, escalationDate, waitingForRole, handoffTo, handoffState, exceptionSummary, stepChecks: previous.stepChecks || {}, history: [...(previous.history || []), { when: new Date().toISOString(), action: `${statusMeta[status].label} saved${handoffState !== "none" ? ` · hand-off ${handoffState}` : ""}` }].slice(-30) };
    const previousAssignment = state.assignments[task.id];
    const assignment = boundedString(values.get("assignment"), 120).trim(); if (assignment) state.assignments[task.id] = assignment; else delete state.assignments[task.id];
    if (!saveState()) {
      if (hadPrevious) state.records[task.id] = previous; else delete state.records[task.id];
      if (previousAssignment) state.assignments[task.id] = previousAssignment; else delete state.assignments[task.id];
      return;
    }
    completionUndo.delete(task.id);
    taskDialog.close(); render(); toast(status === "verified" ? "Task verified with a safe record reference" : "Task progress saved");
  }

  function openSettings() {
    settingsContent.innerHTML = `<header class="dialog-head"><div><p class="eyebrow">Browser settings</p><h2 id="settings-title">Pace, role and approved links</h2></div><button class="dialog-close" type="button" data-action="close-settings" aria-label="Close settings">×</button></header><div class="dialog-body"><form id="settings-form"><section class="settings-section"><h3>How this browser should open</h3><div class="form-grid"><label><span>Default pace</span><select name="experience"><option value="guided" ${state.experience === "guided" ? "selected" : ""}>One step at a time</option><option value="full" ${state.experience === "full" ? "selected" : ""}>Fast workboard</option></select></label><label><span>Default role view</span><select name="role">${roleOptions(state.role)}</select></label><label class="check-line span-two"><input name="guidance" type="checkbox" ${state.guidance ? "checked" : ""}><span>Keep plain-English guidance available inside tasks.</span></label></div></section><section class="settings-section"><h3>Staff system links</h3><p>Standard staff links are included. Approved replacement links stay in this browser and are left out of workboard exports.</p><div class="link-form-list">${data.systems.filter(system => system.kind === "private").map(system => `<label><span>${esc(system.label)}</span><input name="link:${esc(system.id)}" type="url" value="${esc(state.links[system.id] || system.url || "")}"><small>${esc(system.purpose)}</small></label>`).join("")}</div></section><aside class="settings-warning"><strong>Role assignments remain provisional</strong><p>Formal Principal delegation and the Coordinator/Assistant split have not yet been verified. Individual tasks can be assigned to roles, but this browser does not create authority.</p></aside><div class="dialog-actions"><button class="button" type="submit">Save settings</button><button class="button quiet" type="button" data-action="close-settings">Cancel</button></div></form></div>`;
    settingsDialog.showModal();
  }
  function roleOptions(selected) {
    return [["all", "All work"], ["htvet", "Head Teacher VET"], ["coordinator", "Coordinator"], ["assistant", "Assistant"], ["trainer", "Trainer / assessor"], ["principal", "Principal / delegate"], ["workplace", "Workplace learning"], ["nesa", "NESA / data role"]].map(([value, label]) => `<option value="${value}" ${selected === value ? "selected" : ""}>${esc(label)}</option>`).join("");
  }
  function syncRoleFilters() {
    const options = roleOptions(state.role);
    roleFilter.innerHTML = options; roleFilter.value = state.role;
    if (mobileRoleFilter) { mobileRoleFilter.innerHTML = options; mobileRoleFilter.value = state.role; }
  }
  function saveSettings(form) {
    const previous = { experience: state.experience, role: state.role, guidance: state.guidance, links: { ...state.links } };
    const values = new FormData(form); state.experience = String(values.get("experience") || "guided"); state.role = String(values.get("role") || "all"); state.guidance = values.get("guidance") === "on";
    data.systems.filter(system => system.kind === "private").forEach(system => { const proposed = String(values.get(`link:${system.id}`) || "").trim(), builtIn = safeUrl(system.url); if (!proposed || proposed === builtIn) delete state.links[system.id]; else if (safeUrl(proposed)) state.links[system.id] = proposed; });
    if (!saveState()) { Object.assign(state, previous); return; }
    syncRoleFilters(); updateGuidanceToggle(); settingsDialog.close(); render(); toast("Settings saved. The standard system links are still available.");
  }
  function updateGuidanceToggle() { const toggle = document.querySelector("[data-action='toggle-guidance']"); toggle.setAttribute("aria-pressed", String(state.guidance)); toggle.querySelector("span:last-child").textContent = state.guidance ? "Guidance on" : "Guidance off"; }
  function toast(message, kind = "info") { const element = document.createElement("div"); element.className = `toast ${kind === "error" ? "is-error" : ""}`; element.textContent = message; toastRegion.appendChild(element); setTimeout(() => element.remove(), 3200); }

  function exportWorkspace() {
    const clean = normaliseState(state, {});
    const portableState = {
      schemaVersion: 3, role: clean.role, guidance: clean.guidance, experience: clean.experience,
      selectedPhase: clean.selectedPhase, yearSearch: clean.yearSearch, activeCycle: clean.activeCycle,
      cycle2027Mode: clean.cycle2027Mode, selected2027Term: clean.selected2027Term, selected2027Week: clean.selected2027Week,
      term1Mode: clean.term1Mode, selectedTerm1Week: clean.selectedTerm1Week,
      ...(clean.carryForward ? { carryForward: clean.carryForward } : {}),
      eventOccurrences: clean.eventOccurrences, records: clean.records, assignments: clean.assignments,
      gaps: clean.gaps, lastBackup: clean.lastBackup, linkDefaultsVersion: 2
    };
    const payload = { kind: "WWHS-VET-COMPLIANCE-WORKBOARD-BACKUP", productId: data.config.productId, schemaVersion: 3, buildId: data.config.buildId, exportedAt: new Date().toISOString(), warning: "Privacy-safe task metadata only. Official evidence remains in authorised systems. Authenticated links are excluded and stay device-local.", excluded: ["authenticated links", "official evidence", "personal information"], state: portableState };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }), url = URL.createObjectURL(blob), link = document.createElement("a");
    link.href = url; link.download = `WWHS-VET-workboard-backup-${boardTodayIso}.json`; document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
    state.lastBackup = new Date().toISOString(); saveState(); render(); toast("Privacy-safe workboard backup exported");
  }
  function importWorkspace(file) {
    if (!file) return; const reader = new FileReader();
    reader.onload = () => { try {
      const payload = JSON.parse(String(reader.result || ""));
      const compatibleBuildIds = new Set([data.config.buildId, ...(data.config.compatibleBuildIds || [])]);
      if (payload.kind !== "WWHS-VET-COMPLIANCE-WORKBOARD-BACKUP" || (payload.productId && payload.productId !== data.config.productId) || payload.schemaVersion !== 3 || !compatibleBuildIds.has(payload.buildId) || !payload.state || Array.isArray(payload.state) || typeof payload.state !== "object") throw new Error("Unsupported backup");
      const previous = state, localLinks = { ...state.links }, restored = payload.state;
      if (payload.buildId === data.config.buildId) {
        state = normaliseState(restored, localLinks);
      } else {
        const isTermOnePrototype = /2027-term1-prototype/i.test(payload.buildId);
        const restoredOccurrences = isTermOnePrototype ? sanitiseEventOccurrences(restored.eventOccurrences) : [];
        const compatibleIds = new Set((isTermOnePrototype ? [...cycleTasks.filter(task => !task.term || task.term === 1), ...restoredOccurrences.map(occurrenceTask).filter(Boolean)] : tasks).map(task => task.id));
        const compatibleOnly = value => Object.fromEntries(Object.entries(safeObject(value)).filter(([id]) => compatibleIds.has(id)));
        const occurrenceMap = new Map([...restoredOccurrences, ...(state.eventOccurrences || [])].map(item => [item.id, item]));
        const merged = {
          ...state,
          records: { ...compatibleOnly(restored.records), ...state.records },
          assignments: { ...compatibleOnly(restored.assignments), ...state.assignments },
          gaps: { ...safeObject(restored.gaps), ...state.gaps },
          lastBackup: state.lastBackup || boundedString(restored.lastBackup, 40),
          eventOccurrences: [...occurrenceMap.values()]
        };
        state = normaliseState(merged, localLinks);
      }
      if (!saveState()) { state = previous; refreshAllTasks(state.eventOccurrences); return; }
      completionUndo.clear();
      syncRoleFilters(); updateGuidanceToggle(); render(); toast(payload.buildId === data.config.buildId ? "Workboard backup restored; authenticated links stayed on this device" : /2027-term1-prototype/i.test(payload.buildId) ? "Term 1 backup merged; newer full-year work and device links were preserved" : "2026 backup merged; existing 2027 work and authenticated links were preserved");
    } catch (_) { toast("That backup is unsupported or belongs to a different workboard build", "error"); } };
    reader.readAsText(file);
  }
  function resetWorkspace() {
    if (window.WWHS_TEAM_SESSION && !window.WWHS_TEAM_SESSION.allowWrite(data.config.storageKey, freshState())) { toast(window.WWHS_TEAM_SESSION.reason(), "error"); return; }
    if (!state.resetArmed) { state.resetArmed = true; if (!saveState()) { state.resetArmed = false; return; } render(); toast("Nothing cleared yet. Use the red button again to confirm."); return; }
    if (!storageIsCurrent()) return;
    try { browserStorage().removeItem(data.config.storageKey); }
    catch (_) { toast("This browser could not clear saved VET progress. Nothing has been changed.", "error"); return; }
    loadedStorageRaw = null; state = freshState(); completionUndo.clear(); refreshAllTasks([]);
    window.dispatchEvent(new CustomEvent("wwhs:records-updated", { detail: { wing: "vet" } }));
    syncRoleFilters(); updateGuidanceToggle(); location.hash = "#today"; render(); toast("Local workboard data cleared");
  }

  function currentView() {
    const view = (location.hash || (directVetEntry ? "#today" : "#home")).slice(1).split("?")[0];
    if (view.startsWith("task/")) return "task";
    const allowed = ["home", "vet-home", "my-work", "today", "reference", "ai-admin", "cycle-2027", "term1-2027", "term2-2027", "term3-2027", "term4-2027", "year", "workflows", "systems", "issues"];
    if (!allowed.includes(view)) { history.replaceState(null, "", "#home"); return "home"; }
    return view;
  }

  function navigationYear() {
    const year = new URLSearchParams((location.hash || "").split("?")[1] || "").get("year");
    return year === "2026" || year === "2027" ? Number(year) : state.activeCycle === "2027" ? 2027 : 2026;
  }

  function isCycleView(view) { return ["cycle-2027", "term1-2027", "term2-2027", "term3-2027", "term4-2027"].includes(view); }
  function syncCycleRoute(view) {
    if (!isCycleView(view)) return;
    const routeTerm = ({ "term1-2027": 1, "term2-2027": 2, "term3-2027": 3, "term4-2027": 4 })[view];
    let changed = state.activeCycle !== "2027";
    state.activeCycle = "2027";
    if (routeTerm && state.selected2027Term !== routeTerm) { state.selected2027Term = routeTerm; state.selected2027Week = routeTerm === 1 ? 0 : 1; changed = true; }
    if (routeTerm && routeTerm > 1 && state.cycle2027Mode !== "full") { state.cycle2027Mode = "full"; changed = true; }
    const maxWeek = selectedTerm()?.weeks?.length || 10;
    if (state.selected2027Week > maxWeek || (state.selected2027Term !== 1 && state.selected2027Week === 0)) { state.selected2027Week = state.selected2027Term === 1 ? 0 : 1; changed = true; }
    if (changed) saveState();
  }
  function closeNavigation() {
    document.body.classList.remove("nav-open"); document.querySelector(".nav-scrim").hidden = true;
    document.querySelector("[data-action='toggle-nav']")?.setAttribute("aria-expanded", "false");
  }
  function returnDialogFocus(previous) {
    if (!previous) return;
    queueMicrotask(() => {
      if (previous?.isConnected && previous.getClientRects().length) previous.focus();
      else document.getElementById("main-content")?.focus({ preventScroll: true });
    });
  }
  function render(focusMain = false) {
    const view = currentView();
    syncCycleRoute(view);
    const showingTitle = view === "home";
    const showingWelcome = view === "reference" && !state.experience;
    const showingCycle = isCycleView(view) || (view === "year" && navigationYear() === 2027);
    document.title = showingTitle ? "WWHS TAS/VET HUB" : showingCycle ? "Run 2027 · WWHS VET Compliance Workboard" : "WWHS VET Compliance Workboard";
    document.body.classList.toggle("is-title", showingTitle);
    document.getElementById("dashboard-access").hidden = showingTitle;
    const brand = document.querySelector(".brand");
    brand.href = showingTitle ? "#home" : "#vet-home";
    brand.setAttribute("aria-label", showingTitle ? "WWHS TAS/VET Hub home" : "VET dashboard home");
    document.body.classList.toggle("is-welcome", showingWelcome);
    document.body.classList.toggle("is-guided", view === "reference" && state.experience === "guided");
    document.body.classList.toggle("is-cycle-2027", showingCycle);
    document.body.classList.toggle("is-term1", showingCycle);
    document.body.classList.toggle("is-term1-guided", showingCycle && state.cycle2027Mode === "guided");
    document.querySelectorAll(".nav-link, .route-link").forEach(link => {
      const active = !showingTitle && (link.dataset.cycleLink === "2027" ? isCycleView(view) : link.dataset.view === view);
      link.classList.toggle("is-active", active);
      if (active) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
    });
    if (view === "home") renderTitle();
    if (view === "vet-home") renderVetHome();
    if (view === "my-work") route.innerHTML = "";
    if (view === "reference") { if (!state.experience) renderWelcome(); else if (state.experience === "guided") renderGuidedToday(); else renderFullToday(); }
    if (view === "ai-admin") { route.innerHTML = window.WWHS_AI_ADMIN.render(); window.WWHS_AI_ADMIN.bind(route); }
    if (view === "task") {
      let id = ""; try { id = decodeURIComponent(location.hash.slice(6)); } catch (_) {}
      const targetTask = taskById(id);
      const template = eventTemplates.find(item => item.id === id);
      const templateWorkflow = template && data.workflows.find(workflow => cycle2027.interruptWorkflows.includes(workflow.id) && workflow.taskIds.includes(template.canonicalTaskId));
      history.replaceState(null, "", templateWorkflow ? "#workflows" : targetTask && is2027Task(targetTask) ? "#cycle-2027" : "#today");
      render();
      if (targetTask) queueMicrotask(() => openTask(id));
      else if (templateWorkflow) queueMicrotask(() => openWorkflow(templateWorkflow.id, "2027-cycle"));
      else toast("That task was not found. Use search to find the current task.", "error");
    }
    if (view === "today") renderToday(); if (isCycleView(view)) renderCycle2027(); if (view === "year") renderYear(); if (view === "workflows") renderWorkflows(); if (view === "systems") renderSystems(); if (view === "issues") renderIssues();
    if (["today", "reference"].includes(view) || (isCycleView(view) && state.cycle2027Mode === "guided")) route.querySelector(".page")?.insertAdjacentHTML("beforeend", completedTasksPanel());
    closeNavigation();
    if (focusMain) queueMicrotask(() => document.getElementById("main-content")?.focus({ preventScroll: true }));
  }

  document.addEventListener("click", event => {
    if (window.WWHS_TASK_NAVIGATION?.handleClick(event, ({ taskId, link }) => {
      const task = taskById(taskId);
      if (task) { lastTaskTrigger = link; openTask(task.id); return true; }
      const template = eventTemplates.find(item => item.id === taskId);
      const workflow = template && data.workflows.find(item => cycle2027.interruptWorkflows.includes(item.id) && item.taskIds.includes(template.canonicalTaskId));
      if (!workflow) return false;
      lastTaskTrigger = link;
      openWorkflow(workflow.id, "2027-cycle");
      return true;
    })) return;
    const skipLink = event.target.closest(".skip-link");
    if (skipLink) {
      event.preventDefault();
      closeNavigation();
      document.getElementById("main-content")?.focus();
      return;
    }
    const navLink = event.target.closest(".nav-link, .route-link[data-view]");
    if (navLink) { closeNavigation(); if (navLink.hash === location.hash) queueMicrotask(() => document.getElementById("main-content")?.focus({ preventScroll: true })); }
    const target = event.target.closest("[data-action]"); if (!target) return; const action = target.dataset.action;
    if (action === "toggle-nav") { const open = document.body.classList.toggle("nav-open"); target.setAttribute("aria-expanded", String(open)); document.querySelector(".nav-scrim").hidden = !open; }
    if (action === "close-nav") closeNavigation();
    if (action === "toggle-guidance") { state.guidance = !state.guidance; saveState(); updateGuidanceToggle(); toast(state.guidance ? "Plain-English guidance is available inside tasks" : "Guidance hidden for a faster work view"); }
    if (action === "enter-workboard") { titleOpen = false; startOpen = true; state.activeCycle = "2026"; saveState(); location.hash = "#reference"; render(true); }
    if (action === "choose-experience") { startOpen = false; state.experience = target.dataset.experience; state.guidance = state.experience === "guided"; saveState(); updateGuidanceToggle(); render(); }
    if (action === "set-cycle-mode") { state.cycle2027Mode = target.dataset.mode === "full" ? "full" : "guided"; state.guidance = state.cycle2027Mode === "guided"; saveState(); updateGuidanceToggle(); if (state.cycle2027Mode === "guided" && ["year", "term2-2027", "term3-2027", "term4-2027"].includes(currentView())) location.hash = "#cycle-2027"; else render(true); }
    if (action === "select-cycle-term") { const term = Math.max(1, Math.min(4, Number(target.dataset.term) || 1)); state.selected2027Term = term; state.selected2027Week = term === 1 ? 0 : 1; state.cycle2027Mode = "full"; state.activeCycle = "2027"; saveState(); location.hash = `#term${term}-2027`; }
    if (action === "select-cycle-week") { const maxWeek = selectedTerm()?.weeks?.length || 10; state.selected2027Week = Math.max(state.selected2027Term === 1 ? 0 : 1, Math.min(maxWeek, Number(target.dataset.week) || 0)); state.cycle2027Mode = "full"; saveState(); render(true); }
    if (action === "track-work-task") { const detail = describeWorkTask(target.dataset.taskId); if (detail) window.dispatchEvent(new CustomEvent("wwhs:track-task", { detail })); }
    if (action === "complete-task") completeTask(target.dataset.taskId);
    if (action === "undo-complete-task") undoTaskCompletion(target.dataset.taskId);
    if (action === "open-task") { lastTaskTrigger = target; openTask(target.dataset.taskId); }
    if (action === "open-workflow") { lastTaskTrigger = target; openWorkflow(target.dataset.workflowId, target.dataset.cycleContext || (state.activeCycle === "2027" ? "2027-cycle" : "")); }
    if (action === "start-event-occurrence") createEventOccurrence(target.dataset.templateId, target.dataset.workflowId);
    if (action === "open-system") openSystem(target.dataset.systemId, target);
    if (action === "close-dialog") taskDialog.close();
    if (action === "open-settings") { if (taskDialog.open) { lastTaskTrigger = null; taskDialog.close(); } lastSettingsTrigger = target; openSettings(); } if (action === "close-settings") settingsDialog.close();
    if (action === "select-phase") { state.selectedPhase = target.dataset.phase; state.yearSearch = ""; saveState(); renderYear(); }
    if (action === "print") window.print(); if (action === "export-workspace") exportWorkspace(); if (action === "import-workspace") document.getElementById("workspace-import")?.click(); if (action === "reset-workspace") resetWorkspace();
  });
  document.addEventListener("change", event => {
    if (event.target === roleFilter || event.target === mobileRoleFilter) { state.role = event.target.value; syncRoleFilters(); saveState(); render(); }
    if (event.target.matches("[data-task-step]")) {
      const id = event.target.dataset.taskId, previous = state.records[id];
      if (externalReview(taskById(id))) { event.target.checked = true; return; }
      const openForm = taskDialog.open && document.getElementById("task-record-form");
      if (openForm && !taskFormReviewIsCurrent(openForm)) { event.target.checked = Boolean(previous?.stepChecks?.[event.target.dataset.taskStep]); return; }
      const record = { ...getRecord(id), requirements: window.WWHS_TASK_REVIEW.requirements(taskById(id)), stepChecks: { ...getRecord(id).stepChecks, [event.target.dataset.taskStep]: event.target.checked } };
      if (record.status === "not-started" && event.target.checked) record.status = "in-progress";
      if (["completed", "verified"].includes(record.status) && !event.target.checked) { record.status = "in-progress"; record.doneWhenConfirmed = false; }
      state.records[id] = record;
      if (!saveState()) { if (previous) state.records[id] = previous; else delete state.records[id]; event.target.checked = Boolean(previous?.stepChecks?.[event.target.dataset.taskStep]); return; }
      completionUndo.delete(id);
      const form = document.getElementById("task-record-form");
      if (form) { form.elements.status.value = externalReview(taskById(id)) ? EXTERNAL_REVIEW_STATUS : record.status; form.elements.doneWhenConfirmed.checked = Boolean(record.doneWhenConfirmed); }
      render();
    }
    if (event.target.id === "workspace-import") importWorkspace(event.target.files?.[0]);
  });
  document.addEventListener("input", event => {
    if (event.target.id === "year-search") { state.yearSearch = event.target.value; saveState(); const cursor = event.target.selectionStart; renderYear(); const replacement = document.getElementById("year-search"); replacement?.focus(); replacement?.setSelectionRange(cursor, cursor); }
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !document.body.classList.contains("nav-open")) return;
    const toggle = document.querySelector("[data-action='toggle-nav']");
    closeNavigation();
    toggle?.focus();
  });
  document.addEventListener("submit", event => {
    if (event.target.id === "task-record-form") { event.preventDefault(); saveTaskForm(event.target, event.submitter?.value || "save"); }
    if (event.target.id === "settings-form") { event.preventDefault(); saveSettings(event.target); }
    if (event.target.matches("[data-gap-form]")) { event.preventDefault(); saveGapForm(event.target); }
  });
  taskDialog.addEventListener("close", () => { const previous = lastTaskTrigger; lastTaskTrigger = null; returnDialogFocus(previous); });
  settingsDialog.addEventListener("close", () => { const previous = lastSettingsTrigger; lastSettingsTrigger = null; returnDialogFocus(previous); });
  window.addEventListener("hashchange", () => { if (taskDialog.open) { lastTaskTrigger = null; taskDialog.close(); } if (currentView() !== "today") { titleOpen = false; startOpen = false; } render(true); });
  function refreshReviewViews() {
    readReviewState();
    // Keep the open form and its draft intact; its snapshot guards every save.
    if (taskDialog.open && !activeWorkflow) taskFormReviewIsCurrent(document.getElementById("task-record-form"));
    render();
    window.dispatchEvent(new CustomEvent("wwhs:records-updated", { detail: { wing: "vet" } }));
    window.dispatchEvent(new CustomEvent("wwhs:forecast-updated", { detail: { wing: "vet" } }));
  }
  window.addEventListener("wwhs:review-updated", refreshReviewViews);
  window.addEventListener("storage", event => { if (event.key === REVIEW_KEY || event.key === window.WWHS_TASK_REVIEW.INBOX_KEY || event.key === null) refreshReviewViews(); });
  window.addEventListener("focus", () => { if (refreshBoardDate()) render(); });
  window.addEventListener("beforeunload", event => {
    const areas = [taskDialog.open && taskDialog, settingsDialog.open && settingsDialog, ...document.querySelectorAll('[data-gap-form]')].filter(Boolean);
    const hasTextDraft = areas.some(area => [...area.querySelectorAll('textarea,input:not([type="checkbox"]):not([type="file"]):not([type="hidden"])')].some(field => !field.disabled && !field.readOnly && field.value !== field.defaultValue));
    if (hasTextDraft) { event.preventDefault(); event.returnValue = ''; }
  });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && refreshBoardDate()) render(); });
  window.setInterval(() => { if (refreshBoardDate()) render(); }, 60000);
  syncRoleFilters(); updateGuidanceToggle(); render();
})();
