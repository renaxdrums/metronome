"""Generate native-only account integration from the reviewed web baseline."""
from pathlib import Path
import hashlib
import re
import shutil

HASHES = {
    'cloud-backup.js': '7f8544b59d878a1adb95a844829075e01ccddd4e678092090b30671e0fcbdb87',
    'local-backup.js': '6fb6848845c23adc9d717075865cfb95a35d1b0ec0fc08e51d6e5fc0e86967cc',
    'playlist-sharing.js': '5364843a9a262794388fd82432ef56d6e8751bb635472849ef2bb3268493e86f',
}


class AccountBuildError(ValueError):
    """Fixed diagnostic for checked native account transformations."""


def stamped_core_url(text: str, *, dynamic: bool) -> str:
    # version-release.cjs rewrites literal URLs with JSON.stringify, then
    # esbuild removes whitespace. Accept its compact output as well as readable
    # fixtures, but only the exact expected module, binding and 12-hex stamp.
    url = r"""(?P<quote>['"])(?P<url>\./sync-core\.js\?v=[0-9a-f]{12})(?P=quote)"""
    pattern = (r"\bimport\s*\(\s*" + url + r"\s*\)" if dynamic else
               r"\bimport\s*\*\s*as\s+core\s+from\s*" + url + r"\s*;")
    matches = list(re.finditer(pattern, text))
    if len(matches) != 1:
        raise AccountBuildError('Expected exactly one versioned sync core import in the ' +
                                ('storage' if dynamic else 'account') + ' release asset.')
    return matches[0].group('url')


def once(text, old, new):
    if text.count(old) != 1:
        raise AccountBuildError(f'Native account source drift: {old[:90]}')
    return text.replace(old, new, 1)


def adapt_native_track_sharing(site: Path) -> None:
    """Adjust only the existing share control and promise in the APK Track UI."""
    path = site/'songs-index2.js'
    source = path.read_text(encoding='utf-8')
    source = once(source, 'Playlist partagée · lecture seule. Les mises à jour du créateur sont reçues automatiquement.',
                  'Playlist partagée · lecture seule. Actualise-la dans les options de partage.')
    # The release is compact; match either quote style and optional spaces.
    pattern = r"""if\s*\(\s*songView\s*===\s*(['"])playlist\1\s*&&\s*!p\.id\.startsWith\(\s*(['"])shared_\2\s*\)\s*\)\s*\{"""
    source, count = re.subn(pattern, "if(songView==='playlist'){", source)
    if count != 1:
        raise AccountBuildError('Expected exactly one original-only Track share control.')
    source = once(source, '.song-back,.song-open,.song-direct-play,.song-block-play,#songNextSection',
                  '.song-back,.song-open,.song-direct-play,.song-block-play,#songNextSection,.playlist-share-button')
    # Preserve the exact existing share icon, position and CSS. Only its
    # accessible label/tooltip now describes both publishing and receipt.
    if source.count('Partager la playlist ') != 1:
        raise AccountBuildError('Track share accessibility label changed.')
    source = once(source, 'Partager la playlist ', 'Options de partage de la playlist ')
    label = r"""(?P<q>['"])Partager la playlist(?P=q)"""
    source, count = re.subn(label, "'Options de partage'", source)
    if count != 1:
        raise AccountBuildError('Track share tooltip changed.')
    path.write_text(source, encoding='utf-8')


