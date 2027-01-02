// connected-phones.test.ts: the phone test script names the phone it installs on.
import {describe, expect, it} from 'vitest';
// @ts-expect-error plain script, no types
import {connectedPhones} from '../../scripts/android-env.mjs';

describe('connectedPhones: reads `adb devices`', () => {
    it('gives the id of a USB phone and of a Wi-Fi phone', () => {
        // Regression (Dec 2026): the install step named no phone, so `cap run` showed its
        // picker (phone or emulator image) and ended without installing anything.
        expect(connectedPhones('List of devices attached\nPHONE1234\tdevice\n\n')).toEqual(['PHONE1234']);
        expect(connectedPhones('List of devices attached\r\n192.168.1.50:40000\tdevice\r\n')).toEqual(['192.168.1.50:40000']);
    });

    it('leaves out a phone that is not allowed or is offline', () => {
        expect(connectedPhones('List of devices attached\nAAA\tunauthorized\nBBB\toffline\nCCC\tdevice\n')).toEqual(['CCC']);
    });

    it('gives an empty list when nothing is connected', () => {
        expect(connectedPhones('List of devices attached\n\n')).toEqual([]);
        expect(connectedPhones(undefined)).toEqual([]);
    });
});
