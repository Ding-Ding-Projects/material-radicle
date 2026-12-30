package dev.dingding.materialradicle.phone;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.provider.DocumentsContract;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.nio.channels.FileChannel;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.security.KeyFactory;
import java.security.KeyPairGenerator;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.PublicKey;
import java.security.spec.MGF1ParameterSpec;
import java.security.spec.X509EncodedKeySpec;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.OAEPParameterSpec;
import javax.crypto.spec.PSource;
import okhttp3.Call;
import okhttp3.Callback;
import okhttp3.CookieJar;
import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;

/**
 * What the page cannot do by itself: files in the app's own folder, the phone's key store with the
 * face or fingerprint, requests to a host, and saving a file where the person chooses.
 */
@CapacitorPlugin(name = "Phone")
public class PhonePlugin extends Plugin {

    private static final Pattern NAME = Pattern.compile("[A-Za-z0-9][A-Za-z0-9._-]{0,79}");
    private static final OAEPParameterSpec OAEP = new OAEPParameterSpec("SHA-256", "MGF1", MGF1ParameterSpec.SHA1, PSource.PSpecified.DEFAULT);
    private final Map<String, FileOutputStream> writers = new HashMap<>();
    private final Map<String, OutputStream> saves = new HashMap<>();
    private final Map<String, Uri> saveUris = new HashMap<>();
    // No cookie jar and no redirects: a session or a password never follows to another address.
    private final OkHttpClient http = new OkHttpClient.Builder()
        .cookieJar(CookieJar.NO_COOKIES)
        .followRedirects(false)
        .followSslRedirects(false)
        .connectTimeout(15, TimeUnit.SECONDS)
        .build();

    private interface Work { JSObject run() throws Exception; }

    private void answer(PluginCall call, Work work) {
        try {
            call.resolve(work.run());
        } catch (Exception e) {
            call.reject(e.getMessage() == null ? e.toString() : e.getMessage());
        }
    }

    private static JSObject none() { return new JSObject(); }

    private static byte[] unb64(String s) { return Base64.decode(s, Base64.NO_WRAP); }

    private static String b64(byte[] b) { return Base64.encodeToString(b, Base64.NO_WRAP); }

    // --- Files of Storage ---

    private File root() throws IOException {
        File dir = new File(getContext().getFilesDir(), "storage");
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("The folder of Storage could not be made.");
        return dir;
    }

    private File file(PluginCall call, String key) throws IOException {
        String name = call.getString(key, "");
        if (!NAME.matcher(name).matches()) throw new IOException("That file name is not allowed.");
        return new File(root(), name);
    }

    /** Makes a rename or a delete itself survive a sudden power-off. */
    private void settle() throws IOException {
        try (FileChannel c = FileChannel.open(root().toPath(), StandardOpenOption.READ)) { c.force(true); } catch (IOException ignored) { /* not every file system allows it */ }
    }

    @PluginMethod
    public void storeList(PluginCall call) {
        answer(call, () -> {
            JSArray files = new JSArray();
            File[] all = root().listFiles();
            if (all == null) throw new IOException("The folder of Storage cannot be read.");
            for (File f : all) {
                JSObject o = new JSObject();
                o.put("name", f.getName());
                o.put("size", f.length());
                files.put(o);
            }
            JSObject r = new JSObject();
            r.put("files", files);
            return r;
        });
    }

    @PluginMethod
    public void storeRead(PluginCall call) {
        answer(call, () -> {
            long offset = call.getData().getLong("offset");
            int length = call.getData().getInt("length");
            if (offset < 0 || length < 0 || length > 16 * 1024 * 1024) throw new IOException("That part of a file cannot be read.");
            try (RandomAccessFile f = new RandomAccessFile(file(call, "name"), "r")) {
                byte[] b = new byte[(int) Math.max(0, Math.min(length, f.length() - offset))];
                f.seek(offset);
                f.readFully(b);
                JSObject r = new JSObject();
                r.put("data", b64(b));
                return r;
            }
        });
    }

    @PluginMethod
    public void storeCreate(PluginCall call) {
        answer(call, () -> {
            File f = file(call, "name");
            FileOutputStream before = writers.remove(f.getName());
            if (before != null) before.close();
            writers.put(f.getName(), new FileOutputStream(f, false));
            return none();
        });
    }

