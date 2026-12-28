/* Native account controller; only injected into the generated Gradle APK assets. */
function markNativeReady(value){
  const next=Boolean(value);
  if(window.__renaxCloudAccountReady===next)return;
  window.__renaxCloudAccountReady=next;
  window.dispatchEvent(new Event('renax-cloud-account-ready'));
}
markNativeReady(false);
const nativeReady=()=>window.__renaxCloudAccountReady===true;
const busyCloud=()=>running||authBusy||shareGate.busy;
let shareDeferredSync=false;
// Do not expose a just-loaded user library until a fresh native snapshot
// confirms the same identity. A failed rollback leaves Track quarantined;
// the other local metronome modules remain usable.
let scopeQuarantine=null;
function quarantineScope(on){
  if(on){
    if(scopeQuarantine)return;
    scopeQuarantine=[];
    // backupAccount may be moved to the independent direct account dialog.
    // Hide both parent locations and prevent opening/using the independent
    // account button while a not-yet-verified user's data is materialized.
    for(const id of ['songsRoot','directAccountDialog','backupAccount','directAccountBtn']){
      const root=document.getElementById(id);
      if(root){scopeQuarantine.push({root,visibility:root.style.visibility,inert:root.inert});root.style.visibility='hidden';root.inert=true;}
    }
  }else if(scopeQuarantine){
    for(const {root,visibility,inert} of scopeQuarantine){root.style.visibility=visibility;root.inert=inert;}
    scopeQuarantine=null;
  }
}
async function rollbackGuest(){
  try{
    if(!api.flushPending())throw Error('Sauvegarde locale en attente.');
    await storage.switchScope('guest',blank());
    if(storage.scope!=='guest'||!storage.healthy)throw Error('Retour local incomplet.');
    account=null;quarantineScope(false);
  }catch{quarantineScope(true);}
}
function cloudFailure(code,message){return Object.assign(new Error(message),{code});}
function invalidateIdentity(){
  ++generation;
  nativeGeneration=null;
  verifiedRemote=null;
  lastRemoteScan=0;
  confirmed=false;
  clearTimeout(timer);
  markNativeReady(false);
}
function getSession(){
  return {uid:account?.uid??null,generation:nativeGeneration,token:generation,scope:storage.scope,ready:nativeReady()};
}
const assertCurrent=session=>assertSession(session,getSession());
// Native shares (including guest public reads) must use the same one-operation
// lock as authentication and backups. Never expose raw account credentials.
const shareSnapshot=()=>({...getSession(),ready:nativeReady()&&!scopeQuarantine&&storage.healthy&&!deferred});
const shareGate=createNativeShareGate({
  snapshot:shareSnapshot,
  accountBusy:()=>running||authBusy,
  checkStatus:async()=>{
    if(!await settleStatus(await call('status',{})))throw cloudFailure('cloud/stale-session','La session de partage est indisponible.');
  },
  call,
  onBusy:active=>{
    if(!active&&shareDeferredSync){
      shareDeferredSync=false;
      if(account&&nativeReady())queue();
    }
    renderPanel();
  },
  onError:error=>{
    if(['cloud/stale-session','cloud/invalid-response','cloud/transport','cloud/timeout','cloud/deadline','cloud/unavailable'].includes(error?.code)){
      invalidateIdentity();
      // Recover via the controller, not an overlapping RPC.
      clearTimeout(timer);
      timer=setTimeout(()=>refreshIdentity(),1500);
    }
  },
});
window.RENAX_NATIVE_SHARE_SESSION=Object.freeze({snapshot:shareGate.snapshot,run:shareGate.run});

