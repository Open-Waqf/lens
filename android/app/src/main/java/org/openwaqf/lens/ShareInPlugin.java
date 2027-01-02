package org.openwaqf.lens;

import android.content.Intent;
import android.net.Uri;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.ArrayList;

/**
 * "Share to Lens": another app (a chat, the gallery) shares one or several photos and picks
 * Lens (the intent filters are in AndroidManifest.xml).
 *
 * Only the addresses (content://) are kept here. The page reads the bytes itself, through
 * Capacitor's local server, after the unlock when App Lock is on. Nothing is copied and
 * nothing is saved until the user saves the page.
 */
@CapacitorPlugin(name = "ShareIn")
public class ShareInPlugin extends Plugin {
    /** Set by MainActivity. True: Android rebuilt the screen, its intent is an old one. */
    static boolean restored = false;

    /** The same limit as the pages of one import (MAX_PAGES_PER_BATCH). */
    private static final int MAX = 50;

    private final ArrayList<Uri> pending = new ArrayList<>();
    private int refused = 0;
    private int tooMany = 0;

    @Override
    public void load() {
        Intent start = getActivity().getIntent();
        if (!restored) {
            read(start);
        } else if (start != null) {
            // Capacitor hands the start intent to handleOnNewIntent as well, right after this:
            // without its share, the same photos are not imported a second time.
            start.setAction(Intent.ACTION_MAIN);
            start.removeExtra(Intent.EXTRA_STREAM);
        }
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        if (read(intent)) notifyListeners("shared", new JSObject(), true);
    }

    @SuppressWarnings("deprecation")
    private synchronized boolean read(Intent intent) {
        if (intent == null) return false;
        boolean one = Intent.ACTION_SEND.equals(intent.getAction());
        boolean many = Intent.ACTION_SEND_MULTIPLE.equals(intent.getAction());
        if (!one && !many) return false;
        // Opened again from the recent apps list: Android hands the old share back.
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return false;

        ArrayList<Uri> uris = new ArrayList<>();
        try {
            if (one) {
                Uri uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
                if (uri != null) uris.add(uri);
            } else {
                ArrayList<Uri> list = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
                if (list != null) uris.addAll(list);
            }
        } catch (Exception e) {
            // A share that cannot be read is treated as "not a photo".
        }
        // The same share is never read twice.
        intent.setAction(Intent.ACTION_MAIN);
        intent.removeExtra(Intent.EXTRA_STREAM);

        pending.clear();
        tooMany = 0;
        refused = uris.isEmpty() ? 1 : 0; // text or something else that is not a file
        for (Uri uri : uris) {
            // Only addresses another app lends us. Never a file path: a path could point
            // into Lens's own private folder.
            if (uri == null || !"content".equals(uri.getScheme())) refused++;
            else if (pending.size() < MAX) pending.add(uri);
            else tooMany++;
        }
        return true;
    }

    /** The photos waiting to be opened, once. { items: [{uri, mimeType}], refused, tooMany } */
    @PluginMethod
    public synchronized void take(PluginCall call) {
        JSArray items = new JSArray();
        for (Uri uri : pending) {
            JSObject item = new JSObject();
            item.put("uri", uri.toString());
            try {
                item.put("mimeType", getContext().getContentResolver().getType(uri));
            } catch (Exception e) {
                // No type: the page looks at the first bytes anyway.
            }
            items.put(item);
        }
        JSObject out = new JSObject();
        out.put("items", items);
        out.put("refused", refused);
        out.put("tooMany", tooMany);
        pending.clear();
        refused = 0;
        tooMany = 0;
        call.resolve(out);
    }
}
