package com.findstay.payment.internal;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Cipher;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Base64;

/**
 * AES-256-GCM encryption and masking for admin-configured Paystack secret keys
 * (NFR-28, TA-09). Never logs or retains plaintext keys as fields.
 */
@Component
class PaystackConfigCrypto {

    private static final int IV_BYTES = 12;
    private static final int GCM_TAG_BITS = 128;
    private static final int KEY_BYTES = 32;
    private static final String CIPHER_ALGORITHM = "AES/GCM/NoPadding";

    private final SecretKey secretKey;
    private final SecureRandom secureRandom = new SecureRandom();

    PaystackConfigCrypto(@Value("${findstay.pii.encryption-key:}") String base64Key) {
        if (base64Key == null || base64Key.isBlank()) {
            throw new IllegalStateException("FINDSTAY_PII_ENCRYPTION_KEY is not configured.");
        }
        byte[] keyBytes = Base64.getDecoder().decode(base64Key.trim());
        if (keyBytes.length != KEY_BYTES) {
            throw new IllegalStateException("FINDSTAY_PII_ENCRYPTION_KEY must be 32 bytes.");
        }
        this.secretKey = new SecretKeySpec(keyBytes, "AES");
    }

    byte[] encrypt(String plaintext) {
        if (plaintext == null || plaintext.isBlank()) {
            return null;
        }
        try {
            byte[] iv = new byte[IV_BYTES];
            secureRandom.nextBytes(iv);
            Cipher cipher = Cipher.getInstance(CIPHER_ALGORITHM);
            cipher.init(Cipher.ENCRYPT_MODE, secretKey, new GCMParameterSpec(GCM_TAG_BITS, iv));
            byte[] ciphertext = cipher.doFinal(plaintext.trim().getBytes(StandardCharsets.UTF_8));
            byte[] out = new byte[IV_BYTES + ciphertext.length];
            System.arraycopy(iv, 0, out, 0, IV_BYTES);
            System.arraycopy(ciphertext, 0, out, IV_BYTES, ciphertext.length);
            return out;
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to encrypt Paystack credential", ex);
        }
    }

    String decrypt(byte[] encrypted) {
        if (encrypted == null || encrypted.length <= IV_BYTES) {
            return "";
        }
        try {
            byte[] iv = Arrays.copyOfRange(encrypted, 0, IV_BYTES);
            byte[] ciphertext = Arrays.copyOfRange(encrypted, IV_BYTES, encrypted.length);
            Cipher cipher = Cipher.getInstance(CIPHER_ALGORITHM);
            cipher.init(Cipher.DECRYPT_MODE, secretKey, new GCMParameterSpec(GCM_TAG_BITS, iv));
            byte[] plain = cipher.doFinal(ciphertext);
            return new String(plain, StandardCharsets.UTF_8);
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to decrypt Paystack credential", ex);
        }
    }

    static String maskKey(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String trimmed = raw.trim();
        if (trimmed.length() <= 8) {
            return "••••" + trimmed.substring(Math.max(0, trimmed.length() - 4));
        }
        int prefixEnd = Math.min(8, trimmed.length() - 4);
        String prefix = trimmed.substring(0, prefixEnd);
        String tail = trimmed.substring(trimmed.length() - 4);
        return prefix + "••••" + tail;
    }
}
