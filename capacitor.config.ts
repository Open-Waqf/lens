import type {CapacitorConfig} from '@capacitor/cli';

const config: CapacitorConfig = {
    appId: 'org.openwaqf.lens',
    appName: 'Sahifah Lens',
    webDir: 'dist',
    // The colour behind the page until the app has drawn itself. Without it a phone in light
    // mode shows a white flash between the dark launch screen and the dark app.
    backgroundColor: '#020617',
    plugins: {
        // Light icons on both system bars: the app has only a dark design. With the phone in
        // light mode the default turned the status bar icons dark on the dark app, almost
        // invisible (seen on a phone, Nov 2026).
        SystemBars: {
            style: 'DARK',
        },
    },
};

export default config;
