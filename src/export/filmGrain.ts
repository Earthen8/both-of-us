export function applyFilmGrain(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  intensity = 12,
  seed = 1337,
): void {
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;
  let state = seed >>> 0;

  for (let i = 0; i < data.length; i += 4) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const noise = ((state & 0xff) / 255 - 0.5) * 2 * intensity;
    data[i] = clampByte((data[i] ?? 0) + noise);
    data[i + 1] = clampByte((data[i + 1] ?? 0) + noise);
    data[i + 2] = clampByte((data[i + 2] ?? 0) + noise);
  }
  ctx.putImageData(imageData, 0, 0);
}

export function applyWarmVintageGrade(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): void {
  ctx.save();
  ctx.fillStyle = 'rgba(223, 186, 120, 0.08)';
  ctx.fillRect(0, 0, width, height);

  const grad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    width * 0.28,
    width * 0.5,
    height * 0.5,
    Math.hypot(width, height) * 0.56,
  );
  grad.addColorStop(0, 'rgba(18, 22, 36, 0)');
  grad.addColorStop(1, 'rgba(18, 22, 36, 0.22)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

function clampByte(value: number): number {
  if (value < 0) return 0;
  if (value > 255) return 255;
  return value | 0;
}