def adapt_native_tool_navigation(site: Path) -> None:
    """Keep the internal WebView document URL exact across tool history."""
    path = site/'musician-tools.mjs'
    source = path.read_text(encoding='utf-8')
    # Preserve the rest of the generated module, including the stamped tuner
    # dependency, tool state, accessibility, and Back/Forward state entries.
    pattern = (r"""function\s+url\s*\(\s*tool\s*\)\s*\{\s*const\s+result\s*=\s*new\s+URL\s*\(\s*location\.href\s*\)\s*;\s*"""
               r"""result\.searchParams\.set\(\s*(['"])tool\1\s*,\s*tool\s*\)\s*;\s*"""
               r"""return\s+result\.pathname\s*\+\s*result\.search\s*\+\s*result\.hash\s*;?\s*\}""")
    source, count = re.subn(pattern, "function url(tool){return '/app/index.html';}", source)
    if count != 1:
        raise AccountBuildError('Expected exactly one reviewed tool URL builder in Android assets.')
    path.write_text(source, encoding='utf-8')
    # The classic navigation script restores history before the deferred
    # musician-tools module exists. Preserve the restored tool in its dataset
    # so a reload of the exact native URL does not silently reset the tuner.
    history_path = site/'navigation-history.js'
    history = history_path.read_text(encoding='utf-8')
    restore = r"""window\.RENAX_TOOLS\?\.show\(\s*state\.tool\s*\|\|\s*(['"])metronome\1\s*,\s*\{\s*notify\s*:\s*false\s*\}\s*\)\s*;"""
    history, count = re.subn(restore,
        "if(window.RENAX_TOOLS){window.RENAX_TOOLS.show(state.tool||'metronome',{notify:false});}"
        "else{document.documentElement.dataset.tool=state.tool==='tuner'?'tuner':'metronome';}", history)
    if count != 1:
        raise AccountBuildError('Expected exactly one reviewed tool restoration in Android history.')
    history_path.write_text(history, encoding='utf-8')
    # Before module initialization (or modified click), the initial HTML link
    # must also target the exact native document. No inline CSP script changes.
    index = site/'index.html'
    html = index.read_text(encoding='utf-8')
    html = once(html, 'id="toolSwitchLink" href="?tool=tuner"',
                'id="toolSwitchLink" href="/app/index.html"')
    index.write_text(html, encoding='utf-8')


