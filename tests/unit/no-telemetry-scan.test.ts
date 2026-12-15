// no-telemetry-scan.test.ts: the release scan still finds a tracker in a shrunk build.
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {strToU8, zipSync} from 'fflate';
import {afterEach, describe, expect, it} from 'vitest';

const SCRIPT = path.resolve('scripts/check-no-telemetry.mjs');
let dir = '';

// A fake build folder: an APK whose DEX holds only renamed classes, plus R8's name map.
function fakeBuild(mappingLines: string[] | null) {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lens-scan-'));
    const apkDir = path.join(dir, 'outputs', 'apk', 'release');
    fs.mkdirSync(apkDir, {recursive: true});
    const apk = path.join(apkDir, 'app-release.apk');
    fs.writeFileSync(apk, zipSync({'classes.dex': strToU8('La/b; Lc/d;')}));
    if (mappingLines) {
        const mapDir = path.join(dir, 'outputs', 'mapping', 'release');
        fs.mkdirSync(mapDir, {recursive: true});
        fs.writeFileSync(path.join(mapDir, 'mapping.txt'), mappingLines.join('\n') + '\n');
    }
    return apk;
}

const scan = (apk: string) => spawnSync('node', [SCRIPT, apk], {encoding: 'utf8'});

afterEach(() => {
    if (dir) fs.rmSync(dir, {recursive: true, force: true});
    dir = '';
});

describe('telemetry scan on a shrunk (R8) build', () => {
    it('finds a tracker whose classes were renamed, through the R8 name map', () => {
        // Regression (Dec 2026): R8 renames classes, so the DEX no longer shows
        // "com/google/firebase/analytics". Only mapping.txt keeps the real name.
        const apk = fakeBuild([
            'com.getcapacitor.Bridge -> com.getcapacitor.Bridge:',
            'com.google.firebase.analytics.FirebaseAnalytics -> a.b:',
        ]);
        const r = scan(apk);
        expect(r.status).toBe(1);
        expect(r.stderr).toContain('firebase-analytics @ mapping.txt');
    });

    it('passes a shrunk build with no tracker', () => {
        const r = scan(fakeBuild(['com.getcapacitor.Bridge -> a.c:']));
        expect(r.status).toBe(0);
        expect(r.stdout).toContain('mapping.txt');
    });

    it('still works when there is no name map', () => {
        const r = scan(fakeBuild(null));
        expect(r.status).toBe(0);
        expect(r.stdout).toContain('Name map: none found');
    });
});