    @PluginMethod
    public void storeAppend(PluginCall call) {
        answer(call, () -> {
            FileOutputStream w = writers.get(call.getString("name", ""));
            if (w == null) throw new IOException("That file is not being written.");
            w.write(unb64(call.getString("data", "")));
            return none();
        });
    }

    @PluginMethod
    public void storeClose(PluginCall call) {
        answer(call, () -> {
            FileOutputStream w = writers.remove(call.getString("name", ""));
            if (w == null) throw new IOException("That file is not being written.");
            try { w.getFD().sync(); } finally { w.close(); }
            return none();
        });
    }

    @PluginMethod
    public void storeAbort(PluginCall call) {
        answer(call, () -> {
            FileOutputStream w = writers.remove(call.getString("name", ""));
            if (w != null) w.close();
            Files.deleteIfExists(file(call, "name").toPath());
            return none();
        });
    }

    @PluginMethod
    public void storeRename(PluginCall call) {
        answer(call, () -> {
            Files.move(file(call, "from").toPath(), file(call, "to").toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
            settle();
            return none();
        });
    }

    @PluginMethod
    public void storeRemove(PluginCall call) {
        answer(call, () -> {
            Files.deleteIfExists(file(call, "name").toPath());
            settle();
            return none();
        });
    }

    @PluginMethod
    public void storeFree(PluginCall call) {
        answer(call, () -> {
            JSObject r = new JSObject();
            r.put("free", root().getUsableSpace());
            return r;
        });
    }

    // --- The key store ---

    private SharedPreferences prefs() { return getContext().getSharedPreferences("phone-keys", Context.MODE_PRIVATE); }

    private static KeyStore keyStore() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        return ks;
    }

