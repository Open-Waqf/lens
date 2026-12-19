/**
 * Checks a file path read from a backup before it is written to the app's storage.
 *
 * A backup is a file from outside the app, so its paths are not trusted. The path is
 * refused (never cleaned up) when any part is empty, "." or "..", or holds a backslash or
 * a NUL character: cleaning "....//" by removing "../" would leave "../" behind. Only the
 * app's own folders (docs/ and pages/) are accepted. Leading slashes are dropped, as before.
 */
export function safeBackupPath(unsafePath: string): string {
    const relative = unsafePath.replace(/^\/+/, '');
    const parts = relative.split('/');
    const bad = relative.includes('\\') || relative.includes('\0')
        || parts.some(part => part === '' || part === '.' || part === '..');
    if (bad || (parts[0] !== 'docs' && parts[0] !== 'pages') || parts.length < 2) {
        throw new Error(`Security Warning: Skipping unauthorized file path: ${unsafePath}`);
    }
    return relative;
}