def native_account_assets(root: Path, site: Path) -> None:
    web = Path(__file__).parent / 'web'
    originals = {}
    for filename, digest in HASHES.items():
        data = (root / filename).read_bytes()
        if hashlib.sha256(data).hexdigest() != digest:
            raise AccountBuildError(f'Review required: {filename} differs from native integration baseline.')
        originals[filename] = data.decode('utf-8')
    source = originals['cloud-backup.js']
    # Preserve the production URL stamp for the shared synchronization core.
    actual = (site / 'cloud-backup.js').read_text(encoding='utf-8')
    core_url = stamped_core_url(actual, dynamic=False)
    source = once(source, "import * as core from './sync-core.js?v=20261008-auto-sync';",
                  f"import * as core from '{core_url}';")
    source = once(source, """import * as configuration from './firebase-config.js';
import {reserveSharePermit} from './playlist-sharing-core.mjs';
const {firebaseConfig,providers,appCheckSiteKey,emulator}=configuration;
const accountDeletionEnabled=configuration.accountDeletionEnabled===true;
const writeBudgetEnabled=configuration.cloudWriteBudgetEnabled===true||Boolean(emulator);""", """import {call,ready} from './android-cloud-bridge.mjs';
import {validateStatus,assertSession,readAllRecords,commitRecord} from './android-cloud-sync.mjs';
import {createNativeShareGate} from './android-cloud-share-gate.mjs';
const providers={email:true,google:true};
const accountDeletionEnabled=false;""")
    source = once(source, "let account=null,sdk=null,auth=null,db=null,unsubscribe=null,generation=0,running=false,retry=0,timer=null,deferred=false,message='Sauvegardé dans ce navigateur',failure='',confirmed=false;", """let account=null,generation=0,running=false,retry=0,timer=null,deferred=false,message='Sauvegardé sur cet appareil',failure='',confirmed=false;
let nativeGeneration=null,authBusy=false,firstStatus=true,guestRecoveryUid=null,verifiedRemote=null,lastRemoteScan=0;""")
    source = once(source, "let remember=false;try{remember=localStorage.getItem(rememberKey)==='1';}catch{}", "let remember=false;")
    # Keep pure sync-core model/DOM/export/editor functions, replace native network/auth control.
    start = source.index('function decode(document)')
    end = source.index('function putSong(library,payload)')
    friendly_start = source.index('function friendly(error)', start, end)
    friendly_end = source.index('async function ensureFirebase()', friendly_start, end)
    friendly = source[friendly_start:friendly_end]
    friendly = once(friendly, "const code=error.code||'';", "const code=error?.code||'';if(code==='auth/verification-not-sent')return 'Compte créé ; demandez un nouvel e-mail de vérification.';if(code==='cloud/busy')return 'Une opération est déjà en cours. Réessayez.';if(code==='cloud/app-check-unavailable')return 'Attestation de sécurité indisponible. Les données restent locales.';if(code==='cloud/stale-session')return 'Le compte a changé. Aucun résultat cloud appliqué.';")
    runtime = (web / 'account-runtime.inc').read_text(encoding='utf-8')
    source = source[:start] + friendly + runtime + '\n' + source[end:]
    source = once(source, "const queue=()=>{confirmed=false;if(!account)return;", "const queue=()=>{confirmed=false;if(!account||!nativeReady())return;")
    source = once(source, "async function importGuest(){\n  const guest=", "async function importGuest(){\n  if(!verifiedForAccount()||busyCloud()||deferred||playing())throw Error('Synchronisez le compte et arrêtez la lecture avant l’importation.');\n  const guest=")
    source = once(source, "const importUid=account?.uid,importScope=storage.scope,importToken=storage.rawToken;", "const importUid=account?.uid,importScope=storage.scope,importToken=storage.rawToken,importGeneration=generation;")
    source = once(source, "if(!importUid||account?.uid!==importUid||storage.scope!==importScope||storage.rawToken!==importToken)", "if(!verifiedForAccount()||busyCloud()||deferred||playing()||generation!==importGeneration||!importUid||account?.uid!==importUid||storage.scope!==importScope||storage.rawToken!==importToken)")
    # UI layout stays verbatim; change only capability guards and handlers.
    source = source.replace("!firebaseConfig||!providers.google", "!nativeReady()||busyCloud()||!providers.google")
    source = source.replace("!firebaseConfig||!providers.email", "!nativeReady()||busyCloud()||!providers.email")
    source = once(source, "if(!firebaseConfig)element('p','Connexion en ligne indisponible : projet Firebase non configuré.',root);", "if(!nativeReady())element('p','Connexion en ligne indisponible.',root);")
    source = once(source, "async()=>{await ensureFirebase();await sdk.auth.sendPasswordResetEmail(auth,email.value.trim());say(message,'Si cette adresse dispose d’un compte, un message de réinitialisation lui sera envoyé.');}", "()=>authAction('resetPassword',{email:email.value.trim()})")
    source = once(source, "()=>sdk.auth.sendEmailVerification(account)", "()=>authAction('verifyEmail',{}),!nativeReady()||busyCloud()")
    source = once(source, "optionActions,sync);syncButton", "optionActions,()=>sync(true),!nativeReady()||busyCloud());syncButton")
    source = once(source, "optionActions,importGuest);importButton", "optionActions,importGuest,!verifiedForAccount()||busyCloud());importButton")
    source = once(source, "()=>authenticate('google'),!providers.google", "()=>authenticate('google'),!nativeReady()||busyCloud()||!providers.google")
    source = once(source, "async()=>{await sdk.auth.signOut(auth);sessionStorage.removeItem('renax-index2-auth-enabled');localStorage.removeItem(rememberKey);remember=false;}", "()=>authAction('signOut',{}),!nativeReady()||busyCloud()")
    source = once(source, "element('p',account.email||account.uid,root).className='backup-identity';", "if(nativeReady())element('p',account.email||account.uid,root).className='backup-identity';")
    # When unverified, never render the previous account's conflict/identity details.
    source = once(source, "  }else{\n    if(nativeReady())element('p',account.email||account.uid,root)", "  }else if(nativeReady()){\n    element('p',account.email||account.uid,root)")
    source = once(source, "window.addEventListener('online',queue);", "window.addEventListener('online',()=>{refreshIdentity({schedule:false}).then(ok=>{if(ok&&account)queue();});});")
    source = once(source, "document.addEventListener('visibilitychange',()=>{if(!document.hidden&&account)queue();});", "document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshIdentity({schedule:false}).then(ok=>{if(ok&&account)queue();});});")
    source = once(source, "setInterval(()=>{if(deferred&&!playing()){storage.reconcile();deferred=false;}},1500);", "setInterval(()=>{if(deferred&&!playing()&&nativeReady()&&!scopeQuarantine){storage.reconcile();deferred=false;if(guestRecoveryUid)queue();}},1500);")
    source = once(source, """let sessionAuthEnabled=false;try{sessionAuthEnabled=sessionStorage.getItem('renax-index2-auth-enabled')==='1';}catch{}
if(firebaseConfig&&(remember||sessionAuthEnabled))ensureFirebase().catch(error=>say('Sauvegardé dans ce navigateur',friendly(error)));""", """// Native status is local-only; writes use revision-checked transactions.
 // Complete scans run on first sync, manual refresh, recovery, or when due.
setInterval(()=>{if(!document.hidden)refreshIdentity();},30000);
setInterval(()=>{if(!document.hidden&&account&&nativeReady()&&navigator.onLine&&Date.now()-lastRemoteScan>=5*60*1000){clearTimeout(timer);sync();}},5*60*1000);""")
    source = once(source, "account:account?.uid??null,confirmed", "account:nativeReady()?account?.uid??null:null,confirmed")
    source = once(source, "openChoices(onLocal){pendingLocalChoice=", "openChoices(onLocal){if(scopeQuarantine)return;pendingLocalChoice=")
    source = once(source, "accountButton.onclick=()=>{pendingLocalChoice=", "accountButton.onclick=()=>{if(scopeQuarantine)return;pendingLocalChoice=")
    source += "\n// Begin after all account DOM controls and observers have been installed.\nvoid refreshIdentity();\n"
    if re.search(r"\b(?:sdk|ensureFirebase|firebaseConfig|unsubscribe|writeBudgetEnabled)\b", source):
        raise AccountBuildError('Web SDK reference remains in native account asset.')
    storage_source = originals['local-backup.js']
    actual_storage=(site/'local-backup.js').read_text(encoding='utf-8')
    storage_url = stamped_core_url(actual_storage, dynamic=True)
    if storage_url != core_url:
        raise AccountBuildError('Account and storage release assets disagree on sync core version.')
    storage_source = once(storage_source, "import('./sync-core.js?v=20261008-auto-sync')",
                          f"import('{storage_url}')")
    storage_source=once(storage_source,"scope = sessionStorage.getItem(SESSION) || 'guest';", """// Never restore a user scope before native status confirms the identity.
    scope = 'guest';
    sessionStorage.setItem(SESSION, 'guest');""")
    # The reviewed web module stays untouched; only the isolated SDK build
    # gets the native transport controller, backed by the same pure share core.
    sharing = (web/'playlist-sharing-native.mjs').read_text(encoding='utf-8')
    actual_share = (site/'playlist-sharing.js').read_text(encoding='utf-8')
    stamps = list(re.finditer(r"""\bfrom\s*(?P<quote>['"])(?P<url>\./playlist-sharing-core\.mjs\?v=[0-9a-f]{12})(?P=quote)\s*;""", actual_share))
    if len(stamps) != 1:
        raise AccountBuildError('Expected exactly one versioned playlist sharing core import.')
    sharing = once(sharing, "from './playlist-sharing-core.mjs';",
                   f"from '{stamps[0].group('url')}';")

    if re.search(r"\b(?:firebaseConfig|initializeFirestore|ensureFirebase|sdk)\b", sharing):
        raise AccountBuildError('Web SDK reference remains in native sharing asset.')
    (site/'cloud-backup.js').write_text(source,encoding='utf-8')
    (site/'local-backup.js').write_text(storage_source,encoding='utf-8')
    (site/'playlist-sharing.js').write_text(sharing,encoding='utf-8')
    adapt_native_track_sharing(site)
    adapt_native_tool_navigation(site)
    shutil.copyfile(web/'android-cloud-sync.mjs',site/'android-cloud-sync.mjs')
    for filename in ('android-cloud-sharing.mjs','android-cloud-share-gate.mjs'):
        shutil.copyfile(web/filename,site/filename)

