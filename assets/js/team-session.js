(function (root) {
  'use strict';
  const browserStorage = () => root.WWHS_STORAGE || localStorage;
  const KEY='wwhs-team-handover:v1', JOURNAL='wwhs-team-handover-journal:v1';
  const VET='wwhs-vet-compliance-workboard:v3', TAS='wwhs-head-teacher-tas-workboard:v2', REVIEW='wwhs-task-register-review:v1', INBOX='morning-launchpad-summary:v1';
  const fields=['taskKey','title','action','noteText','workstream','origin','forecast','taskHelp','progressOverride','sectionOverride','createdOn','lastActionOn','personal','priority','nextAction','dueDate','eventDate','followUpDate','dateNote','owner','waitingOn','instruction','reason','score','group','status','dependsOn','dirty'];
  function sort(value) {if(Array.isArray(value))return value.map(sort);if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(key=>[key,sort(value[key])]));return value;}
  const canonical=value=>JSON.stringify(sort(value));
  const scopeKey=scope=>`wwhs-team-handover:${scope}:v1`;
  const defaultScope=()=>root.document?.documentElement?.dataset?.workspace==='tas'?'tas':'vet';
  function read(scope=defaultScope()) {
    try {const raw=browserStorage().getItem(scopeKey(scope))??browserStorage().getItem(KEY);if(!raw)return {managed:false};const state=JSON.parse(raw);if(state?.version!==1||!state.lastFile?.workspaceId||!Number.isInteger(state.lastFile.revision))throw Error();return {...state,managed:true};}
    catch{return {managed:true,blocked:true};}
  }
  const bootSessions=Object.fromEntries(['vet','tas'].map(scope=>[scope,read(scope).active?.id||null]));
  const unified=()=>root.document?.documentElement?.dataset?.backupMode==='workspace';
  function hasJournal(){try{return browserStorage().getItem(JOURNAL)!==null||browserStorage().getItem('morning-launchpad-restore:v1')!==null||browserStorage().getItem('wwhs-workspace-restore:v1')!==null;}catch{return true;}}
  function isEditing(scope=defaultScope()) {
    const state=read(scope);
    if(hasJournal())return false;
    if(unified())return true;
    return !state.managed||!state.blocked&&state.active?.phase==='editing'&&state.active.id===bootSessions[scope];
  }
  function isTeamItem(item){return item&&['vet','tas'].includes(item.origin?.wing)&&item.workstream===item.origin.wing&&item.personal!==true&&typeof item.taskKey==='string'&&item.taskKey.startsWith(`workboard:${item.origin.wing}:`);}
  function operational(key,value,scope) {
    const state=typeof value==='string'?JSON.parse(value):value||{};
    if(key===VET&&scope==='tas'||key===TAS&&scope==='vet')return null;
    if(key===VET)return {records:state.records||{},assignments:state.assignments||{},gaps:state.gaps||{},eventOccurrences:state.eventOccurrences||[],carryForward:state.carryForward||{}};
    if(key===TAS)return {records:state.records||{},weekly:state.weekly||{},eventOccurrences:state.eventOccurrences||{},scheduleOverrides:state.scheduleOverrides||{},carryForward:state.carryForward||{}};
    if(key===REVIEW)return Object.fromEntries(Object.entries(state.records||{}).filter(([id])=>!scope||id.startsWith(`${scope}:`)));
    if(key===INBOX)return {items:(state.items||[]).filter(item=>isTeamItem(item)&&(!scope||item.origin.wing===scope)).map(item=>{
      const shared=Object.fromEntries(fields.map(field=>[field,item[field]]));
      shared.dependsOn=(item.dependsOn||[]).filter(key=>/^workboard:(vet|tas):.+/.test(key));
      shared.dirty=(item.dirty||[]).filter(key=>fields.includes(key));
      if(shared.taskHelp)shared.taskHelp={...shared.taskHelp,links:[]};
      return shared;
    }).sort((a,b)=>a.taskKey.localeCompare(b.taskKey)),workboardImports:(state.workboardImports||[]).filter(id=>!scope||id.startsWith(`${scope}:`))};
    return null;
  }
  function reason(scope=defaultScope()) {
    const state=read(scope);
    try{if(browserStorage().getItem('wwhs-workspace-restore:v1')!==null)return 'A complete backup needs recovery. Open the shared backup panel to continue.';}catch{}
    try{if(browserStorage().getItem('morning-launchpad-restore:v1')!==null)return 'A Launchpad backup is being opened or needs recovery. Open Launchpad before saving shared progress.';}catch{}
    if(hasJournal())return 'A handover was interrupted. Open Team handover to recover it before saving.';
    if(state.blocked)return 'Your shared backup record could not be read. Open Team handover to check it before saving.';
    if(state.active&&state.active.id!==bootSessions[scope])return 'The team session changed in another tab. Keep any draft text, then reload this page.';
    if(state.active?.phase==='exporting')return 'A backup is being saved. Finish saving, or choose Return to editing on the backup page.';
    return 'This copy is view-only. Use Open backup, choose the latest shared file, then Open for editing.';
  }
  function allowWrite(key,next) {
    // Shared inbox/review writes may affect either area. Check each changed
    // slice independently so a view-only VET copy cannot block TAS work.
    if(!hasJournal()){
      try{
        for(const scope of ['vet','tas']){
          if(key===VET&&scope==='tas'||key===TAS&&scope==='vet')continue;
          if(isEditing(scope))continue;
          if(!read(scope).blocked&&canonical(operational(key,browserStorage().getItem(key),scope))===canonical(operational(key,next,scope)))continue;
          root.dispatchEvent(new CustomEvent('wwhs:team-write-blocked',{detail:{message:reason(scope),scope}}));return false;
        }
        return true;
      }catch{}
    }
    root.dispatchEvent(new CustomEvent('wwhs:team-write-blocked',{detail:{message:reason()}}));return false;
  }
  root.WWHS_TEAM_SESSION=Object.freeze({KEY,JOURNAL,scopeKey,read,isEditing,isTeamItem,allowWrite,reason});
})(typeof window==='object'?window:globalThis);
