import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deletePhotoWithAuth,
  formatBytes,
  isSignedUrlExpired,
  MAX_UPLOAD_BYTES,
  reorderPhotos,
  setCoverPhoto,
  validateMediaFile,
  validatePropertyPhotoResolution,
} from '../src/features/media/validation.ts';

test('validateMediaFile enforces 5 MB limit and MIME rules per ownerType', () => {
  // Valid WebP photo under 5 MB
  assert.deepEqual(
    validateMediaFile({ name: 'room.webp', type: 'image/webp', size: 250_000 }, 'PROPERTY_PHOTO'),
    { valid: true },
  );

  // Oversize (> 5 MB) rejected
  const oversize = validateMediaFile(
    { name: 'huge.webp', type: 'image/webp', size: MAX_UPLOAD_BYTES + 1 },
    'PROPERTY_PHOTO',
  );
  assert.equal(oversize.valid, false);
  assert.match(oversize.reason, /5 MB/);

  // PDF rejected for property photo, accepted for verification document
  const pdfPhoto = validateMediaFile(
    { name: 'id.pdf', type: 'application/pdf', size: 120_000 },
    'PROPERTY_PHOTO',
  );
  assert.equal(pdfPhoto.valid, false);

  assert.deepEqual(
    validateMediaFile({ name: 'ghana-card.pdf', type: 'application/pdf', size: 120_000 }, 'VERIFICATION_DOCUMENT'),
    { valid: true },
  );

  // SVG and path traversal rejected
  assert.equal(
    validateMediaFile({ name: 'xss.svg', type: 'image/svg+xml', size: 512 }, 'VERIFICATION_DOCUMENT').valid,
    false,
  );
  assert.equal(
    validateMediaFile({ name: '../other/photo.webp', type: 'image/webp', size: 512 }, 'PROPERTY_PHOTO').valid,
    false,
  );
});

test('isSignedUrlExpired accurately flags expired temporary links', () => {
  const now = Date.parse('2026-11-28T15:00:00Z');
  assert.equal(isSignedUrlExpired('2026-11-28T15:05:00Z', now), false);
  assert.equal(isSignedUrlExpired('2026-11-28T15:00:00Z', now), true);
  assert.equal(isSignedUrlExpired('2026-11-28T14:59:59Z', now), true);
  assert.equal(isSignedUrlExpired('not-a-date', now), true);
});

test('reorderPhotos and setCoverPhoto update positions and cover cleanly', () => {
  const photos = [
    { assetId: 'a', documentId: 'd1', publicUrl: '/a', storageKey: 'k1', sizeBytes: 1000, isCover: true, position: 0 },
    { assetId: 'b', documentId: 'd2', publicUrl: '/b', storageKey: 'k2', sizeBytes: 2000, isCover: false, position: 1 },
    { assetId: 'c', documentId: 'd3', publicUrl: '/c', storageKey: 'k3', sizeBytes: 3000, isCover: false, position: 2 },
  ];

  const reordered = reorderPhotos(photos, 2, 0);
  assert.deepEqual(reordered.map((p) => p.assetId), ['c', 'a', 'b']);
  assert.deepEqual(reordered.map((p) => p.position), [0, 1, 2]);

  const withCover = setCoverPhoto(reordered, 'b');
  assert.deepEqual(withCover.map((p) => p.isCover), [false, false, true]);
  assert.equal(formatBytes(2048), '2 KB');
  assert.equal(formatBytes(5 * 1024 * 1024), '5.0 MB');
});

