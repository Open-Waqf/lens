import {describe, expect, it} from 'vitest';
import {mapRestoreError} from '../../src/lib/restore-error';

describe('mapRestoreError', () => {
    it('maps wrong password errors to direct localized message', () => {
        const mapped = mapRestoreError(new Error('Incorrect password.'));
        expect(mapped.direct).toBe(true);
        expect(mapped.message).toBe('Incorrect password.');
    });

    it('maps corruption errors to direct localized message', () => {
        const mapped = mapRestoreError(new Error('Vault file is corrupted or incomplete.'));
        expect(mapped.direct).toBe(true);
        expect(mapped.message).toBe('This backup file is damaged or incomplete. Your library was not changed.');
    });

    it('maps unsupported version errors to direct localized message', () => {
        const mapped = mapRestoreError(new Error('Vault file version is not supported.'));
        expect(mapped.direct).toBe(true);
        expect(mapped.message).toBe('This backup version is not supported. Update Lens and try again.');
    });

    it('keeps unexpected errors as wrapped candidates', () => {
        const mapped = mapRestoreError(new Error('Some unknown failure'));
        expect(mapped.direct).toBe(false);
        expect(mapped.message).toBe('Some unknown failure');
    });
});
