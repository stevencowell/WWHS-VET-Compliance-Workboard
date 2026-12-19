import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {KEYS, snapshot, createBackup, parseBackup, buildImportPlan} from '../assets/js/team-handover-core.mjs';
import {hasProgressChanges} from '../assets/js/team-exit-guard.mjs';
import {captureWorkspace, createWorkspaceBackup, parseWorkspaceBackup} from '../assets/js/workspace-backup.mjs';

const markers={
  vet:{task:2027,'2027-event-sample-1':2028},
  tas:{'task::2026':2027,'task::2027':2028,'weekly-scan-2::2026-12-14':2027,'event::event-one':2027}
};
function fixture(maps={}){
  const data={
    [KEYS.vet]:{schemaVersion:3,role:'htvet',records:{task:{status:'waiting',exceptionSummary:'Keep VET note',stepChecks:{0:true}}},carryForward:maps.vet},
    [KEYS.tas]:{schemaVersion:2,mode:'guided',records:{'task::2026':{status:'in-progress',exceptionReason:'Keep TAS note',steps:{0:true}}},carryForward:maps.tas},
    [KEYS.review]:{version:1,records:{'tas:2026:other':{completed:true,reviewedOn:'2026-12-17'}}}
  };
  return {getItem:key=>JSON.stringify(data[key])??null};
}
const backup=(storage,scope)=>createBackup({snapshot:snapshot(storage),editor:'Test',scope});

test('carry forward survives complete and scoped backups without changing progress or sign-offs',async()=>{
  const source=fixture(markers),original=fixture(),before=snapshot(original),after=snapshot(source);
  assert.equal(hasProgressChanges(before,snapshot(fixture({vet:{},tas:{}}))),false);
  const full=await captureWorkspace(source,{read:async()=>null});
  const restored=await parseWorkspaceBackup(JSON.stringify(await createWorkspaceBackup(full)));
  assert.deepEqual(restored.data,full);
  for(const wing of ['vet','tas']){
    const other=wing==='vet'?'tas':'vet';
    assert.equal(hasProgressChanges(before,snapshot(fixture({[wing]:markers[wing]}))),true);
    const parsed=parseBackup(JSON.stringify(backup(source,wing)));
    assert.deepEqual(parsed.data[wing].carryForward,markers[wing]);
    assert.equal(parsed.data[other].carryForward,undefined);
    const stale=fixture({vet:{stale:2027},tas:{'stale::2026':2027}});
    for(const file of [parsed,backup(original,wing)]){
      const plan=buildImportPlan(stale,file,{firstConnection:true});
      assert.equal(plan.after[KEYS[other]],stale.getItem(KEYS[other]));
      assert.deepEqual(snapshot(plan.after)[wing],file===parsed?after[wing]:before[wing]);
      assert.deepEqual(snapshot(plan.after).review,before.review);
      const local=JSON.parse(plan.after[KEYS[wing]]);
      assert.equal(wing==='vet'?local.role:local.mode,wing==='vet'?'htvet':'guided');
    }
  }
});

test('malformed markers cannot be saved or restored as valid progress',()=>{
  for(const wing of ['vet','tas']){
    const file=backup(fixture(),wing);
    for(const invalid of [null,[],{'':2027},{constructor:2027},{task:'2027'},{task:2027.5},{task:2000},{task:10000}]){
      file.data[wing].carryForward=invalid;
      assert.throws(()=>parseBackup(file));
      assert.throws(()=>snapshot(fixture({[wing]:invalid})));
    }
  }
});

test('view-only copies block carry forward changes, including removal',()=>{
  const script=readFileSync(new URL('../assets/js/team-session.js',import.meta.url),'utf8');
  const meta=JSON.stringify({version:1,lastFile:{workspaceId:'test',revision:1}});
  const localStorage={getItem:key=>key===KEYS.metadata?meta:fixture(markers).getItem(key)};
  const window={dispatchEvent(){}};
  vm.runInNewContext(script,{window,localStorage,CustomEvent:class{}});
  for(const wing of ['vet','tas']){
    const key=KEYS[wing],state=JSON.parse(localStorage.getItem(key));
    assert.equal(window.WWHS_TEAM_SESSION.allowWrite(key,state),true);
    assert.equal(window.WWHS_TEAM_SESSION.allowWrite(key,{...state,carryForward:{}}),false);
    assert.equal(window.WWHS_TEAM_SESSION.allowWrite(key,{...state,carryForward:{...markers[wing],extra:2027}}),false);
  }
});
