// Photos handed to the scan screen from outside it ("Share to Lens").
export type PendingImport = {
    files: File[];
    /** Photos of the same lot that could not be read (counted in the message). */
    unread: number;
};

let pending: PendingImport | null = null;

export function setPendingImport(files: File[], unread = 0) {
    pending = {files, unread};
}

export function takePendingImport(): PendingImport | null {
    const out = pending;
    pending = null;
    return out;
}
