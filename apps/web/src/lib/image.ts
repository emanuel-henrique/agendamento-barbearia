/**
 * Prepara a imagem no navegador antes de enviar: arquivos de celular costumam ter
 * vários MB e o servidor aceita até 4 MB.
 */

const MAX_BYTES = 3.8 * 1024 * 1024;

interface Options {
  /** Largura máxima do resultado */
  maxWidth: number;
  /** Altura máxima do resultado (só quando não há corte por proporção) */
  maxHeight?: number;
  /**
   * Proporção mínima largura/altura. Imagens mais "altas" que isso são cortadas
   * no centro (ex.: banner exibido com object-cover numa faixa larga).
   * Assim a largura máxima é aproveitada em vez de a altura limitar tudo.
   */
  minAspect?: number;
}

export async function resizeImage(file: File, { maxWidth, maxHeight = Infinity, minAspect }: Options): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
    throw new Error('Escolha uma imagem JPG, PNG ou WebP.');
  }
  // imageOrientation: respeita a rotação EXIF das fotos de celular
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });

  // Região da imagem original a usar (corte central se for alta demais)
  let sx = 0;
  let sy = 0;
  let sw = bitmap.width;
  let sh = bitmap.height;
  if (minAspect && sw / sh < minAspect) {
    sh = Math.round(sw / minAspect);
    sy = Math.round((bitmap.height - sh) / 2);
  }

  const scale = Math.min(1, maxWidth / sw, maxHeight / sh);
  const width = Math.round(sw * scale);
  const height = Math.round(sh * scale);

  // Reduz pela metade em etapas: um único drawImage de 4000px para 1000px serrilha e perde detalhe
  let source: CanvasImageSource = bitmap;
  let curW = sw;
  let curH = sh;
  let first = true;
  while (curW / 2 >= width && curH / 2 >= height) {
    const step = makeCanvas(Math.round(curW / 2), Math.round(curH / 2));
    step.ctx.drawImage(source, first ? sx : 0, first ? sy : 0, curW, curH, 0, 0, step.canvas.width, step.canvas.height);
    source = step.canvas;
    curW = step.canvas.width;
    curH = step.canvas.height;
    first = false;
  }
  const out = makeCanvas(width, height);
  out.ctx.drawImage(source, first ? sx : 0, first ? sy : 0, curW, curH, 0, 0, width, height);
  bitmap.close();

  // WebP preserva transparência (logos em PNG); baixa a qualidade só se passar do limite
  for (const quality of [0.92, 0.85, 0.78, 0.7]) {
    const blob =
      (await toBlob(out.canvas, 'image/webp', quality)) ?? (await toBlob(out.canvas, 'image/jpeg', quality));
    if (!blob) break;
    if (blob.size <= MAX_BYTES) return blob;
  }
  throw new Error('Não foi possível processar a imagem.');
}

function makeCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Não foi possível processar a imagem.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return { canvas, ctx };
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((r) => canvas.toBlob((b) => r(b && b.type === type ? b : null), type, quality));
}
