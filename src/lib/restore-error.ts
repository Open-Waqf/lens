import {ERR_CORRUPTED_VAULT, ERR_INCORRECT_PASSWORD, ERR_NOT_A_BACKUP, ERR_UNSUPPORTED_VAULT_VERSION} from './crypto/pbe';
import {t} from './i18n';
import {toUserErrorMessage} from './user-error';
import {IncompleteBackupError, InvalidBackupError} from '../services/restore-stream';
import {FileReadError} from '../services/picked-file';

const LEGACY_INCORRECT_PASSWORD = 'Incorrect password';
const LEGACY_CORRUPTED_VAULT = 'Vault file is corrupted or incomplete';
const LEGACY_UNSUPPORTED_VAULT_VERSION = 'Vault file version is not supported.';

export function mapRestoreError(error: unknown): { direct: boolean; message: string } {
    const raw = (error as Error)?.message ?? String(error);

    if (raw === ERR_INCORRECT_PASSWORD || raw === LEGACY_INCORRECT_PASSWORD) {
        return {direct: true, message: t('settings.restore_incorrect_password')};
    }

    if (raw === ERR_CORRUPTED_VAULT || raw === LEGACY_CORRUPTED_VAULT) {
        return {direct: true, message: t('settings.restore_corrupted_file')};
    }

    if (raw === ERR_UNSUPPORTED_VAULT_VERSION || raw === LEGACY_UNSUPPORTED_VAULT_VERSION) {
        return {direct: true, message: t('settings.restore_unsupported_version')};
    }

    if (error instanceof FileReadError) {
        return {direct: true, message: t('settings.restore_file_unreadable')};
    }

    if (error instanceof InvalidBackupError || raw === ERR_NOT_A_BACKUP) {
        return {direct: true, message: t('settings.restore_invalid_backup')};
    }

    if (error instanceof IncompleteBackupError) {
        return {direct: true, message: t('settings.restore_incomplete', {missing: error.missing, total: error.total})};
    }

    if (raw === t('settings.restore_password_required')) {
        return {direct: true, message: raw};
    }

    return {direct: false, message: toUserErrorMessage(error)};
}
