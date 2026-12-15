package com.findstay.media.internal;

import com.findstay.media.api.MediaServiceApi;
import com.findstay.shared.error.AppException;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.Locale;
import java.util.concurrent.TimeUnit;

/**
 * Local-dev storage endpoint active only when Cloudflare R2 credentials are not configured
 * ({@link LocalStubStorageUrlSigner}). Allows browser direct PUT uploads and image previews to
 * persist and render locally without requiring live R2 credentials.
 */
@RestController
@RequestMapping("/api/v1/media/local")
class LocalMediaController {

    private static final String PREFIX = "/api/v1/media/local/";

    private final StorageUrlSigner urlSigner;
    private final R2Properties r2Properties;
    private final Clock clock;

    LocalMediaController(StorageUrlSigner urlSigner, R2Properties r2Properties, Clock clock) {
        this.urlSigner = urlSigner;
        this.r2Properties = r2Properties;
        this.clock = clock;
    }

    @PutMapping("/{bucket}/**")
    ResponseEntity<Void> uploadLocalObject(
            @PathVariable String bucket,
            @RequestParam(name = "X-Amz-Expires-At", required = false) Long expiresAt,
            @RequestParam(name = "X-Amz-Signature", required = false) String signature,
            HttpServletRequest request
    ) throws IOException {
        if (!(urlSigner instanceof LocalStubStorageUrlSigner localSigner)) {
            return ResponseEntity.notFound().build();
        }
        validateBucket(bucket);
        String storageKey = extractStorageKey(request, bucket);

        if (!localSigner.verifySignedRequest("PUT", bucket, storageKey, expiresAt, signature, clock.instant())) {
            throw AppException.forbidden("Invalid or expired upload signature");
        }

        byte[] bytes = readLimitedBody(request.getInputStream(), MediaServiceApi.MAX_FILE_SIZE_BYTES);
        if (bytes.length == 0) {
            throw AppException.businessRule("Uploaded file cannot be empty");
        }

        localSigner.writeObject(bucket, storageKey, bytes);
        return ResponseEntity.ok().build();
    }

    @GetMapping("/{bucket}/**")
    ResponseEntity<byte[]> readLocalObject(
            @PathVariable String bucket,
            @RequestParam(name = "X-Amz-Expires-At", required = false) Long expiresAt,
            @RequestParam(name = "X-Amz-Signature", required = false) String signature,
            HttpServletRequest request
    ) {
        if (!(urlSigner instanceof LocalStubStorageUrlSigner localSigner)) {
            return ResponseEntity.notFound().build();
        }
        validateBucket(bucket);
        String storageKey = extractStorageKey(request, bucket);

        boolean isPublicBucket = bucket.equals(r2Properties.getPublicBucket());
        if (!isPublicBucket
                && !localSigner.verifySignedRequest("GET", bucket, storageKey, expiresAt, signature, clock.instant())) {
            throw AppException.forbidden("Invalid or expired download signature");
        }

        byte[] bytes = localSigner.readObject(bucket, storageKey);
        if (bytes == null) {
            return ResponseEntity.notFound().build();
        }

        MediaType mediaType = mediaTypeForKey(storageKey);
        CacheControl cacheControl = isPublicBucket
                ? CacheControl.maxAge(1, TimeUnit.HOURS).cachePublic()
                : CacheControl.noStore();

        return ResponseEntity.ok()
                .contentType(mediaType)
                .cacheControl(cacheControl)
                .header("X-Content-Type-Options", "nosniff")
                .body(bytes);
    }

    private void validateBucket(String bucket) {
        if (!bucket.equals(r2Properties.getPublicBucket()) && !bucket.equals(r2Properties.getPrivateBucket())) {
            throw AppException.notFound("MediaBucket", bucket);
        }
    }

    private static String extractStorageKey(HttpServletRequest request, String bucket) {
        String uri = request.getRequestURI();
        String expectedPrefix = PREFIX + bucket + "/";
        if (uri == null || !uri.startsWith(expectedPrefix)) {
            throw AppException.businessRule("Invalid media object path");
        }
        String rawRemainder = uri.substring(expectedPrefix.length());
        if (rawRemainder.isBlank()) {
            throw AppException.businessRule("Missing media object key");
        }
        String[] segments = rawRemainder.split("/", -1);
        StringBuilder decoded = new StringBuilder();
        for (int i = 0; i < segments.length; i++) {
            String seg = URLDecoder.decode(segments[i], StandardCharsets.UTF_8);
            if (seg.isEmpty() || ".".equals(seg) || "..".equals(seg) || seg.contains("\\") || seg.indexOf('\0') >= 0) {
                throw AppException.businessRule("Invalid media object key");
            }
            if (i > 0) {
                decoded.append('/');
            }
            decoded.append(seg);
        }
        return decoded.toString();
    }

    private static byte[] readLimitedBody(InputStream in, long maxBytes) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        long total = 0;
        int read;
        while ((read = in.read(buffer)) != -1) {
            total += read;
            if (total > maxBytes) {
                throw AppException.businessRule("File size exceeds 5 MB upload limit");
            }
            out.write(buffer, 0, read);
        }
        return out.toByteArray();
    }

    private static MediaType mediaTypeForKey(String storageKey) {
        String lower = storageKey.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".webp")) return MediaType.parseMediaType("image/webp");
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return MediaType.IMAGE_JPEG;
        if (lower.endsWith(".png")) return MediaType.IMAGE_PNG;
        if (lower.endsWith(".pdf")) return MediaType.APPLICATION_PDF;
        return MediaType.APPLICATION_OCTET_STREAM;
    }
}
