import QRCode from 'qrcode';

function readToken(varName: string): string {
  if (typeof window === 'undefined') return '';
  return getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  startY: number,
  maxWidth: number,
  lineHeight: number,
): number {
  const words = text.split(/\s+/);
  let line = '';
  let y = startY;
  for (const word of words) {
    const testLine = line ? `${line} ${word}` : word;
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, cx, y);
      line = word;
      y += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, cx, y);
    y += lineHeight;
  }
  return y;
}

function canvasFont(weight: number, sizeTokenVar: string, familyTokenVar: string): string {
  const size = readToken(sizeTokenVar);
  const family = readToken(familyTokenVar) || 'sans-serif';
  return `${weight} ${size} ${family}`;
}

/**
 * Generates a branded PNG poster/card for a property manager's check-in QR code
 * showing the FindStay brand, manager/organisation name, QR code, token, and scan instructions.
 */
export async function buildCheckinQrPosterDataUrl(params: {
  organizationName: string;
  checkinQrToken: string;
  qrPayload: string;
}): Promise<string> {
  const width = 720;
  const height = 920;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  const bgIvory = readToken('--color-ivory');
  const cardWhite = readToken('--color-surface-card');
  const earth = readToken('--color-earth');
  const olive = readToken('--color-olive');
  const onBrand = readToken('--color-on-brand');
  const borderSubtle = readToken('--color-border-subtle');
  const surfaceMuted = readToken('--color-surface-muted');
  const mutedText = readToken('--color-olive-hover');

  // Outer canvas background
  ctx.fillStyle = bgIvory;
  ctx.fillRect(0, 0, width, height);

  // Main rounded card
  const pad = 36;
  const cardW = width - pad * 2;
  const cardH = height - pad * 2;
  drawRoundedRect(ctx, pad, pad, cardW, cardH, 32);
  ctx.fillStyle = cardWhite;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = borderSubtle;
  ctx.stroke();

  // Top dark header band inside card
  ctx.save();
  drawRoundedRect(ctx, pad, pad, cardW, cardH, 32);
  ctx.clip();
  ctx.fillStyle = olive;
  ctx.fillRect(pad, pad, cardW, 118);
  ctx.restore();

  // Brand title & badge in header
  ctx.textAlign = 'center';
  ctx.fillStyle = onBrand;
  ctx.font = canvasFont(700, '--text-heading-3', '--font-display');
  ctx.fillText('FindStay', width / 2, pad + 58);
  ctx.font = canvasFont(600, '--text-caption', '--font-sans');
  ctx.fillText('VERIFIED PROPERTY CHECK-IN & ESCROW RELEASE', width / 2, pad + 90);

  // Manager / Organisation identity (ALL CAPS)
  ctx.fillStyle = mutedText;
  ctx.font = canvasFont(600, '--text-caption', '--font-sans');
  ctx.fillText('CHECK-IN QR CODE FOR', width / 2, pad + 168);

  ctx.fillStyle = earth;
  ctx.font = canvasFont(700, '--text-heading-4', '--font-display');
  const afterNameY = drawWrappedText(
    ctx,
    (params.organizationName || 'FINDSTAY HOST').toUpperCase(),
    width / 2,
    pad + 208,
    cardW - 80,
    36,
  );

  // Render QR onto offscreen canvas
  const qrSize = 340;
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, params.qrPayload, { width: qrSize, margin: 1 });

  const frameSize = qrSize + 36;
  const frameX = (width - frameSize) / 2;
  const frameY = Math.max(afterNameY + 14, pad + 260);
  drawRoundedRect(ctx, frameX, frameY, frameSize, frameSize, 24);
  ctx.fillStyle = cardWhite;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = borderSubtle;
  ctx.stroke();

  ctx.drawImage(qrCanvas, frameX + 18, frameY + 18, qrSize, qrSize);

  // Check-in token pill
  const pillW = 320;
  const pillH = 48;
  const pillX = (width - pillW) / 2;
  const pillY = frameY + frameSize + 26;
  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 24);
  ctx.fillStyle = surfaceMuted;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = borderSubtle;
  ctx.stroke();

  ctx.fillStyle = earth;
  ctx.font = canvasFont(700, '--text-body-1', '--font-mono');
  ctx.fillText(params.checkinQrToken, width / 2, pillY + 31);

  // Instructions footer
  ctx.fillStyle = mutedText;
  ctx.font = canvasFont(500, '--text-body-2', '--font-sans');
  drawWrappedText(
    ctx,
    'Guests: inspect your room on arrival, then scan this QR code on FindStay to confirm check-in and release escrow payment.',
    width / 2,
    pillY + 86,
    cardW - 96,
    25,
  );

  return canvas.toDataURL('image/png');
}
