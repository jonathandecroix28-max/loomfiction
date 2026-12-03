import type { LocalDatabaseSnapshot } from './localSync';
import { createId } from '../utils/id';



const PREFIX = 'LF1';
export const FRAME_CHARS = 500;
const MAX_FRAMES = 5_000;

export interface QrTransfer {
  id: string;
  frames: string[];
}

export interface ReceiveResult {
  accepted: boolean;
  received: number;
  total: number;
  complete: boolean;
}

async function gzip(text: string): Promise<Uint8Array> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function gunzip(bytes: Uint8Array): Promise<string> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const step = 0x2000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function createQrTransfer(snapshot: LocalDatabaseSnapshot): Promise<QrTransfer> {
  const json = JSON.stringify(snapshot);

  let flag: 'z' | 'r';
  let data: string;
  if (typeof CompressionStream !== 'undefined') {
    flag = 'z';
    data = toBase64(await gzip(json));
  } else {
    flag = 'r';
    data = toBase64(new TextEncoder().encode(json));
  }

  const id = createId().replace(/[^A-Za-z0-9]/g, '').slice(0, 6) || 'x';
  const total = Math.max(1, Math.ceil(data.length / FRAME_CHARS));
  if (total > MAX_FRAMES) {
    throw new Error('Trop de données pour un transfert par QR. Utilise la sauvegarde JSON.');
  }

  const frames = Array.from({ length: total }, (_, index) =>
    [PREFIX, id, flag, index, total, data.slice(index * FRAME_CHARS, (index + 1) * FRAME_CHARS)].join('.'),
  );

  return { id, frames };
}

export class QrTransferReceiver {
  private id: string | null = null;
  private flag: 'z' | 'r' = 'z';
  private total = 0;
  private received = 0;
  private parts: (string | undefined)[] = [];

  push(text: string): ReceiveResult {
    const ignored: ReceiveResult = {
      accepted: false,
      received: this.received,
      total: this.total,
      complete: false,
    };

    const fields = text.split('.');
    if (fields.length !== 6 || fields[0] !== PREFIX) return ignored;

    const [, id, flag, indexRaw, totalRaw, data] = fields;
    const index = Number(indexRaw);
    const total = Number(totalRaw);
    if (flag !== 'z' && flag !== 'r') return ignored;
    if (!Number.isInteger(index) || !Number.isInteger(total)) return ignored;
    if (total < 1 || total > MAX_FRAMES || index < 0 || index >= total) return ignored;

    if (this.id !== id || this.total !== total) {
      this.id = id;
      this.flag = flag;
      this.total = total;
      this.received = 0;
      this.parts = new Array<string | undefined>(total).fill(undefined);
    }

    if (this.parts[index] === undefined) {
      this.parts[index] = data;
      this.received += 1;
    }

    return {
      accepted: true,
      received: this.received,
      total: this.total,
      complete: this.received === this.total,
    };
  }

  async finish(): Promise<LocalDatabaseSnapshot> {
    if (this.total === 0 || this.received < this.total) {
      throw new Error('Transfert incomplet.');
    }
    const bytes = fromBase64(this.parts.join(''));

    let json: string;
    if (this.flag === 'z') {
      if (typeof DecompressionStream === 'undefined') {
        throw new Error('Ce navigateur ne sait pas décompresser les données reçues.');
      }
      json = await gunzip(bytes);
    } else {
      json = new TextDecoder().decode(bytes);
    }

    return JSON.parse(json) as LocalDatabaseSnapshot;
  }
}