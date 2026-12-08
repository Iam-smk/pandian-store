/**
 * Git-backed & Spark-free image helper for Pandian Store.
 *
 * - Primary approach: commit images inside `public/assets/products/` or `public/assets/store/`
 *   in Git and reference them via `/assets/products/<filename>` or `/assets/store/<filename>`.
 * - Optional quick upload: compresses small local image files client-side (<= 150 KB)
 *   into WebP/JPEG data URLs so photos work without upgrading Firebase to Blaze Storage.
 */
export async function compressImageToDataUrl(
  file: File,
  maxDimension = 420,
  quality = 0.78
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPEG, PNG, or WebP).');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        // Keep well below Firestore 1 MB document limit
        if (compressed.length > 220_000) {
          reject(
            new Error(
              'Compressed image is still too large. Please place the file inside public/assets/products/ in Git and enter its /assets/products/... path.'
            )
          );
          return;
        }
        resolve(compressed);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
