// What is going on right now, for code that must not get in its way.

/**
 * Page files written since the app started. Their record is saved a moment later, so until
 * then they look like leftovers. The clean-up at start leaves them alone; a true leftover is
 * found at the next start.
 */
const written = new Set<string>();

export function noteFileWritten(path: string) {
    written.add(path);
}

export function wasWrittenThisSession(path: string): boolean {
    return written.has(path);
}

let restoring = false;

/** A restore is writing to the library. Until it ends, its screen stays and nothing else is added. */
export function setRestoring(on: boolean) {
    restoring = on;
}

export function isRestoring(): boolean {
    return restoring;
}
