package com.findstay.verification.internal;

import javax.imageio.ImageIO;
import javax.imageio.ImageReadParam;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Iterator;
import java.util.Optional;

/**
 * Local checks that need no provider: rejects blank and icon-sized pictures and files that are not
 * images or PDFs. It cannot tell an unrelated photograph from a Ghana Card. JPEG and PNG pixels are
 * inspected; PDF and WebP are passed through to review.
 */
final class GhanaCardImageQuality {

    private static final int MIN_LONG_SIDE = 500;
    private static final int MIN_SHORT_SIDE = 300;
    private static final double MIN_BRIGHTNESS_DEVIATION = 8.0;
    private static final int SAMPLED_SIDE = 200;

    private GhanaCardImageQuality() {
    }

    /** Returns what is wrong with the file, or empty when it is acceptable. */
    static Optional<String> problem(byte[] bytes) {
        if (startsWith(bytes, 0, "%PDF") || (startsWith(bytes, 0, "RIFF") && startsWith(bytes, 8, "WEBP"))) {
            return Optional.empty();
        }
        try (ImageInputStream input = ImageIO.createImageInputStream(new ByteArrayInputStream(bytes))) {
            Iterator<ImageReader> readers = ImageIO.getImageReaders(input);
            if (!readers.hasNext()) {
                return Optional.of("is not a readable photo");
            }
            ImageReader reader = readers.next();
            try {
                reader.setInput(input);
                int width = reader.getWidth(0);
                int height = reader.getHeight(0);
                if (Math.max(width, height) < MIN_LONG_SIDE || Math.min(width, height) < MIN_SHORT_SIDE) {
                    return Optional.of("is too small to read");
                }
                // Subsample so a very large image is never decoded at full size.
                ImageReadParam param = reader.getDefaultReadParam();
                int step = Math.max(1, Math.max(width, height) / SAMPLED_SIDE);
                param.setSourceSubsampling(step, step, 0, 0);
                return isBlank(reader.read(0, param)) ? Optional.of("appears to be blank") : Optional.empty();
            } finally {
                reader.dispose();
            }
        } catch (IOException | RuntimeException ex) {
            return Optional.of("is not a readable photo");
        }
    }

    private static boolean isBlank(BufferedImage image) {
        double sum = 0;
        double sumOfSquares = 0;
        for (int y = 0; y < image.getHeight(); y++) {
            for (int x = 0; x < image.getWidth(); x++) {
                int rgb = image.getRGB(x, y);
                double brightness = 0.299 * ((rgb >> 16) & 0xff) + 0.587 * ((rgb >> 8) & 0xff)
                        + 0.114 * (rgb & 0xff);
                sum += brightness;
                sumOfSquares += brightness * brightness;
            }
        }
        double count = (double) image.getWidth() * image.getHeight();
        double mean = sum / count;
        return Math.sqrt(Math.max(0, sumOfSquares / count - mean * mean)) < MIN_BRIGHTNESS_DEVIATION;
    }

    private static boolean startsWith(byte[] bytes, int offset, String magic) {
        if (bytes.length < offset + magic.length()) {
            return false;
        }
        for (int i = 0; i < magic.length(); i++) {
            if (bytes[offset + i] != (byte) magic.charAt(i)) {
                return false;
            }
        }
        return true;
    }
}
