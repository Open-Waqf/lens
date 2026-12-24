import {BiometryType, NativeBiometric} from '@capgo/capacitor-native-biometric';
import {Capacitor} from '@capacitor/core';
import {settings} from './settings';
import {t} from '../lib/i18n';

const WEBAUTHN_ID_KEY = 'sahifah.webauthn_id';

export class AuthService {
    private static _isUnlocked = false;

    private static _promptInFlight: Promise<boolean> | null = null;
    private static _resumeBypassTokens: Array<{ expiresAt: number; reason: string }> = [];

    private static readonly DEFAULT_BYPASS_TTL_MS = 30_000;
    // Share sheets can take time (composing email, uploading to cloud, slow connection)
    static readonly SHARE_BYPASS_TTL_MS = 300_000; // 5 minutes
    // File pickers are typically quick interactions
    static readonly PICKER_BYPASS_TTL_MS = 120_000; // 2 minutes

    static ignoreNextResumeForExternalAction(reason = 'external-action', ttlMs = this.DEFAULT_BYPASS_TTL_MS) {
        const safeTtl = Number.isFinite(ttlMs) ? Math.max(1000, Math.floor(ttlMs)) : this.DEFAULT_BYPASS_TTL_MS;
        this._resumeBypassTokens.push({
            expiresAt: Date.now() + safeTtl,
            reason,
        });
    }

    /**
     * The app is in front again: the external screen (share sheet, picker, scanner) is over,
     * so its pass is used up. Before Dec 2026 the pass lasted its whole time (5 minutes after
     * a share): the app could be left and opened again with no lock (seen on a phone).
     */
    static endExternalActions() {
        this._resumeBypassTokens = [];
    }

    /**
     * Can this phone unlock Lens: with a fingerprint or face, or with the phone's own PIN,
     * pattern or password. Before Dec 2026 only a fingerprint counted: with the
     * fingerprints removed from the phone, a locked library could not be opened at all.
     */
    static async canUnlock(): Promise<boolean> {
        try {
            return (await NativeBiometric.isAvailable({useFallback: true})).isAvailable;
        } catch {
            return false;
        }
    }

    static setIgnoreNextResume(val: boolean) {
        if (val) {
            this.ignoreNextResumeForExternalAction('legacy');
            return;
        }
        this._resumeBypassTokens = [];
    }

    static get isPrompting() {
        return this._promptInFlight !== null;
    }

    static async isAuthenticated(): Promise<boolean> {
        if (this._isUnlocked) return true;
        const currentSettings = await settings.get();
        if (!currentSettings.requireAuth) return true;
        return this._isUnlocked;
    }

    static lock(): void {
        if (this.isPrompting) return;

        // Leaving for a known external screen (share sheet, file picker, scanner) does not
        // lock. The pass ends when the app is in front again (endExternalActions), or when
        // its time runs out.
        if (this._hasActiveResumeBypassToken()) {
            return;
        }

        this._isUnlocked = false;
    }

    static async promptAuth(): Promise<boolean> {
        if (this._isUnlocked) return true;

        // If a prompt is already running, return the existing promise
        if (this._promptInFlight) return this._promptInFlight;

        this._promptInFlight = (async () => {
            if (Capacitor.isNativePlatform()) {
                try {
                    await NativeBiometric.verifyIdentity({
                        reason: t('auth.locked_body'),
                        title: t('auth.prompt_title'),
                        // Fingerprint or face, and the phone's PIN, pattern or password.
                        allowedBiometryTypes: [BiometryType.MULTIPLE, BiometryType.DEVICE_CREDENTIAL],
                    });
                    this._isUnlocked = true;
                    return true;
                } catch {
                    this._isUnlocked = false;
                    return false;
                }
            }
            const ok = await this._webAuthnVerify();
            this._isUnlocked = ok;
            return ok;
        })();

        try {
            return await this._promptInFlight;
        } finally {
            this._promptInFlight = null; // Clear the guard when done
        }
    }

