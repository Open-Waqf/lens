import {ConfirmModal} from '../components/confirm-modal';
import {t} from '../lib/i18n';

const NEW = '\u0000new', NONE = '\u0000none';

/**
 * Asks for a folder: one button per folder, "New folder…", and "No folder".
 * Returns the name, null for no folder, or undefined when the user cancels.
 */
export async function pickFolder(folders: string[], offerNone: boolean): Promise<string | null | undefined> {
    const choice = await ConfirmModal.choose({
        title: t('library.move_to_folder'),
        choices: [
            ...folders.map(f => ({value: f, label: f})),
            {value: NEW, label: t('doc.folder_new')},
            ...(offerNone ? [{value: NONE, label: t('library.unsorted')}] : []),
        ],
    });
    if (choice === null) return undefined;
    if (choice === NONE) return null;
    if (choice !== NEW) return choice;
    const name = await ConfirmModal.prompt({title: t('doc.folder_new'), placeholder: t('doc.folder_placeholder'), confirm: t('library.move_confirm')});
    return name?.trim() || undefined;
}
