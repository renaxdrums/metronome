/* Native-only counterpart of the approved playlist-sharing.js. Uses the same
 * playlist format and dialog classes; all cloud work uses the account lock. */
import {SHARE_ID_PATTERN,addOrUpdateSharedPlaylist,exportSharePayload} from './playlist-sharing-core.mjs';
import {assertShareSession,readOwnedShares,readShare,createShare,changeShare,
  publicNativeShareLink,parseNativeShareLink} from './android-cloud-sharing.mjs';

const api=window.RENAX_SONGS,storage=window.RENAX_STORAGE;
const coordinator=()=>window.RENAX_NATIVE_SHARE_SESSION;
const dialogs=new Set(),pending=new Map(),revisionMemory=new Map();
let busy=false,activeSession=null,loginReceipt=null;

function snapshot(){
  const session=coordinator()?.snapshot();
  assertShareSession(session,session);
  return session;
}
function assertCurrent(session){
  assertShareSession(session,coordinator()?.snapshot());
}
function same(session){
  try{assertCurrent(session);return true;}catch{return false;}
}
const ownerKey=uid=>'renax-native-share-attempt-v1:'+uid;
const revisionKey=scope=>'renax-native-share-revisions-v1:'+scope;
function objectFromLocal(key) {
  const value=localStorage.getItem(key);
  if(value===null)return Object.create(null);
  const parsed=JSON.parse(value);
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error('État local du partage invalide.');
  return Object.assign(Object.create(null),parsed);
}
function pendingCreation(uid,profileId) {
  const entries=objectFromLocal(ownerKey(uid));
  const existing=entries[profileId];
  if(existing!==undefined&&!SHARE_ID_PATTERN.test(existing))throw Error('Jeton de création local invalide.');
  return existing??null;
}
function rememberCreation(uid,profileId,token) {
  const entries=objectFromLocal(ownerKey(uid));
  if(token===null)delete entries[profileId];
  else entries[profileId]=token;
  // Must succeed before a token can leave this device.
  localStorage.setItem(ownerKey(uid),JSON.stringify(entries));
}
function receivedRevision(session,id) {
  const persisted=objectFromLocal(revisionKey(session.scope))[id];
  if(persisted!==undefined&&(!Number.isSafeInteger(persisted)||persisted<1))
    throw Error('Révision locale du partage invalide.');
  return Math.max(persisted||0,revisionMemory.get(session.scope+':'+id)||0);
}
function rememberRevision(session,id,revision) {
  revisionMemory.set(session.scope+':'+id,revision);
  const entries=objectFromLocal(revisionKey(session.scope));
  entries[id]=Math.max(entries[id]||0,revision);
  localStorage.setItem(revisionKey(session.scope),JSON.stringify(entries));
}
function closeDialog(dialog) {
  dialogs.delete(dialog);
  if(dialog.open)dialog.close();
  dialog.remove();
}
function message(text,buttons=[['Fermer',()=>{}]],session=null) {
  if(session&&!same(session))return null;
  const dialog=document.createElement('dialog');
  dialog.className='song-confirmation';
  dialog.setAttribute('aria-label','Partage RENAX');
  const title=document.createElement('h3');title.textContent='Partage de playlist';
  const note=document.createElement('p');note.className='song-confirm-message';note.textContent=text;
  const actions=document.createElement('div');actions.className='song-confirm-actions';
  const add=([label,action])=>{
    const button=document.createElement('button');button.type='button';button.className='btn';
    button.textContent=label;
    button.onclick=()=>{
      if(session&&!same(session)){closeDialog(dialog);return;}
      closeDialog(dialog);
      try{Promise.resolve(action()).catch(showError);}catch(error){showError(error);}
    };
    actions.append(button);return button;
  };
  for(const entry of buttons)add(entry);
  dialog.append(title,note,actions);
  dialog.addEventListener('cancel',()=>closeDialog(dialog));
  dialog.addEventListener('close',()=>{dialogs.delete(dialog);dialog.remove();});
  document.body.append(dialog);dialogs.add(dialog);dialog.showModal();
  return {dialog,note,actions,add};
}
function showError(error){
  // No token, profile content or account identity in error messages from RPC.
  const known={
    'cloud/resource-exhausted':'Quota de partage atteint. Réessaie plus tard.',
    'cloud/busy':'Une opération cloud est en cours. Réessaie après sa fin.',
    'cloud/permission-denied':'Lien indisponible ou autorisation refusée.',
    'cloud/app-check-unavailable':'Attestation de sécurité indisponible.',
    'cloud/network':'Connexion cloud indisponible. Réessaie plus tard.',
    'cloud/stale-session':'Le compte ou la session a changé.',
  };
  const text=known[error?.code]||error?.message||'Réessaie plus tard.';
  message('Partage indisponible : '+text);
}
function currentProfile(id){return api.library.profiles.find(p=>p.id===id);}
function playing(){try{return isPlaying||!!api.preparing;}catch{return !!api.preparing;}}
const editing=()=>Boolean(document.activeElement?.closest?.('#songPane')&&
  document.activeElement?.matches?.('input,textarea,select,[contenteditable="true"]'));