    static async setupAuth(): Promise<boolean> {
        if (Capacitor.isNativePlatform()) {
            try {
                if (!(await this.canUnlock())) return false;

                // Reuse the shared, guarded prompt logic
                // This ensures _isUnlocked is set and _promptInFlight is handled
                return await this.promptAuth();
            } catch (e) {
                return false;
            }
        } else {
            const success = await this._webAuthnRegister();
            if (success) this._isUnlocked = true;
            return success;
        }
    }

    // --- WebAuthn Implementation (Local/Offline) ---

    private static async _webAuthnRegister(): Promise<boolean> {
        try {
            const challenge = new Uint8Array(32);
            window.crypto.getRandomValues(challenge);

            const credential = await navigator.credentials.create({
                publicKey: {
                    challenge,
                    rp: {name: "Sahifah Lens"},
                    user: {
                        id: Uint8Array.from("local-user", c => c.charCodeAt(0)),
                        name: "user@local",
                        displayName: "Vault Owner"
                    },
                    pubKeyCredParams: [{alg: -7, type: "public-key"}],
                    authenticatorSelection: {
                        authenticatorAttachment: "platform",
                        userVerification: "required"
                    },
                    timeout: 60000
                }
            }) as PublicKeyCredential;

            if (credential) {
                localStorage.setItem(WEBAUTHN_ID_KEY, this._bufferToBase64(credential.rawId));
                return true;
            }
        } catch (e) {
            console.warn("WebAuthn Setup Failed", e);
        }
        return false;
    }

    private static async _webAuthnVerify(): Promise<boolean> {
        const storedId = localStorage.getItem(WEBAUTHN_ID_KEY);
        if (!storedId) return false;

        try {
            const challenge = new Uint8Array(32);
            window.crypto.getRandomValues(challenge);

            const credential = await navigator.credentials.get({
                publicKey: {
                    challenge,
                    allowCredentials: [{
                        id: this._base64ToBuffer(storedId),
                        type: "public-key"
                    }],
                    userVerification: "required"
                }
            }) as PublicKeyCredential | null;

            if (!credential) return false;

            const response = credential.response as AuthenticatorAssertionResponse;
            return verifyWebAuthnClientData(response.clientDataJSON, challenge);
        } catch (e) {
            console.warn("WebAuthn Verify Failed", e);
        }
        return false;
    }

    // --- Helpers ---

    private static _bufferToBase64(buffer: ArrayBuffer): string {
        const bytes = new Uint8Array(buffer);
        let binary = '';
        const chunk = 0x8000;
        for (let i = 0; i < bytes.length; i += chunk) {
            const part = bytes.subarray(i, i + chunk);
            binary += String.fromCharCode(...part);
        }
        return btoa(binary);
    }

    private static _base64ToBuffer(base64: string): ArrayBuffer {
        return Uint8Array.from(atob(base64), c => c.charCodeAt(0)).buffer;
    }

    private static _hasActiveResumeBypassToken(): boolean {
        const now = Date.now();
        this._resumeBypassTokens = this._resumeBypassTokens.filter(t => t.expiresAt > now);
        return this._resumeBypassTokens.length > 0;
    }
}

// Exported for unit testing. Verifies the clientDataJSON fields we can validate
// without a server: type, challenge, and origin. Full signature verification
// requires the stored public key and is not possible in a fully offline PWA.
export function verifyWebAuthnClientData(clientDataJSON: ArrayBuffer, expectedChallenge: Uint8Array): boolean {
    try {
        const clientData = JSON.parse(new TextDecoder().decode(clientDataJSON));
        if (clientData.type !== 'webauthn.get') return false;
        if (clientData.challenge !== bufferToBase64Url(expectedChallenge)) return false;
        if (clientData.origin !== window.location.origin) return false;
        return true;
    } catch {
        return false;
    }
}

function bufferToBase64Url(buf: Uint8Array): string {
    let binary = '';
    for (let i = 0; i < buf.length; i++) binary += String.fromCharCode(buf[i]);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}
