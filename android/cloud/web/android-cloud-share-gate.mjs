/* One shared controller lock for native playlist operations, auth and sync.
 * All external callbacks run only against a checked, immutable scope snapshot. */
import {assertShareSession} from './android-cloud-sharing.mjs';

const OPS = new Set(['readShare','listOwnedShares','createShare','changeShare']);
const fault = (code,message) => Object.assign(new Error(message), {code});
const busyError = () => fault('cloud/busy','Une opération cloud est déjà en cours. Réessayez.');
const invalid = () => fault('cloud/invalid-request','Opération de partage invalide.');

export function createNativeShareGate({snapshot,accountBusy,checkStatus,call,onBusy=()=>{},onError=()=>{}}) {
  let busy=false;
  async function run(expected,work) {
    if(busy||accountBusy())throw busyError();
    if(typeof work!=='function')throw invalid();
    assertShareSession(expected,snapshot());
    const session=Object.freeze({...expected});
    const assertCurrent=value=>assertShareSession(value,snapshot());
    let open=true,pending=null;
    busy=true;
    const invoke=async(op,args)=>{
      if(!open||!OPS.has(op)||!args||args.uid!==session.uid||args.generation!==session.generation)throw invalid();
      if(pending)throw busyError();
      assertCurrent(session);
      // Call synchronously after acquiring the lock: even nested callbacks
      // cannot start a second request while the port expects a single reply.
      const request=Promise.resolve().then(()=>{assertCurrent(session);return call(op,args);});
      pending=request;
      try{const response=await request;assertCurrent(session);return response;}
      finally{if(pending===request)pending=null;}
    };
    try{
      onBusy(true);
      await checkStatus();
      assertCurrent(session);
      const result=await work(session,invoke,assertCurrent);
      if(pending)throw invalid(); // caller must await all native operations
      assertCurrent(session);
      return result;
    }catch(error){
      onError(error);
      throw error;
    }finally{
      open=false;
      // Do not release the controller while a mistakenly unawaited RPC runs.
      if(pending)try{await pending;}catch{}
      busy=false;
      onBusy(false);
    }
  }
  return Object.freeze({snapshot,run,get busy(){return busy;}});
}
