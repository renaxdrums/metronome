/*
 * Native-only sharing contract. All RPCs stay inside the authenticated native
 * port and are checked against the exact document/account scope before and
 * after each await. No web Firebase SDK, storage, timers or automatic retries.
 */
const PUBLIC_PREFIX = 'https://renaxdrums.github.io/metronome/#renax-share=';
const PAGE_SIZE = 8;
const MAX_SHARES = 100;
const TOKEN_PATTERN = /^[0-9a-f]{32}$/;
const UID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const validToken = value => typeof value === 'string' && value.length === 32 && TOKEN_PATTERN.test(value);
const validUid = value => typeof value === 'string' && value.length <= 128 && UID_PATTERN.test(value) && !/\s/.test(value);
const validProfileId = value => typeof value === 'string' && value.length > 0 && value.length <= 128;
const nonnegative = value => Number.isSafeInteger(value) && value >= 0;
const validRevision = value => Number.isSafeInteger(value) && value > 0;
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const shape = (value, keys) => isObject(value) && Object.keys(value).length === keys.length &&
  keys.every(key => own(value,key));
const failure = (code,message) => Object.assign(new Error(message), {code});
const invalid = () => failure('cloud/invalid-response','Réponse de partage cloud incompatible.');
const badRequest = () => failure('cloud/invalid-request','Playlist ou lien de partage invalide.');
const stale = () => failure('cloud/stale-session','Le compte ou la session a changé. Aucun résultat de partage appliqué.');

/** Guests may read public links; their storage scope must still be confirmed. */
export function assertShareSession(session,current) {
  const valid = value => isObject(value) && value.ready === true && nonnegative(value.generation) &&
    nonnegative(value.token) && (value.uid === null ? value.scope === 'guest' :
      validUid(value.uid) && value.scope === 'user:' + value.uid);
  if(!valid(session)||!valid(current)||session.uid!==current.uid||
    session.generation!==current.generation||session.token!==current.token||
    session.scope!==current.scope)throw stale();
}

export function publicNativeShareLink(token) {
  if(!validToken(token))throw badRequest();
  return PUBLIC_PREFIX + token;
}

/** Exact canonical public URL only. No opaque origin, local asset URL, query,
 * suffix, credentials, alternate host, encoded token or partial match. */
export function parseNativeShareLink(value) {
  if(typeof value !== 'string'||value.length!==PUBLIC_PREFIX.length+32||
    !value.startsWith(PUBLIC_PREFIX))return null;
  const token=value.slice(PUBLIC_PREFIX.length);
  return validToken(token)?token:null;
}

function checkOwner(session) {
  assertShareSession(session,session);
  if(session.uid===null)throw failure('auth/not-signed-in','Connecte-toi pour publier une playlist.');
}

async function scopedCall(call,session,assertCurrent,op,args) {
  assertShareSession(session,session);
  assertCurrent(session);
  let result;
  try {
    result=await call(op,{uid:session.uid,generation:session.generation,...args});
  }catch(error){
    assertCurrent(session);
    throw error; // No retry: a write may already have reached Firestore.
  }
  assertCurrent(session);
  return result;
}

/** Match the conservative native Firestore payload limits, independently of
 * UI-level validation of the complete library. */
function validPayload(payload,profileId=null) {
  if(typeof payload!=='string'||!payload.length||payload.length>800000||
      new TextEncoder().encode(payload).length>1000000)return false;
  try{
    const profile=JSON.parse(payload);
    if(!isObject(profile)||!validProfileId(profile.id)||
      (profileId!==null&&profile.id!==profileId)||typeof profile.name!=='string'||
      !Array.isArray(profile.songs))return false;
    // The native strict parser accepts maximum 32 levels and 200000 values.
    const stack=[[profile,0]];
    let count=0;
    while(stack.length){
      const [value,depth]=stack.pop();
      if(depth>32||++count>200000)return false;
      if(value!==null&&typeof value==='object'){
        for(const child of Object.values(value))stack.push([child,depth+1]);
      }
    }
    return true;
  }catch{return false;}
}