test('deletePhotoWithAuth blocks deletion when access token is missing or expired', async () => {
  const photos = [
    { assetId: 'a', documentId: 'd1', publicUrl: '/a', storageKey: 'k1', sizeBytes: 1000, isCover: true, position: 0 },
    { assetId: 'b', documentId: 'd2', publicUrl: '/b', storageKey: 'k2', sizeBytes: 2000, isCover: false, position: 1 },
  ];

  // Missing token: server delete must not be called
  let serverCalls = 0;
  const missingResult = await deletePhotoWithAuth({
    token: undefined,
    assetId: 'a',
    photos,
    deleteOnServer: async () => {
      serverCalls += 1;
    },
  });
  assert.equal(serverCalls, 0);
  assert.equal(missingResult.ok, false);
  if (!missingResult.ok) {
    assert.match(missingResult.message, /sign in again/i);
  }

  // Blank token: server delete must not be called
  const blankResult = await deletePhotoWithAuth({
    token: '   ',
    assetId: 'a',
    photos,
    deleteOnServer: async () => {
      serverCalls += 1;
    },
  });
  assert.equal(serverCalls, 0);
  assert.equal(blankResult.ok, false);

  // Expired token (401): error returned and photo not removed
  const expiredErr = Object.assign(new Error('Unauthorized'), { status: 401 });
  const expiredResult = await deletePhotoWithAuth({
    token: 'expired-jwt',
    assetId: 'a',
    photos,
    deleteOnServer: async () => {
      throw expiredErr;
    },
  });
  assert.equal(expiredResult.ok, false);
  if (!expiredResult.ok) {
    assert.match(expiredResult.message, /session has expired/i);
  }

  // Server confirmation: removes photo, re-indexes, and promotes next cover
  const okResult = await deletePhotoWithAuth({
    token: 'valid-jwt',
    assetId: 'a',
    photos,
    deleteOnServer: async () => {},
  });
  assert.equal(okResult.ok, true);
  if (okResult.ok) {
    assert.deepEqual(okResult.nextPhotos.map((p) => p.assetId), ['b']);
    assert.equal(okResult.nextPhotos[0].position, 0);
    assert.equal(okResult.nextPhotos[0].isCover, true);
  }
});

test('deletePhotoWithAuth uses latest photo snapshot for concurrent deletions', async () => {
  let latestPhotos = [
    { assetId: 'a', documentId: 'd1', publicUrl: '/a', storageKey: 'k1', sizeBytes: 1000, isCover: true, position: 0 },
    { assetId: 'b', documentId: 'd2', publicUrl: '/b', storageKey: 'k2', sizeBytes: 2000, isCover: false, position: 1 },
    { assetId: 'c', documentId: 'd3', publicUrl: '/c', storageKey: 'k3', sizeBytes: 3000, isCover: false, position: 2 },
  ];

  let resolveB;
  const deleteA = deletePhotoWithAuth({
    token: 'valid-jwt',
    assetId: 'a',
    photos: () => latestPhotos,
    deleteOnServer: async () => {},
  });
  const deleteB = deletePhotoWithAuth({
    token: 'valid-jwt',
    assetId: 'b',
    photos: () => latestPhotos,
    deleteOnServer: () => new Promise((resolve) => {
      resolveB = resolve;
    }),
  });

  const resA = await deleteA;
  assert.equal(resA.ok, true);
  if (resA.ok) {
    latestPhotos = resA.nextPhotos;
  }

  resolveB();
  const resB = await deleteB;
  assert.equal(resB.ok, true);
  if (resB.ok) {
    assert.deepEqual(resB.nextPhotos.map((p) => p.assetId), ['c']);
    assert.equal(resB.nextPhotos[0].isCover, true);
    assert.equal(resB.nextPhotos[0].position, 0);
  }
});

test('validatePropertyPhotoResolution enforces 1080p minimum for both landscape and portrait', () => {
  assert.deepEqual(validatePropertyPhotoResolution(1920, 1080, 'landscape.jpg'), { valid: true });
  assert.deepEqual(validatePropertyPhotoResolution(1080, 1920, 'portrait.jpg'), { valid: true });
  assert.deepEqual(validatePropertyPhotoResolution(3840, 2160, '4k.jpg'), { valid: true });

  const lowRes = validatePropertyPhotoResolution(1280, 720, 'small.jpg');
  assert.equal(lowRes.valid, false);
  if (!lowRes.valid) {
    assert.match(lowRes.reason, /1280×720/);
  }

  const skinnyBanner = validatePropertyPhotoResolution(1920, 400, 'banner.jpg');
  assert.equal(skinnyBanner.valid, false);
});
