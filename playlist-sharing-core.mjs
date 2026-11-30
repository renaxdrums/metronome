/* Pure sharing contract. No audio, account or UI dependencies. */
export const SHARE_ID_PATTERN = /^[0-9a-f]{32}$/;
export const sharedProfileId = shareId => {
  if (!SHARE_ID_PATTERN.test(shareId)) throw Error('Identifiant de partage invalide.');
  return 'shared_' + shareId;
};
export const shareIdInLink = hash => {
  const match = /^#renax-share=([0-9a-f]{32})$/.exec(hash || '');
  return match ? match[1] : null;
};
export const publicShareLink = (base, shareId) => {
  sharedProfileId(shareId);
  const url = new URL(base);
  url.search = '';
  url.hash = 'renax-share=' + shareId;
  return url.href;
};
export function parseSharedProfile(document, validateLibrary) {
  if (!document || document.schema !== 1 || !Number.isSafeInteger(document.revision) ||
      document.revision < 1 || typeof document.payload !== 'string' ||
      document.payload.length > 800000 || document.revoked !== false)
    throw Error('Partage invalide ou indisponible.');
  const profile = JSON.parse(document.payload);
  validateLibrary({ version: 1, activeProfile: profile?.id, profiles: [profile] });
  return profile;
}
export function addOrUpdateSharedPlaylist(current, document, shareId, validateLibrary) {
  const received = parseSharedProfile(document, validateLibrary);
  const targetId = sharedProfileId(shareId);
  const target = JSON.parse(JSON.stringify(received));
  target.id = targetId;
  if (current.profiles.length >= 128 && !current.profiles.some(p => p.id === targetId))
    throw Error('Bibliothèque pleine : maximum 128 playlists.');
  const next = JSON.parse(JSON.stringify(current));
  const index = next.profiles.findIndex(p => p.id === targetId);
  if (index < 0) next.profiles.push(target);
  else next.profiles[index] = target;
  validateLibrary(next);
  return {
    library: next,
    changed: index < 0 || JSON.stringify(current.profiles[index]) !== JSON.stringify(target),
    added: index < 0,
  };
}
// Mirrors the server budget in firestore.rules (users/{uid}/limits/shares).
export const SHARE_WRITES_PER_MINUTE = 60;
export const MAX_SHARES_PER_ACCOUNT = 100;
// Reads the owner's share permit inside a Firestore transaction (all reads come
// before writes) and returns the callback that commits it with the share write.
// Rules deployed before this budget deny the permit path but still accept the
// share write alone, so the permit is skipped until the new rules are live.
export async function reserveSharePermit(firestore, db, transaction, uid, shareId, creating) {
  const ref = firestore.doc(db, 'users', uid, 'limits', 'shares');
  let snapshot;
  try { snapshot = await transaction.get(ref); }
  catch (error) {
    if (String(error?.code).includes('permission-denied')) return () => {};
    throw error;
  }
  const limit = snapshot.exists() ? snapshot.data() : null;
  const windowStart = limit?.windowStart?.toMillis?.() || 0;
  const reset = !limit || Date.now() >= windowStart + 60000;
  if (!reset && limit.count >= SHARE_WRITES_PER_MINUTE) {
    const error = new Error('Trop de mises à jour de partage rapprochées. Réessaie dans une minute.');
    error.code = 'share/rate-limit';
    error.retryAfter = Math.max(1000, windowStart + 60000 - Date.now());
    throw error;
  }
  const total = (Number.isSafeInteger(limit?.total) ? limit.total : 0) + (creating ? 1 : 0);
  if (total > MAX_SHARES_PER_ACCOUNT) {
    const error = new Error('Limite de ' + MAX_SHARES_PER_ACCOUNT + ' liens de partage atteinte pour ce compte.');
    error.code = 'share/quota';
    throw error;
  }
  return () => transaction.set(ref, {
    windowStart: reset ? firestore.serverTimestamp() : limit.windowStart,
    count: reset ? 1 : limit.count + 1,
    total, shareId, updatedAt: firestore.serverTimestamp(),
  });
}
export function exportSharePayload(profile, validateLibrary) {
  const copy = JSON.parse(JSON.stringify(profile));
  validateLibrary({ version: 1, activeProfile: copy.id, profiles: [copy] });
  const payload = JSON.stringify(copy);
  if (payload.length > 800000) throw Error('Playlist trop volumineuse pour le partage.');
  return payload;
}