function online(){if(!navigator.onLine)throw Error('Hors connexion. Les playlists locales sont conservées.');}
async function exclusive(session,action){
  if(busy)throw Error('Une opération de partage est en cours.');
  online();assertCurrent(session);
  busy=true;
  try{
    const result=await coordinator().run(session,action);
    assertCurrent(session);
    return result;
  }finally{busy=false;}
}

function latestPayload(profileId,session){
  assertCurrent(session);
  if(!api.flushPending())throw Error('Une sauvegarde locale est en attente.');
  const source=currentProfile(profileId);
  if(!source||profileId.startsWith('shared_'))throw Error('Playlist originale introuvable.');
  return {payload:exportSharePayload(source,api.validateLibrary),name:source.name};
}

async function publish(profileId,session){
  if(!session.uid)throw Error('Connecte-toi pour publier une playlist.');
  const result=await exclusive(session,async (live,call,check)=>{
    latestPayload(profileId,live);
    // Always perform a complete authoritative scan, also after a lost ack.
    const all=await readOwnedShares(call,live,check);
    check(live);
    const previous=pendingCreation(live.uid,profileId);
    let known=previous?all.find(row=>row.shareId===previous):null;
    if(known&&known.profileId!==profileId)throw Error('Lien de création incompatible.');
    if(known?.revoked){
      // An explicitly revoked token is terminal, never resurrect or reuse it.
      rememberCreation(live.uid,profileId,null);
      known=null;
    }
    const existing=known||all.find(row=>!row.revoked&&row.profileId===profileId);
    const current=latestPayload(profileId,live);
    // Edits during the scan are allowed; publish the latest confirmed local value.
    if(existing){
      await changeShare(call,live,check,existing.shareId,profileId,current.payload,false);
      check(live);rememberCreation(live.uid,profileId,null);
      return {id:existing.shareId,name:current.name};
    }
    if(all.length>=100)throw Error('Limite de 100 liens de partage atteinte pour ce compte.');
    const token=previous&&!all.some(row=>row.shareId===previous)?previous:crypto.randomUUID().replace(/-/g,'');
    if(!SHARE_ID_PATTERN.test(token))throw Error('Impossible de créer un identifiant sûr.');
    // Never allocate a second token after any uncertain result: on retry scan
    // the owner first. A failed storage write prevents sending a new token.
    rememberCreation(live.uid,profileId,token);
    await createShare(call,live,check,token,profileId,current.payload);
    check(live);rememberCreation(live.uid,profileId,null);
    return {id:token,name:current.name};
  });
  assertCurrent(session);
  linkDialog(publicNativeShareLink(result.id),result.name,profileId,result.id,session);
}
async function revoke(profileId,id,session){
  await exclusive(session,async(live,call,check)=>{
    const rows=await readOwnedShares(call,live,check);
    check(live);
    const row=rows.find(value=>value.shareId===id);
    if(!row||row.profileId!==profileId)throw Error('Lien introuvable.');
    // An uncertain earlier revoke is confirmed by owner metadata, not by a
    // denied public read (revoked documents cannot be fetched publicly).
    if(!row.revoked)await changeShare(call,live,check,id,profileId,null,true);
    check(live);
    if(pendingCreation(live.uid,profileId)===id)rememberCreation(live.uid,profileId,null);
  });
  assertCurrent(session);
}
function linkDialog(url,name,profileId,id,session) {
  const view=message('Lien publié. Toute personne ayant ce lien peut consulter la playlist. Pour publier tes modifications, utilise de nouveau le partage de cette playlist.',[],session);
  if(!view)return;
  const {dialog,note,actions}=view;
  const input=document.createElement('input');input.type='text';input.readOnly=true;
  input.className='song-name-input';input.value=url;input.setAttribute('aria-label','Lien de la playlist');
  note.after(input);
  const linkButton=(label,fn)=>{
    const button=document.createElement('button');button.className='btn';button.type='button';button.textContent=label;
    button.onclick=()=>{
      if(!same(session)){closeDialog(dialog);return;}
      Promise.resolve().then(()=>{assertCurrent(session);return fn();}).catch(showError);
    };
    actions.append(button);
  };
  linkButton('Partager',async()=>{
    try{if(navigator.share)await navigator.share({title:name,url});else throw Error('Partage système indisponible');}
    catch(error){if(error.name!=='AbortError'&&same(session))input.select();}
  });
  linkButton('Copier le lien',async()=>{
    try{await navigator.clipboard.writeText(url);if(same(session))note.textContent='Lien copié.';}
    catch{if(same(session)){input.focus();input.select();note.textContent='Sélectionne et copie le lien.';}}
  });
  linkButton('Désactiver ce lien',()=>{
    message('Ce lien ne pourra plus être ouvert. Les copies locales resteront intactes.',[
      ['Désactiver',async()=>{await revoke(profileId,id,session);closeDialog(dialog);message('Lien désactivé.',undefined,session);}],
      ['Annuler',()=>{}]
    ],session);
  });
  linkButton('Fermer',()=>closeDialog(dialog));
}

