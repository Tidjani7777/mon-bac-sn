const MAX_BASE64_LENGTH = 1_500_000;

export async function compressImage(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    let side = 1600;
    for (let quality = 0.8; quality >= 0.4; quality -= 0.1, side *= 0.85) {
      const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas indisponible');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length <= MAX_BASE64_LENGTH) return dataUrl;
    }
    throw new Error('Image trop lourde');
  } catch {
    throw new Error('Impossible de lire cette photo. Essaie une image JPEG ou PNG.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
