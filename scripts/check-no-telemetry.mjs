#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import {unzipSync} from 'fflate';

const DEFAULT_APK_PATH = path.join('android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');

const SIGNATURES = [
    {id: 'firebase-analytics', needles: ['com/google/firebase/analytics', 'firebase-analytics']},
    {id: 'firebase-crashlytics', needles: ['com/google/firebase/crashlytics', 'crashlytics']},
    {id: 'sentry', needles: ['io/sentry', 'sentry.io']},
    {id: 'amplitude', needles: ['com/amplitude', 'api.amplitude.com']},
    {id: 'mixpanel', needles: ['com/mixpanel', 'api.mixpanel.com']},
    {id: 'segment', needles: ['com/segment/analytics', 'cdn.segment.com']},
    {id: 'appsflyer', needles: ['com/appsflyer', 'appsflyer']},
    {id: 'bugsnag', needles: ['com/bugsnag', 'bugsnag']},
    {id: 'datadog', needles: ['com/datadog', 'datadoghq']},
    {id: 'posthog', needles: ['posthog', 'app.posthog.com']},
];

function parseArgs(argv) {
    let apkPath = DEFAULT_APK_PATH;
    let reportPath = '';
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--report' && argv[i + 1]) {
            reportPath = argv[i + 1];
            i++;
            continue;
        }
        if (!arg.startsWith('--')) {
            apkPath = arg;
        }
    }
    return {apkPath, reportPath};
}

function toAsciiLower(buf) {
    let out = '';
    out = Buffer.from(buf).toString('latin1').toLowerCase();
    return out;
}

function findHits(source, label, hits) {
    for (const sig of SIGNATURES) {
        for (const needle of sig.needles) {
            if (source.includes(needle)) {
                hits.push(`${sig.id} @ ${label} (${needle})`);
                break;
            }
        }
    }
}

// The R8 name map that belongs to a build output, or '' when there is none:
// .../outputs/apk/release/app-release.apk -> .../outputs/mapping/release/mapping.txt
function mappingFor(apkPath) {
    const m = path.resolve(apkPath).match(/^(.*[\\/]outputs)[\\/](?:apk|bundle)[\\/]([^\\/]+)[\\/]/);
    if (!m) return '';
    const mappingPath = path.join(m[1], 'mapping', m[2], 'mapping.txt');
    return fs.existsSync(mappingPath) ? mappingPath : '';
}

function writeReport(reportPath, lines) {
    if (!reportPath) return;
    fs.mkdirSync(path.dirname(reportPath), {recursive: true});
    fs.writeFileSync(reportPath, lines.join('\n') + '\n', 'utf8');
}

function main() {
    const {apkPath, reportPath} = parseArgs(process.argv.slice(2));
    if (!fs.existsSync(apkPath)) {
        console.error(`APK not found: ${apkPath}`);
        process.exit(2);
    }

    const bytes = fs.readFileSync(apkPath);
    const entries = unzipSync(bytes);
    const names = Object.keys(entries);

    const hits = [];
    for (const name of names) {
        const lowerName = name.toLowerCase();
        findHits(lowerName, `entry:${name}`, hits);
    }

    for (const [name, content] of Object.entries(entries)) {
        const lowerName = name.toLowerCase();
        if (!(
            lowerName.endsWith('.dex')
            || lowerName.endsWith('.xml')
            || lowerName.endsWith('.txt')
            || lowerName.endsWith('.json')
            || lowerName.endsWith('.mf')
            || lowerName.endsWith('.properties')
            || lowerName.endsWith('.so')
            || lowerName.endsWith('.arsc')
        )) {
            continue;
        }
        const source = toAsciiLower(content);
        findHits(source, `content:${name}`, hits);
    }

    // The build is shrunk by R8, which renames most classes, so a tracker's class path is
    // no longer readable in the DEX. R8 writes the real names to mapping.txt: scan that too.
    const mappingPath = mappingFor(apkPath);
    if (mappingPath) {
        const mapping = fs.readFileSync(mappingPath, 'latin1').toLowerCase();
        findHits(mapping, 'mapping.txt', hits);
        // The map writes class names with dots; the signatures use slashes.
        findHits(mapping.replaceAll('.', '/'), 'mapping.txt', hits);
    }

    const uniqueHits = Array.from(new Set(hits));
    const reportLines = [
        `APK: ${apkPath}`,
        `Name map: ${mappingPath || 'none found (build not shrunk, or scanned outside the build folder)'}`,
        `Entries scanned: ${names.length}`,
        `Telemetry hits: ${uniqueHits.length}`,
        '',
    ];

    if (uniqueHits.length === 0) {
        reportLines.push('PASS: No telemetry/analytics SDK signatures detected.');
        writeReport(reportPath, reportLines);
        console.log(reportLines.join('\n'));
        process.exit(0);
    }

    reportLines.push('FAIL: Telemetry/analytics SDK signatures detected:');
    for (const hit of uniqueHits) {
        reportLines.push(`- ${hit}`);
    }
    writeReport(reportPath, reportLines);
    console.error(reportLines.join('\n'));
    process.exit(1);
}

main();