function chooser(profileId) {
  const session=snapshot();
  const profile=currentProfile(profileId);
  const buttons=[];
  if(profile&&profileId.startsWith('shared_')&&SHARE_ID_PATTERN.test(profileId.slice(7))){
    buttons.push(['Actualiser cette playlist',()=>importToken(profileId.slice(7),session)]);
  }else if(profile&&!profileId.startsWith('shared_')){
    if(session.uid)buttons.push(['Publier / actualiser',()=>publish(profileId,session)]);
    else buttons.push(['Connexion',()=>window.RENAX_BACKUP?.openChoices()]);
  }
  buttons.push(['Recevoir un lien',()=>openImport(session)],['Annuler',()=>{}]);
  message(session.uid?'Publie la version actuelle de ta playlist ou reçois un lien RENAX. Les actualisations se font à la demande.':
    'Connecte-toi pour publier une playlist. Tu peux recevoir un lien et conserver une copie locale.',buttons,session);
}
function openReceivedPlaylists(){
  window.RENAX_WORKSPACE?.go('tracks');
  api.restoreNavigation({pane:'songs',view:'playlists',profile:api.library.activeProfile});
}
function defer(document,id,session,navigate) {
  const previous=pending.get(id);
  if(!previous&&pending.size>=8)
    throw Error('Trop de réceptions différées. Termine la lecture puis réessaie.');
  if(previous&&same(previous.session)&&previous.document.revision>document.revision){
    if(navigate)previous.navigate=true;
    return;
  }
  pending.set(id,{document,session,navigate:Boolean(navigate||previous?.navigate&&same(previous.session))});
}
async function apply(document,id,session,navigate=false){
  assertCurrent(session);
  if(storage.readOnly)throw Error('Sauvegarde locale en lecture seule.');
  if(playing()||editing()){defer(document,id,session,navigate);return 'deferred';}
  await storage.ready;
  assertCurrent(session);
  if(storage.readOnly)throw Error('Sauvegarde locale en lecture seule.');
  if(playing()||editing()){defer(document,id,session,navigate);return 'deferred';}
  if(!api.flushPending())throw Error('Une sauvegarde locale est en attente. Mise à jour différée.');
  assertCurrent(session);
  const rawToken=storage.rawToken;
  // Original shared core verifies the payload and full library. Keep an
  // independent per-scope monotonic revision because its pure merge compares
  // content but intentionally does not store remote revision metadata.
  const prior=receivedRevision(session,id);
  if(document.revision<prior){
    if(navigate&&currentProfile('shared_'+id))openReceivedPlaylists();
    return 'unchanged';
  }
  // An equal server revision may still repair a locally restored older copy.
  const changed=addOrUpdateSharedPlaylist(api.library,document,id,api.validateLibrary);
  assertCurrent(session);
  if(storage.rawToken!==rawToken||playing()||editing()){defer(document,id,session,navigate);return 'deferred';}
  if(changed.changed){
    storage.write(changed.library);
    api.replaceLibrary(changed.library,true);
    rememberRevision(session,id,document.revision);
    window.dispatchEvent(new CustomEvent('renax-share-updated',{detail:{shareId:id,added:changed.added}}));
  }else rememberRevision(session,id,document.revision);
  if(navigate)openReceivedPlaylists();
  return changed.changed?'updated':'unchanged';
}
function reportApply(result,session){
  if(result==='deferred')message('La réception sera appliquée après la lecture ou la saisie en cours.',undefined,session);
  else message(result==='updated'?'Playlist ajoutée ou actualisée.':'Cette playlist est déjà présente dans tes playlists.',undefined,session);
}
async function importToken(id,session) {
  const document=await exclusive(session,(live,call,check)=>readShare(call,live,check,id));
  assertCurrent(session);
  const hasLocal=api.library.profiles.some(profile=>profile.songs.length>0||profile.name!=='Mon profil');
  if(!session.uid&&!hasLocal){
    message('Comment veux-tu recevoir cette playlist ?',[
      ['Utiliser en local',async()=>reportApply(await apply(document,id,session,true),session)],
      ['Se connecter',()=>{
        // Only this explicit guest choice carries a link forward. Never
        // transmit the fetched document across accounts; fetch afresh and ask
        // again before applying into the selected account.
        loginReceipt={id,expires:Date.now()+120000};
        window.RENAX_BACKUP?.openChoices();
      }],
      ['Annuler',()=>{}]
    ],session);
    return;
  }
  reportApply(await apply(document,id,session,true),session);
}
function importLink(url) {
  const id=parseNativeShareLink(url);
  if(!id)throw Error('Lien RENAX invalide.');
  return importToken(id,snapshot());
}
function openImport(session=snapshot()){
  assertCurrent(session);
  const view=message('Colle le lien officiel RENAX de la playlist. Cette action ajoute ou actualise ta copie locale.',[],session);
  if(!view)return;
  const {dialog,note,add}=view;
  const input=document.createElement('input');
  input.type='url';input.inputMode='url';input.className='song-name-input';
  input.setAttribute('aria-label','Lien RENAX');input.placeholder='Lien RENAX';
  note.after(input);
  add(['Recevoir',()=>importLink(input.value)]);
  add(['Annuler',()=>{}]);
}
function accountChanged() {
  let session;
  try{session=snapshot();}catch{
    for(const dialog of [...dialogs])closeDialog(dialog);
    pending.clear();activeSession=null;return;
  }
  if(activeSession&&!same(activeSession)){
    for(const dialog of [...dialogs])closeDialog(dialog);
    pending.clear();
  }
  activeSession=session;
  if(loginReceipt&&Date.now()>loginReceipt.expires)loginReceipt=null;
  if(session.uid&&loginReceipt){
    const receipt=loginReceipt;loginReceipt=null;
    message('Recevoir la playlist dans le compte actuellement connecté ?',[
      ['Recevoir',()=>importToken(receipt.id,session)],['Annuler',()=>{}]
    ],session);
  }
}
async function flushPending(){
  if(playing()||editing()||busy)return;
  for(const [id,value] of pending){
    pending.delete(id);
    if(!same(value.session))continue;
    try{await apply(value.document,id,value.session,value.navigate);}
    catch(error){if(same(value.session))showError(error);}
  }
}
window.RENAX_PLAYLIST_SHARING={
  share(profileId){try{chooser(profileId);}catch(error){showError(error);}},
  importLink(url){try{return importLink(url).catch(showError);}catch(error){showError(error);return Promise.resolve();}},
  openImport(){try{openImport();}catch(error){showError(error);}}
};
window.addEventListener('renax-cloud-account-ready',accountChanged);
window.addEventListener('renax-storage',accountChanged);
setInterval(flushPending,1200);
// Manual network reads/writes only: no onSnapshot or frequent polling on Spark.
await storage.ready;accountChanged();
