import { mkdir, writeFile, readFile, unlink, rename } from 'node:fs/promises';
import path from 'node:path';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
const isS3 = () => process.env.STORAGE_DRIVER === 's3';
const client = () =>
  new S3Client({
    region: process.env.S3_REGION || 'us-east-1',
    endpoint: process.env.S3_ENDPOINT || undefined,
    forcePathStyle: !!process.env.S3_ENDPOINT,
  });
function filePath(key: string) {
  if (!/^[a-f0-9-]{36}\.(webm|mp4|ogg|wav|mp3|m4a)$/.test(key))
    throw new Error('Invalid storage key');
  return path.resolve(process.env.STORAGE_PATH || '.data/recordings', key);
}
export async function storeRecording(key: string, buffer: Buffer, mime: string) {
  if (isS3()) {
    await client().send(
      new PutObjectCommand({
        Bucket: process.env.S3_BUCKET,
        Key: key,
        Body: buffer,
        ContentType: mime,
      }),
    );
    return;
  }
  const target = filePath(key);
  await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
  await writeFile(target, buffer, { mode: 0o600, flag: 'wx' });
}
export async function readRecording(key: string) {
  if (!isS3()) return readFile(/* turbopackIgnore: true */ filePath(key));
  const result = await client().send(
    new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }),
  );
  if (!result.Body) throw new Error('Recording unavailable');
  return Buffer.from(await result.Body.transformToByteArray());
}
/** Overwrites an existing recording (used to store a seekable remux of the same media). */
export async function replaceRecording(key: string, buffer: Buffer, mime: string) {
  if (isS3()) {
    await client().send(new PutObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key, Body: buffer, ContentType: mime }));
    return;
  }
  const target = filePath(key);
  const tmp = target + '.tmp';
  await writeFile(tmp, buffer, { mode: 0o600 });
  await rename(tmp, target);
}
export async function deleteRecording(key: string) {
  if (isS3())
    await client().send(new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }));
  else
    await unlink(filePath(key)).catch((e: NodeJS.ErrnoException) => {
      if (e.code !== 'ENOENT') throw e;
    });
}
export async function signedRecordingUrl(key: string) {
  if (!isS3()) return null;
  return getSignedUrl(client(), new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }), {
    expiresIn: 60,
  });
}
