import {noteFileWritten} from '../session-state';
import {toArrayBuffer} from '../../lib/bytes';

export interface FileStore {
    put(path: string, bytes: Uint8Array, mime: string): Promise<void>;

    get(path: string): Promise<Uint8Array>;

    del(path: string): Promise<void>;

    exists(path: string): Promise<boolean>;

    /** Remove folders that are empty. A folder that still holds something stays. */
    removeEmptyFolders?(paths: string[]): Promise<void>;
}

function splitPath(path: string): string[] {
    return path.split('/').filter(Boolean);
}

function isNotFound(err: unknown): boolean {
    return err instanceof DOMException && err.name === 'NotFoundError';
}

function isNoModificationAllowed(err: unknown): boolean {
    return err instanceof DOMException && err.name === 'NoModificationAllowedError';
}

let rootDirPromise: Promise<FileSystemDirectoryHandle> | null = null;

async function getRootDir(): Promise<FileSystemDirectoryHandle> {
    if (!navigator.storage?.getDirectory) {
        throw new Error('OPFS not supported in this browser.');
    }
    rootDirPromise ??= navigator.storage.getDirectory();
    try {
        return await rootDirPromise;
    } catch (e) {
        rootDirPromise = null;
        const msg = (e as Error)?.message ?? String(e);
        throw new Error(`Failed to access OPFS: ${msg}`);
    }
}

async function ensureDir(
    root: FileSystemDirectoryHandle,
    parts: string[],
    create: boolean,
): Promise<FileSystemDirectoryHandle> {
    let dir = root;
    for (const p of parts) {
        dir = await dir.getDirectoryHandle(p, {create});
    }
    return dir;
}

export class OPFSFileStore implements FileStore {
    async put(path: string, bytes: Uint8Array, _mime: string): Promise<void> {
        noteFileWritten(path);
        const root = await getRootDir();
        const parts = splitPath(path);
        const fileName = parts.pop();
        if (!fileName) throw new Error('Invalid path');

        const dir = await ensureDir(root, parts, true);
        const fileHandle = await dir.getFileHandle(fileName, {create: true});
        const writable = await fileHandle.createWritable();

        await writable.write({type: 'write', data: toArrayBuffer(bytes)});
        await writable.close();
    }

    async get(path: string): Promise<Uint8Array> {
        const root = await getRootDir();
        const parts = splitPath(path);
        const fileName = parts.pop();
        if (!fileName) throw new Error('Invalid path');

        const dir = await ensureDir(root, parts, false);
        const fileHandle = await dir.getFileHandle(fileName, {create: false});
        const file = await fileHandle.getFile();
        return new Uint8Array(await file.arrayBuffer());
    }

    async del(path: string): Promise<void> {
        const root = await getRootDir();
        const parts = splitPath(path);
        const fileName = parts.pop();
        if (!fileName) return;

        try {
            const dir = await ensureDir(root, parts, false);
            await dir.removeEntry(fileName);
        } catch (e) {
            if (isNotFound(e) || isNoModificationAllowed(e)) return;
            throw e;
        }
    }

    async exists(path: string): Promise<boolean> {
        const root = await getRootDir();
        const parts = splitPath(path);
        const fileName = parts.pop();
        if (!fileName) return false;

        try {
            const dir = await ensureDir(root, parts, false);
            await dir.getFileHandle(fileName, {create: false});
            return true;
        } catch (e) {
            if (isNotFound(e)) return false;
            throw e;
        }
    }
}

// ---- Helpers ----

export async function opfsRemoveEntry(path: string, opts?: { recursive?: boolean }): Promise<void> {
    const root = await getRootDir();
    const parts = splitPath(path);
    const name = parts.pop();
    if (!name) return;

    try {
        const dir = await ensureDir(root, parts, false);
        await dir.removeEntry(name, {recursive: !!opts?.recursive});
    } catch (e) {
        if (isNotFound(e) || isNoModificationAllowed(e)) return;
        throw e;
    }
}

/** When a file was last written, in milliseconds, or null when it cannot be read. */
export async function opfsLastModified(path: string): Promise<number | null> {
    try {
        const parts = splitPath(path);
        const dir = await ensureDir(await getRootDir(), parts.slice(0, -1), false);
        return (await (await dir.getFileHandle(parts[parts.length - 1])).getFile()).lastModified;
    } catch {
        return null;
    }
}

export async function opfsRemoveTree(prefixDir: string): Promise<void> {
    await opfsRemoveEntry(prefixDir, {recursive: true});
}

async function listFilesRecursive(dir: FileSystemDirectoryHandle, prefix: string, out: string[]): Promise<void> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for await (const [name, handle] of (dir as any).entries()) {
        if (handle.kind === 'file') {
            out.push(prefix ? `${prefix}/${name}` : name);
        } else if (handle.kind === 'directory') {
            const nextPrefix = prefix ? `${prefix}/${name}` : name;
            await listFilesRecursive(handle as FileSystemDirectoryHandle, nextPrefix, out);
        }
    }
}

export async function opfsListFiles(prefixDir = ''): Promise<string[]> {
    const root = await getRootDir();
    const out: string[] = [];
    if (!prefixDir) {
        await listFilesRecursive(root, '', out);
        return out;
    }

    const parts = splitPath(prefixDir);
    try {
        const dir = await ensureDir(root, parts, false);
        await listFilesRecursive(dir, prefixDir.replace(/\/+$/, ''), out);
        return out;
    } catch (e) {
        if (isNotFound(e)) return [];
        throw e;
    }
}
