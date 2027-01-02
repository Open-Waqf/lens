import {deleteOrphanStorageFiles, findOrphanStorageFiles} from './storage-audit';
import {runStorageHealthProbe} from './storage-health';
import {wasWrittenThisSession} from './session-state';

/**
 * Deletes files no document points to. It checks the library itself first, every time: when
 * the list of documents is lost, every page looks like a leftover. Until Jan 2027 the check
 * ran beside the clean-up at start, and the clean-up could win and delete all pages. If the
 * check fails, this throws and nothing is deleted.
 */
export async function garbageCollectOpfsDocs(): Promise<number> {
    if ((await runStorageHealthProbe()).possibleIndexLoss) return 0;
    // Not a page that is being saved right now: its file comes first, its record after.
    const orphans = (await findOrphanStorageFiles()).filter(path => !wasWrittenThisSession(path));
    if (orphans.length === 0) return 0;
    return await deleteOrphanStorageFiles(orphans);
}
