/* Native-only data contract. No Firebase Web SDK or browser storage. */
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const validUid = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
const validRecordId = value => typeof value === 'string' && value.length <= 2048 &&
  (value === 'catalog' || /^(profile|song)_[A-Za-z0-9%_!'().~-]+$/.test(value));
const invalid = () => Object.assign(new Error('Réponse cloud incompatible. Les morceaux locaux sont conservés.'), {code:'cloud/invalid-response'});
const stale = () => Object.assign(new Error('Le compte ou la session a changé. Aucun résultat cloud appliqué.'), {code:'cloud/stale-session'});
const nonnegative = n => Number.isSafeInteger(n) && n >= 0;
const clock = value => value === null || nonnegative(value);

export function validateStatus(status) {
  if(!isObject(status)||typeof status.busy!=='boolean'||typeof status.available!=='boolean'||
    typeof status.remember!=='boolean'||!nonnegative(status.generation)||!own(status,'account')) throw invalid();
  const a=status.account;
  if((status.busy||!status.available)&&a!==null)throw invalid();
  if(a!==null&&(!isObject(a)||!validUid(a.uid)||(a.email!==null&&typeof a.email!=='string')||
    typeof a.emailVerified!=='boolean'||!Array.isArray(a.providerData)||
    a.providerData.some(p=>!isObject(p)||!['password','google.com'].includes(p.providerId))))throw invalid();
  return status;
}

export function assertSession(session, current) {
  if(!session||!current||session.uid!==current.uid||session.generation!==current.generation||
    session.token!==current.token||current.scope!=='user:'+session.uid||!current.ready)throw stale();
}

function validateRecord(value, allowMissing=false) {
  if(!isObject(value)||!nonnegative(value.revision)||(!allowMissing&&value.revision===0)||
    typeof value.deleted!=='boolean'||typeof value.operationId!=='string'||typeof value.device!=='string'||
    !clock(value.updatedAt)||!nonnegative(value.modifiedAt)||(!value.deleted&&typeof value.payload!=='string')||
    (value.deleted&&value.payload!==null))throw invalid();
  if(!value.revision) {
    if(!value.deleted||value.operationId!==''||value.device!=='')throw invalid();
  } else if(!value.operationId||!value.device) throw invalid();
  if(!value.deleted) {
    if(value.payload.length>800000)throw invalid();
    try { if(!isObject(JSON.parse(value.payload)))throw invalid(); }catch {throw invalid();}
  }
  return value;
}

/* Every page must arrive and pass scope/current-generation validation before the caller
 * can merge or write. Limits protect the WebView from malformed/cyclic page streams. */
export async function readAllRecords(call,session,assertCurrent,{maxRecords=4096,maxChars=8*1024*1024}={}) {
  const records=Object.create(null),seen=new Set();
  let afterId=null,count=0,chars=0;
  for(;;) {
    assertCurrent(session);
    const page=await call('listRecords',{uid:session.uid,generation:session.generation,afterId,pageSize:1});
    assertCurrent(session);
    if(!isObject(page)||!isObject(page.records)||!own(page,'nextCursor'))throw invalid();
    const entries=Object.entries(page.records);
    if(entries.length>1)throw invalid();
    for(const [id,value] of entries) {
      if(!validRecordId(id)||seen.has(id)||++count>maxRecords)throw invalid();
      const record=validateRecord(value);
      chars+=id.length+(record.payload?.length||0)+256;
      if(chars>maxChars)throw invalid();
      seen.add(id);records[id]=record;
    }
    const next=page.nextCursor;
    if(next===null){if(entries.length!==0)throw invalid();return records;}
    if(entries.length!==1||!validRecordId(next)||next===afterId||next!==entries[0][0])throw invalid();
    afterId=next;
  }
}

export async function commitRecord(call,session,assertCurrent,id,pending,device) {
  if(!validRecordId(id)||!isObject(pending)||!nonnegative(pending.expected)||typeof pending.operationId!=='string'||
    typeof pending.deleted!=='boolean'||(pending.deleted?pending.payload!==null:typeof pending.payload!=='string'))throw invalid();
  assertCurrent(session);
  const result=await call('writeRecord',{uid:session.uid,generation:session.generation,id,
    expectedRevision:pending.expected,payload:pending.payload,deleted:pending.deleted,operationId:pending.operationId,device});
  assertCurrent(session);
  if(!isObject(result)||own(result,'record')===own(result,'conflict'))throw invalid();
  if(own(result,'conflict'))return {conflict:validateRecord(result.conflict,true)};
  const record=validateRecord(result.record);
  if(record.operationId!==pending.operationId||record.deleted!==pending.deleted||record.payload!==pending.payload||
    record.revision!==pending.expected+1)throw invalid();
  return {record};
}
