/**
 * Armazenamento de imagens (logo e banner das barbearias).
 *
 * Produção: bucket S3/Cloudflare R2 (o mesmo do Cardápio Digital), configurado
 * pelas variáveis S3_* e IMAGE_PUBLIC_BASE_URL. Tudo fica dentro da pasta
 * "barbearias/" para não misturar com as imagens dos restaurantes.
 *
 * Desenvolvimento sem S3: salva em apps/api/uploads e a API serve em /uploads.
 *
 * O banco guarda só a chave (ex.: barbearias/<id>/logo/<uuid>.webp); a URL
 * pública é montada na hora com IMAGE_PUBLIC_BASE_URL.
 */
import { randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { AppError } from './errors.js';

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // abaixo do limite de 4,5 MB das funções da Vercel
const ROOT_FOLDER = 'barbearias';
export const LOCAL_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');

const s3Config =
  process.env.S3_BUCKET && process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY
    ? {
        bucket: process.env.S3_BUCKET,
        client: new S3Client({
          region: process.env.S3_REGION || 'auto',
          endpoint: process.env.S3_ENDPOINT || undefined,
          credentials: {
            accessKeyId: process.env.S3_ACCESS_KEY_ID,
            secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
          },
        }),
      }
    : null;

export const usingLocalStorage = !s3Config;

type ImageType = { mime: string; ext: string };

/** Confere o tipo pelos primeiros bytes do arquivo (não confia no nome/extensão) */
export function detectImage(buf: Buffer): ImageType | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: 'png' };
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return { mime: 'image/webp', ext: 'webp' };
  return null;
}

/** Chave segura: sem "..", barras invertidas ou caminho absoluto, e sempre dentro de barbearias/ */
function isSafeKey(key: string) {
  return (
    key.startsWith(`${ROOT_FOLDER}/`) &&
    !key.includes('\\') &&
    !key.includes('\0') &&
    key.split('/').every((s) => s !== '' && s !== '.' && s !== '..')
  );
}

export async function saveTenantImage(tenantId: string, kind: 'logo' | 'banner', buf: Buffer) {
  if (buf.length > MAX_IMAGE_BYTES) throw new AppError(413, 'Imagem muito grande (máximo 4 MB).');
  const type = detectImage(buf);
  if (!type) throw new AppError(415, 'Envie uma imagem JPG, PNG ou WebP.');

  const key = `${ROOT_FOLDER}/${tenantId}/${kind}/${randomUUID()}.${type.ext}`;

  if (s3Config) {
    await s3Config.client.send(
      new PutObjectCommand({
        Bucket: s3Config.bucket,
        Key: key,
        Body: buf,
        ContentType: type.mime,
        // A chave muda a cada envio, então o arquivo pode ficar em cache para sempre
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    );
  } else {
    if (process.env.VERCEL) {
      throw new AppError(503, 'Armazenamento de imagens não configurado no servidor (variáveis S3_*).');
    }
    const file = path.join(LOCAL_UPLOAD_DIR, key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, buf);
  }
  return key;
}

/** Remove a imagem antiga; falhas aqui não devem impedir a troca */
export async function deleteImage(key: string | null | undefined) {
  if (!key || !isSafeKey(key)) return;
  try {
    if (s3Config) await s3Config.client.send(new DeleteObjectCommand({ Bucket: s3Config.bucket, Key: key }));
    else await rm(path.join(LOCAL_UPLOAD_DIR, key), { force: true });
  } catch (err) {
    console.warn('Não foi possível apagar a imagem antiga', key, err);
  }
}

/** URL pública da imagem, ou null */
export function imageUrl(key: string | null | undefined) {
  if (!key) return null;
  // Para exibir basta o endereço público do bucket; as credenciais S3_* só são usadas no envio
  const base = (process.env.IMAGE_PUBLIC_BASE_URL || process.env.S3_PUBLIC_URL_BASE || '').replace(/\/+$/, '');
  if (base) return `${base}/${key}`;
  // Na Vercel não existe disco local: sem o endereço público, melhor não mostrar a imagem do que um link quebrado
  if (process.env.VERCEL) {
    console.warn('IMAGE_PUBLIC_BASE_URL não configurada: imagens não serão exibidas');
    return null;
  }
  // Disco local: a própria API serve os arquivos
  const api = (process.env.API_PUBLIC_URL || `http://localhost:${process.env.PORT || 3333}`).replace(/\/+$/, '');
  return `${api}/uploads/${key}`;
}

const MIME_BY_EXT: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

/** Lê um arquivo salvo em disco (só no modo local), validando o caminho */
export async function readLocalImage(key: string) {
  if (!usingLocalStorage || !isSafeKey(key)) return null;
  const { readFile } = await import('node:fs/promises');
  try {
    const body = await readFile(path.join(LOCAL_UPLOAD_DIR, key));
    return { body, mime: MIME_BY_EXT[key.split('.').pop() ?? ''] ?? 'application/octet-stream' };
  } catch {
    return null;
  }
}