    private static SecretKey plainKey() throws Exception {
        KeyStore ks = keyStore();
        if (ks.getKey("phone.plain", null) instanceof SecretKey key) return key;
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder("phone.plain", KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
        return g.generateKey();
    }

    /** Sealed with a public key, so saving asks nothing; opening needs the private one, which the phone frees only after the face or fingerprint. */
    private static byte[] sealGuarded(byte[] value) throws Exception {
        KeyPairGenerator g = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_RSA, "AndroidKeyStore");
        KeyGenParameterSpec.Builder b = new KeyGenParameterSpec.Builder("phone.guarded", KeyProperties.PURPOSE_DECRYPT)
            .setKeySize(2048).setDigests(KeyProperties.DIGEST_SHA256, KeyProperties.DIGEST_SHA1).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_RSA_OAEP)
            .setUserAuthenticationRequired(true).setInvalidatedByBiometricEnrollment(true);
        if (Build.VERSION.SDK_INT >= 30) b.setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG);
        g.initialize(b.build());
        PublicKey key = g.generateKeyPair().getPublic();
        PublicKey free = KeyFactory.getInstance(key.getAlgorithm()).generatePublic(new X509EncodedKeySpec(key.getEncoded()));
        Cipher c = Cipher.getInstance("RSA/ECB/OAEPPadding");
        c.init(Cipher.ENCRYPT_MODE, free, OAEP);
        return c.doFinal(value);
    }

    @PluginMethod
    public void keySave(PluginCall call) {
        answer(call, () -> {
            String name = call.getString("name", "");
            byte[] value = call.getString("value", "").getBytes(StandardCharsets.UTF_8);
            boolean guarded = Boolean.TRUE.equals(call.getBoolean("guarded", false));
            String kept;
            if (guarded) {
                kept = "g:" + b64(sealGuarded(value));
            } else {
                Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
                c.init(Cipher.ENCRYPT_MODE, plainKey());
                c.updateAAD(name.getBytes(StandardCharsets.UTF_8));
                kept = "p:" + b64(c.getIV()) + ":" + b64(c.doFinal(value));
            }
            if (!prefs().edit().putString(name, kept).commit()) throw new IOException("The key could not be kept.");
            return none();
        });
    }

    @PluginMethod
    public void keyState(PluginCall call) {
        answer(call, () -> {
            String kept = prefs().getString(call.getString("name", ""), null);
            JSObject r = new JSObject();
            r.put("state", kept == null ? "none" : kept.startsWith("g:") ? "guarded" : "open");
            return r;
        });
    }

    @PluginMethod
    public void keyRemove(PluginCall call) {
        answer(call, () -> {
            String name = call.getString("name", "");
            String kept = prefs().getString(name, null);
            if (!prefs().edit().remove(name).commit()) throw new IOException("The key could not be taken away.");
            if (kept != null && kept.startsWith("g:")) keyStore().deleteEntry("phone.guarded");
            return none();
        });
    }

    @PluginMethod
    public void keyReset(PluginCall call) {
        answer(call, () -> {
            if (!prefs().edit().clear().commit()) throw new IOException("The keys could not be taken away.");
            return none();
        });
    }

    @PluginMethod
    public void biometrics(PluginCall call) {
        answer(call, () -> {
            JSObject r = new JSObject();
            r.put("available", BiometricManager.from(getContext()).canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG) == BiometricManager.BIOMETRIC_SUCCESS);
            r.put("kind", "touch");
            return r;
        });
    }

    private static JSObject value(byte[] b) {
        JSObject r = new JSObject();
        r.put("value", b == null ? JSObject.NULL : new String(b, StandardCharsets.UTF_8));
        return r;
    }

    @PluginMethod
    public void keyLoad(PluginCall call) {
        String name = call.getString("name", "");
        String kept = prefs().getString(name, null);
        if (kept == null) { call.resolve(value(null)); return; }
        try {
            if (kept.startsWith("p:")) {
                String[] p = kept.split(":");
                Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
                c.init(Cipher.DECRYPT_MODE, plainKey(), new GCMParameterSpec(128, unb64(p[1])));
                c.updateAAD(name.getBytes(StandardCharsets.UTF_8));
                call.resolve(value(c.doFinal(unb64(p[2]))));
                return;
            }
            Cipher c = Cipher.getInstance("RSA/ECB/OAEPPadding");
            c.init(Cipher.DECRYPT_MODE, (PrivateKey) keyStore().getKey("phone.guarded", null), OAEP);
            getActivity().runOnUiThread(() -> ask(call, c, unb64(kept.substring(2))));
        } catch (Exception e) {
            // A new face or fingerprint was added, or the phone's lock was removed: only the password opens it now.
            call.resolve(value(null));
        }
    }

    private void ask(PluginCall call, Cipher cipher, byte[] sealed) {
        BiometricPrompt prompt = new BiometricPrompt(getActivity(), ContextCompat.getMainExecutor(getContext()), new BiometricPrompt.AuthenticationCallback() {
            @Override
            public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                try { call.resolve(value(result.getCryptoObject().getCipher().doFinal(sealed))); } catch (Exception e) { call.resolve(value(null)); }
            }

            @Override
            public void onAuthenticationError(int code, @NonNull CharSequence text) { call.resolve(value(null)); }
        });
        prompt.authenticate(new BiometricPrompt.PromptInfo.Builder()
            .setTitle(call.getString("title", "Storage"))
            .setNegativeButtonText(call.getString("cancel", "Use the password"))
            .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
            .build(), new BiometricPrompt.CryptoObject(cipher));
    }

    // --- Requests to a host ---

    private Request request(PluginCall call) throws Exception {
        Request.Builder b = new Request.Builder().url(call.getString("url", ""));
        JSObject headers = call.getObject("headers", new JSObject());
        for (Iterator<String> it = headers.keys(); it.hasNext();) { String k = it.next(); b.header(k, headers.getString(k)); }
        String method = call.getString("method", "GET");
        String text = call.getString("body"), raw = call.getString("bytes");
        byte[] body = raw != null ? unb64(raw) : text != null ? text.getBytes(StandardCharsets.UTF_8) : null;
        if (body == null && !method.equals("GET") && !method.equals("HEAD")) body = new byte[0];
        return b.method(method, body == null ? null : RequestBody.create(body, (MediaType) null)).build();
    }

    private OkHttpClient within(PluginCall call) {
        int ms = call.getInt("timeout", 30_000);
        return http.newBuilder().callTimeout(ms, TimeUnit.MILLISECONDS).readTimeout(ms, TimeUnit.MILLISECONDS).writeTimeout(ms, TimeUnit.MILLISECONDS).build();
    }

    @PluginMethod
    public void http(PluginCall call) {
        try {
            within(call).newCall(request(call)).enqueue(new Callback() {
                @Override
                public void onFailure(@NonNull Call c, @NonNull IOException e) { call.reject(e.getMessage() == null ? e.toString() : e.getMessage(), e instanceof java.io.InterruptedIOException ? "TIMEOUT" : "NETWORK"); }

                @Override
                public void onResponse(@NonNull Call c, @NonNull Response res) {
                    answer(call, () -> {
                        try (res) {
                            JSObject r = new JSObject();
                            r.put("status", res.code());
                            r.put("cookies", new JSArray(res.headers("Set-Cookie")));
                            r.put("type", res.header("Content-Type", ""));
                            r.put("bytes", b64(res.body().bytes()));
                            return r;
                        }
                    });
                }
            });
        } catch (Exception e) {
            call.reject(e.getMessage() == null ? e.toString() : e.getMessage(), "NETWORK");
        }
    }

    // --- Saving a file where the person chooses ---

    @PluginMethod
    public void saveStart(PluginCall call) {
        String type = call.getString("type", "");
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
            .setType(type.matches("[\\w.+-]+/[\\w.+-]+") ? type : "application/octet-stream").putExtra(Intent.EXTRA_TITLE, call.getString("name", "file"));
        startActivityForResult(call, i, "saveChosen");
    }

    @ActivityCallback
    private void saveChosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        answer(call, () -> {
            JSObject r = new JSObject();
            Uri uri = result.getResultCode() == Activity.RESULT_OK && result.getData() != null ? result.getData().getData() : null;
            if (uri == null) { r.put("handle", JSObject.NULL); return r; }
            String handle = UUID.randomUUID().toString();
            saves.put(handle, getContext().getContentResolver().openOutputStream(uri, "wt"));
            saveUris.put(handle, uri);
            r.put("handle", handle);
            return r;
        });
    }

    @PluginMethod
    public void saveAppend(PluginCall call) {
        answer(call, () -> {
            OutputStream o = saves.get(call.getString("handle", ""));
            if (o == null) throw new IOException("That file is not being saved.");
            o.write(unb64(call.getString("data", "")));
            return none();
        });
    }

    /** Ends a save. When it did not finish, the half file is taken away again. */
    @PluginMethod
    public void saveEnd(PluginCall call) {
        answer(call, () -> {
            String handle = call.getString("handle", "");
            OutputStream o = saves.remove(handle);
            Uri uri = saveUris.remove(handle);
            boolean whole = Boolean.TRUE.equals(call.getBoolean("whole", false));
            if (o != null) { try { o.close(); } catch (IOException e) { if (whole) throw e; } }
            if (!whole && uri != null) { try { DocumentsContract.deleteDocument(getContext().getContentResolver(), uri); } catch (Exception ignored) { /* the place does not allow it */ } }
            JSObject r = new JSObject();
            r.put("saved", whole);
            return r;
        });
    }

    /** Sends the answer of a host straight into a chosen file, whatever its size. */
    @PluginMethod
    public void saveFrom(PluginCall call) {
        try {
            OutputStream o = saves.get(call.getString("handle", ""));
            if (o == null) throw new IOException("That file is not being saved.");
            within(call).newCall(request(call)).enqueue(new Callback() {
                @Override
                public void onFailure(@NonNull Call c, @NonNull IOException e) { call.reject(e.getMessage() == null ? e.toString() : e.getMessage()); }

                @Override
                public void onResponse(@NonNull Call c, @NonNull Response res) {
                    answer(call, () -> {
                        try (res; InputStream in = res.body().byteStream()) {
                            if (!res.isSuccessful()) throw new IOException("The host answered " + res.code() + ".");
                            byte[] b = new byte[1 << 16];
                            for (int n; (n = in.read(b)) >= 0;) o.write(b, 0, n);
                            return none();
                        }
                    });
                }
            });
        } catch (Exception e) { call.reject(e.getMessage()); }
    }

    // --- The rest ---

    @PluginMethod
    public void info(PluginCall call) {
        answer(call, () -> {
            JSObject r = new JSObject();
            r.put("platform", "android");
            r.put("version", BuildConfig.VERSION_NAME);
            r.put("system", Build.VERSION.RELEASE);
            r.put("signed", BuildConfig.KEPT_KEY);
            return r;
        });
    }

    /** Keeps an open Storage out of the picture that the list of recent apps shows. */
    @PluginMethod
    public void cover(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity().runOnUiThread(() -> {
            if (Build.VERSION.SDK_INT >= 33) getActivity().setRecentsScreenshotEnabled(!on);
            call.resolve();
        });
    }

    @Override
    protected void handleOnPause() { super.handleOnPause(); notifyListeners("away", new JSObject()); }

    @Override
    protected void handleOnResume() { super.handleOnResume(); notifyListeners("back", new JSObject()); }

    @PluginMethod
    public void leave(PluginCall call) { getActivity().moveTaskToBack(true); call.resolve(); }
}
