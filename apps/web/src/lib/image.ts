/**
 * Reduz a imagem no navegador antes de enviar: arquivos de celular costumam ter
 * vários MB e o servidor aceita até 4 MB. Mantém a proporção.
 */
export async function resizeImage(file: File, maxWidth: number, maxHeight: number): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
    throw new Error('Escolha uma imagem JPG, PNG ou WebP.');
  }
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxWidth / bitmap.width, maxHeight / bitmap.height);
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Não foi possível processar a imagem.');
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  // WebP preserva transparência (logos em PNG) e é leve; JPEG como alternativa
  const blob =
    (await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/webp', 0.88))) ??
    (await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.88)));
  if (!blob) throw new Error('Não foi possível processar a imagem.');
  return blob;
}