/** Complete owner-only scan. Java returns a cursor exactly for a full page.
 * Keep revoked stubs and duplicates by profile (different IDs), since they
 * count toward the lifetime creation quota and may require reconciliation. */
export async function readOwnedShares(call,session,assertCurrent) {
  checkOwner(session);
  const output=[];
  let afterId=null;
  for(;;){
    const page=await scopedCall(call,session,assertCurrent,'listOwnedShares',{afterId,pageSize:PAGE_SIZE});
    if(!shape(page,['shares','nextCursor'])||!Array.isArray(page.shares)||page.shares.length>PAGE_SIZE)throw invalid();
    let previous=afterId;
    for(const entry of page.shares){
      if(!shape(entry,['shareId','profileId','revision','revoked'])||!validToken(entry.shareId)||
        (previous!==null&&entry.shareId<=previous)||!validProfileId(entry.profileId)||
        !validRevision(entry.revision)||typeof entry.revoked!=='boolean'||output.length>=MAX_SHARES)throw invalid();
      previous=entry.shareId;
      output.push({shareId:entry.shareId,profileId:entry.profileId,revision:entry.revision,revoked:entry.revoked});
    }
    if(page.shares.length<PAGE_SIZE){
      if(page.nextCursor!==null)throw invalid();
      return output;
    }
    if(!validToken(page.nextCursor)||page.nextCursor!==previous||page.nextCursor===afterId)throw invalid();
    afterId=page.nextCursor;
  }
}

/** Public read also uses the exact guest or owner session. Native responses
 * expose no owner credentials or arbitrary Firestore document fields. */
export async function readShare(call,session,assertCurrent,token) {
  if(!validToken(token))throw badRequest();
  const result=await scopedCall(call,session,assertCurrent,'readShare',{token});
  if(!shape(result,['schema','revision','payload','revoked'])||result.schema!==1||
    !validRevision(result.revision)||result.revoked!==false||!validPayload(result.payload))throw invalid();
  return {schema:1,revision:result.revision,payload:result.payload,revoked:false};
}

/** Caller must persist the random token before invoking and reconcile owner
 * metadata after an uncertain ACK. The server transaction enforces the
 * 60 writes/min and 100 lifetime creations, never relaxed by this adapter. */
export async function createShare(call,session,assertCurrent,token,profileId,payload) {
  checkOwner(session);
  if(!validToken(token)||!validProfileId(profileId)||profileId.startsWith('shared_')||
    !validPayload(payload,profileId))throw badRequest();
  const result=await scopedCall(call,session,assertCurrent,'createShare',{token,profileId,payload});
  if(!shape(result,['shareId','revision'])||result.shareId!==token||result.revision!==1)throw invalid();
  return {shareId:token,revision:1};
}

/** Revocation requires an empty payload and removes no local copy. An update
 * with the same payload is a native no-op returning no 'revoked' field. */
export async function changeShare(call,session,assertCurrent,token,profileId,payload,revoke) {
  checkOwner(session);
  if(!validToken(token)||!validProfileId(profileId)||typeof revoke!=='boolean'||
    (revoke?payload!==null&&payload!=='':!validPayload(payload,profileId)))throw badRequest();
  const result=await scopedCall(call,session,assertCurrent,'changeShare',{token,profileId,payload:revoke?null:payload,revoke});
  const noOp=!revoke&&shape(result,['shareId','revision']);
  if(!noOp&&!shape(result,['shareId','revision','revoked']))throw invalid();
  if(result.shareId!==token||!validRevision(result.revision)||(!noOp&&result.revoked!==revoke)||
    (revoke&&result.revision<2))throw invalid();
  return {shareId:token,revision:result.revision,revoked:revoke};
}