const verifiedForAccount=()=>Boolean(account&&nativeReady()&&verifiedRemote?.uid===account.uid&&verifiedRemote?.generation===nativeGeneration&&verifiedRemote?.token===generation&&storage.scope==='user:'+account.uid);
async function settleStatus(raw,{forceRemember=false}={}){
  const status=validateStatus(raw);
  if(status.busy||!status.available){
    invalidateIdentity();
    say(status.busy?'Opération de compte en cours':'Compte en ligne indisponible');
    return false;
  }
  const user=status.account,uid=user?.uid??null,oldUid=account?.uid??null;
  const target=user?'user:'+uid:'guest';
  const changed=!nativeReady()||oldUid!==uid||nativeGeneration!==status.generation||storage.scope!==target||Boolean(scopeQuarantine);
  const detailsChanged=core.canonical(account)!==core.canonical(user);
  if(changed) {
    invalidateIdentity();
    if(storage.scope!==target||scopeQuarantine){
      quarantineScope(true);
      try{
        if(!api.flushPending())throw Error('Sauvegarde locale en attente.');
        await storage.switchScope(target,blank());
        if(storage.scope!==target||!storage.healthy)throw Error('Changement de compte incomplet.');
        const refreshed=validateStatus(await call('status',{}));
        if(refreshed.busy||!refreshed.available||refreshed.generation!==status.generation||
          (refreshed.account?.uid??null)!==uid)throw cloudFailure('cloud/stale-session','La session a changé pendant le changement de compte.');
        raw=refreshed;
      }catch(error){await rollbackGuest();throw error;}
      quarantineScope(false);
    }
  }
  if(forceRemember||firstStatus||user)remember=raw.remember;
  firstStatus=false;
  account=raw.account;
  nativeGeneration=raw.generation;
  if(changed&&uid!==oldUid)guestRecoveryUid=uid;
  else if(changed&&uid&&guestRecoveryUid===null&&storage.state?.importDecisions?.nativeGuestRecovery!==true)guestRecoveryUid=uid;
  markNativeReady(true);
  if(changed)say(account?'Compte connecté · synchronisation en attente':'Sauvegardé sur cet appareil');
  else if(detailsChanged)renderPanel();
  return true;
}
async function refreshIdentity({schedule=true}={}){
  if(busyCloud())return false;
  authBusy=true;
  const previousGeneration=generation;
  try{
    await ready();
    if(!await settleStatus(await call('status',{})))return false;
    if(schedule&&account&&previousGeneration!==generation)queue();
    return true;
  }catch(error){invalidateIdentity();say('Compte en ligne indisponible',friendly(error));return false;}
  finally{authBusy=false;renderPanel();}
}
function automaticRecovery(session){
  assertCurrent(session);
  if(guestRecoveryUid!==session.uid||playing()||deferred)return;
  const guestBeforeSignIn=guestLibraryForAutomaticRecovery();
  const otherAccountCopies=Object.keys(localStorage).some(key=>key.startsWith('renax-index2-store-v1:user:')&&key!=='renax-index2-store-v1:user:'+session.uid);
  const guestAutoOwner=localStorage.getItem(guestAutoOwnerKey);
  const accountState=storage.state;
  if(guestBeforeSignIn&&(guestAutoOwner===session.uid||!guestAutoOwner&&!otherAccountCopies)){
    api.validateLibrary(guestBeforeSignIn);
    const next=core.mergeLibraries(accountState.library,guestBeforeSignIn);
    api.validateLibrary(next);
    if(core.canonical(next)!==core.canonical(accountState.library)){
      storage.write(next);
      // Retain original guest edit dates after the full server scan.
      const guest=storage.guestState(),state=storage.state;
      const flattened=core.flatten(next);
      for(const [id,record] of Object.entries(guest?.pending||{})){
        const existing=accountState.pending[id]||accountState.base[id];
        if(id.startsWith('song_')&&flattened[id]!==undefined&&(!existing||(record.modifiedAt||core.operationTime(record.operationId)||0)>(existing.modifiedAt||core.operationTime(existing.operationId)||existing.updatedAt||0))){
          state.pending[id]={...record,expected:state.base[id]?.revision||0};
        }
      }
      state.library=validatedLibrary(state);
      storage.update(state);storage.reconcile();
    }
    // Claim only after durable local recovery. Existing user-scope copies
    // prevent another account's automatic import even if this receipt fails.
    if(!guestAutoOwner)localStorage.setItem(guestAutoOwnerKey,session.uid);
  }
  const receipt=storage.state;
  receipt.importDecisions.nativeGuestRecovery=true;
  storage.update(receipt);
  guestRecoveryUid=null;
}
async function sync(forceScan=false){
  if(!account||!nativeReady()||!storage.healthy)return;
  if(shareGate.busy){shareDeferredSync=true;return;}
  if(busyCloud())return;
  if(!navigator.onLine){say('Hors connexion');return;}
  running=true;confirmed=false;say('Synchronisation en cours');
  let session=null;
  try{
    // The local status snapshot is cheap and independently scope-checked.
    if(!await settleStatus(await call('status',{}))||!account)return;
    session=getSession();assertCurrent(session);
    // A verified, recent account snapshot is sufficient for local edits:
    // native transactions still check the current per-record server revision.
    // Manual refresh, deferred recovery, a new identity and the regular scan
    // always use the full, validated server snapshot before uploading.
    const needsScan=forceScan===true||!verifiedForAccount()||
      (guestRecoveryUid===session.uid&&!playing()&&!deferred)||
      Date.now()-lastRemoteScan>=5*60*1000;
    if(needsScan){
      verifiedRemote=null;
      const records=await readAllRecords(call,session,assertCurrent);
      assertCurrent(session);
      if(!api.flushPending())throw Error('Sauvegarde locale en attente.');
      // Never materialize or upload a partial scan.
      const merged=core.mergeRemote(storage.state,records);
      deferApply(merged);
      verifiedRemote={uid:session.uid,generation:session.generation,token:session.token};
      lastRemoteScan=Date.now();
      automaticRecovery(session);
    }else if(!api.flushPending())throw Error('Sauvegarde locale en attente.');
    for(const id of Object.keys(storage.state.pending)){
      assertCurrent(session);
      const pending=storage.state.pending[id];if(!pending)continue;
      const result=await commitRecord(call,session,assertCurrent,id,pending,device);
      assertCurrent(session);
      if(!api.flushPending())throw Error('Sauvegarde locale en attente.');
      const nextState=storage.state;
      let next=nextState;
      if(result.conflict)next=core.mergeRemote(next,{[id]:result.conflict});
      else{
        // A newer local edit during the transaction stays pending and is
        // rebased on the committed server revision.
        next.base[id]=result.record;
        if(next.pending[id]?.operationId===pending.operationId)delete next.pending[id];
        else if(next.pending[id])next.pending[id].expected=result.record.revision;
      }
      if(playing())storage.update(next);else deferApply(next);
    }
    retry=0;confirmed=!Object.keys(storage.state.conflicts).length&&!Object.keys(storage.state.pending).length;
    if(Object.keys(storage.state.conflicts).length)say('Conflit à résoudre');
    else if(Object.keys(storage.state.pending).length)queue();
    else say('Synchronisé');
  }catch(error){
    confirmed=false;
    const code=error?.code||'';
    if(['cloud/stale-session','cloud/invalid-response','cloud/transport','cloud/timeout','cloud/unavailable'].includes(code))invalidateIdentity();
    say(navigator.onLine?'Modifications locales en attente':'Hors connexion',friendly(error));
    clearTimeout(timer);
    // Keep every unacknowledged operation in the durable outbox. Throttle
    // quota failures and avoid a repeated complete scan on an unavailable bridge.
    const delay=['cloud/resource-exhausted','cloud/permission-denied','cloud/app-check-unavailable'].includes(code)?5*60*1000:Math.min(60000,1500*2**Math.min(retry++,6));
    timer=setTimeout(()=>{if(nativeReady())sync();else refreshIdentity();},delay);
  }finally{running=false;renderPanel();}
}
async function authAction(op,args={}){
  if(!nativeReady()||busyCloud())throw cloudFailure('cloud/busy','Une opération de compte est déjà en cours. Réessayez.');
  const expectedUid=account?.uid??null,expectedGeneration=nativeGeneration;
  authBusy=true;
  let dispatched=false;
  try{
    if(!api.flushPending())throw Error('Sauvegarde locale en attente.');
    if(!await settleStatus(await call('status',{}))||
      (account?.uid??null)!==expectedUid||nativeGeneration!==expectedGeneration)
      throw cloudFailure('cloud/stale-session','Le compte a changé. Réessayez.');
    // An explicit logout may have succeeded natively even if its reply is
    // lost or Credential Manager is still busy. Never expose the previous
    // account's Track data until a settled native identity is confirmed.
    // Ordinary network/App Check failure is not a logout and keeps local use.
    if(op==='signOut'&&expectedUid!==null)quarantineScope(true);
    invalidateIdentity();
    dispatched=true;
    const result=await call(op,args);
    if(await settleStatus(result,{forceRemember:true})){
      if(op==='resetPassword')say(message,'Si cette adresse dispose d’un compte, un message de réinitialisation lui sera envoyé.');
      if(result.warning)say(message,friendly({code:result.warning}));
    }
  }catch(error){
    if(dispatched){
      try{await settleStatus(await call('status',{}),{forceRemember:true});}catch{invalidateIdentity();}
    }else if(error?.code==='cloud/stale-session')invalidateIdentity();
    say(message,friendly(error));
  }finally{
    authBusy=false;
    if(account&&nativeReady())queue();
    renderPanel();
  }
}
async function authenticate(method,creating=false){
  const email=document.getElementById('backupEmail')?.value.trim();
  const passwordInput=document.getElementById('backupPassword'),password=passwordInput?.value;
  if(passwordInput)passwordInput.value='';
  if(method==='email')await authAction(creating?'createEmail':'signInEmail',{email,password,remember});
  else if(method==='google'){if(account)await authAction('googleLink',{});else await authAction('googleSignIn',{remember});}
}
function confirmAccountDeletion(){say(message,'La suppression du compte est temporairement indisponible dans cette application.');}
