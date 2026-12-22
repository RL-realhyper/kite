package org.chromium.chrome.browser.kite;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import org.chromium.build.annotations.NullMarked;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.Key;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

@NullMarked
class KiteVault {
    private static final String STORE = "AndroidKeyStore";
    private static final String KEY_NAME = "kite_vault";
    private static final String CIPHER = "AES/GCM/NoPadding";
    private static final int KEY_BITS = 256;
    private static final int TAG_BITS = 128;
    private static final int NONCE_BYTES = 12;
    private static final String FAILED = "";

    private KiteVault() {}

    static String lock(String opened) {
        try {
            Cipher cipher = Cipher.getInstance(CIPHER);
            cipher.init(Cipher.ENCRYPT_MODE, key());
            byte[] nonce = cipher.getIV();
            if (nonce.length != NONCE_BYTES) return FAILED;
            byte[] locked = cipher.doFinal(opened.getBytes(StandardCharsets.UTF_8));
            byte[] stored =
                    ByteBuffer.allocate(nonce.length + locked.length)
                            .put(nonce)
                            .put(locked)
                            .array();
            return Base64.encodeToString(stored, Base64.NO_WRAP);
        } catch (GeneralSecurityException | IOException | RuntimeException problem) {
            return FAILED;
        }
    }

    static String open(String locked) {
        try {
            byte[] stored = Base64.decode(locked, Base64.NO_WRAP);
            if (stored.length <= NONCE_BYTES) return FAILED;
            Cipher cipher = Cipher.getInstance(CIPHER);
            cipher.init(
                    Cipher.DECRYPT_MODE,
                    key(),
                    new GCMParameterSpec(TAG_BITS, stored, 0, NONCE_BYTES));
            byte[] opened = cipher.doFinal(stored, NONCE_BYTES, stored.length - NONCE_BYTES);
            return new String(opened, StandardCharsets.UTF_8);
        } catch (GeneralSecurityException | IOException | RuntimeException problem) {
            return FAILED;
        }
    }

    private static SecretKey key() throws GeneralSecurityException, IOException {
        KeyStore store = KeyStore.getInstance(STORE);
        store.load(null);
        Key saved = store.getKey(KEY_NAME, null);
        if (saved instanceof SecretKey) return (SecretKey) saved;
        KeyGenerator maker = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE);
        maker.init(
                new KeyGenParameterSpec.Builder(
                                KEY_NAME,
                                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                        .setKeySize(KEY_BITS)
                        .build());
        return maker.generateKey();
    }
}
