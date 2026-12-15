// connected-phones.test.ts: the phone test script names the phone it installs on.
import {describe, expect, it} from 'vitest';
// @ts-expect-error plain script, no types
import {connectedPhones} from '../../scripts/android-env.mjs';

describe('connectedPhones: reads `adb devices`', () => {
    it('gives the id of a USB phone and of a Wi-Fi phone', () => {
        // Regression (Dec 2026): the install step named no phone, so `cap run` showed its
        // picker (phone or emulator image) and ended without installing anything.
        expect(connectedPhones('List of devices attached\nZY22XXXX\tdevice\n\n')).toEqual(['ZY22XXXX']);
        expect(connectedPhones('List of devices attached\r\n192.168.9.100:33013\tdevice\r\n')).toEqual(['192.168.9.100:33013']);
    });

    it('leaves out a phone that is not allowed or is offline', () => {
        expect(connectedPhones('List of devices attached\nAAA\tunauthorized\nBBB\toffline\nCCC\tdevice\n')).toEqual(['CCC']);
    });

    it('gives an empty list when nothing is connected', () => {
        expect(connectedPhones('List of devices attached\n\n')).toEqual([]);
        expect(connectedPhones(undefined)).toEqual([]);
    });
});
