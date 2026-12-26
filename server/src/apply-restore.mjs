// Run by the host's start script before the Radicle node starts: puts a restore that was staged
// from a backup in place. Does nothing when no restore is waiting.
import { applyPendingRestore } from './backup.mjs';

try {
  const r = await applyPendingRestore();
  if (r) console.log(`Restored a backup (${r.parts.join(', ')}). What was there before is kept in ${r.kept}.`);
} catch (e) {
  console.error(`A restore was waiting but could not be put in place, so the host starts as it was: ${e.message}`);
}
