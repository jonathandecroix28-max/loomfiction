import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import QRCode from 'qrcode';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import type { LocalDatabaseSnapshot } from '../services/localSync';
import { exportLocalSnapshot, mergeLocalSnapshot } from '../services/localSyncData';
import { QrTransferReceiver, createQrTransfer } from '../services/localSyncQr';
import { IconSync, IconClose } from '../components/icons';

type Mode = 'idle' | 'preparing' | 'sending';
type Notice = { kind: 'info' | 'ok' | 'error'; text: string } | null;

const SPEEDS = [
  { label: 'Lent', fps: 3 },
  { label: 'Normal', fps: 5 },
  { label: 'Rapide', fps: 8 },
] as const;


const CARD = 'rounded-2xl border border-amber-900/50 bg-neutral-950';
const TITLE = 'font-serif font-bold text-amber-100';
const MUTED = 'text-amber-200/60';
const FAINT = 'text-amber-200/50';
const BTN_OUTLINE =
  'rounded-xl border border-amber-700 px-4 py-3 text-sm font-semibold text-amber-100 transition-colors hover:bg-neutral-800';
const BTN_PRIMARY =
  'rounded-xl border border-amber-900/50 bg-amber-700 px-4 py-3 text-sm font-semibold text-amber-50 ' +
  'transition-colors hover:bg-amber-600 disabled:opacity-60';
const BTN_TILE =
  'rounded-xl border border-amber-900/50 bg-neutral-950 px-4 py-4 text-left text-amber-100 transition-colors hover:bg-neutral-800';

const NOTICE_STYLES = {
  info: 'border-amber-900/60 bg-neutral-950 text-amber-100',
  ok: 'border-emerald-800 bg-emerald-950 text-emerald-300',
  error: 'border-red-900 bg-red-950 text-red-300',
} as const;

export default function LocalSyncPage() {
  const [mode, setMode] = useState<Mode>('idle');
  const [frames, setFrames] = useState<string[]>([]);
  const [frameIndex, setFrameIndex] = useState(0);
  const [speedIndex, setSpeedIndex] = useState(1);
  const [notice, setNotice] = useState<Notice>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [progress, setProgress] = useState<{ received: number; total: number } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const scannerRunningRef = useRef(false);
  const scannerRequestRef = useRef(0);
  const receiverRef = useRef(new QrTransferReceiver());
  const completingRef = useRef(false);

  const fps = SPEEDS[speedIndex].fps;


  useEffect(() => {
    if (mode !== 'sending' || frames.length === 0) return;

    let index = 0;
    let cancelled = false;

    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas || cancelled) return;
      void QRCode.toCanvas(canvas, frames[index], {
        errorCorrectionLevel: 'L',
        margin: 2,
        width: 340,
        color: { dark: '#000000', light: '#ffffff' },
      }).catch(() => undefined);
      setFrameIndex(index);
      index = (index + 1) % frames.length;
    };

    draw();
    const timer = window.setInterval(draw, 1000 / fps);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [mode, frames, fps]);

  useEffect(() => {
    if (mode !== 'sending' || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    void navigator.wakeLock.request('screen').then((sentinel) => { lock = sentinel; }).catch(() => undefined);
    return () => { void lock?.release().catch(() => undefined); };
  }, [mode]);

  useEffect(() => () => {
    scannerRequestRef.current++;
    if (scannerRunningRef.current) {
      scannerRunningRef.current = false;
      scannerRef.current?.stop().catch(() => undefined);
    }
  }, []);

  async function startSending() {
    setNotice(null);
    setMode('preparing');
    try {
      const snapshot = await exportLocalSnapshot();
      const transfer = await createQrTransfer(snapshot);
      setFrames(transfer.frames);
      setFrameIndex(0);
      setMode('sending');
    } catch (error) {
      setMode('idle');
      setNotice({ kind: 'error', text: error instanceof Error ? error.message : 'Préparation impossible.' });
    }
  }

  function stopSending() {
    setMode('idle');
    setFrames([]);
  }

  async function stopScanner() {
    scannerRequestRef.current++;
    if (scannerRunningRef.current) {
      scannerRunningRef.current = false;
      await scannerRef.current?.stop().catch(() => undefined);
    }
  }

  async function closeScanner() {
    await stopScanner();
    setScannerOpen(false);
  }

  async function handleScan(text: string) {
    if (completingRef.current) return;

    const result = receiverRef.current.push(text);
    if (!result.accepted) return;
    setProgress({ received: result.received, total: result.total });
    if (!result.complete) return;

    completingRef.current = true;
    await stopScanner();
    setScannerOpen(false);
    setNotice({ kind: 'info', text: 'Fusion des données reçues…' });

    try {
      const snapshot = await receiverRef.current.finish();
      const count = await mergeLocalSnapshot(snapshot);
      setNotice({ kind: 'ok', text: `${count} enregistrements disponibles après fusion.` });
    } catch (error) {
      setNotice({ kind: 'error', text: error instanceof Error ? error.message : 'Réception impossible.' });
    }
  }

  async function openScanner() {
    if (!window.isSecureContext) {
      setNotice({ kind: 'error', text: 'HTTPS est requis pour accéder à la caméra.' });
      return;
    }

    setNotice(null);
    receiverRef.current = new QrTransferReceiver();
    completingRef.current = false;
    setProgress(null);

    const requestId = ++scannerRequestRef.current;
    setScannerOpen(true);
    await new Promise((resolve) => window.setTimeout(resolve, 50));

    const scanner = new Html5Qrcode('loomfiction-qr-reader', {
      formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
      verbose: false,
    });
    scannerRef.current = scanner;

    try {
      await scanner.start(
        { facingMode: 'environment' },
        {
          fps: 15,
          qrbox: (width, height) => {
            const size = Math.floor(Math.min(width, height) * 0.9);
            return { width: size, height: size };
          },
        },
        (text) => { void handleScan(text); },
        () => undefined,
      );
      scannerRunningRef.current = true;
      if (requestId !== scannerRequestRef.current) {
        scannerRunningRef.current = false;
        await scanner.stop().catch(() => undefined);
      }
    } catch (error) {
      scannerRunningRef.current = false;
      setScannerOpen(false);
      setNotice({ kind: 'error', text: error instanceof Error ? error.message : 'Caméra indisponible.' });
    }
  }

  async function exportBackup() {
    const snapshot = await exportLocalSnapshot();
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `loomfiction-sync-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  async function importBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      const snapshot = JSON.parse(await file.text()) as LocalDatabaseSnapshot;
      const count = await mergeLocalSnapshot(snapshot);
      setNotice({ kind: 'ok', text: `${count} enregistrements disponibles après import.` });
    } catch (error) {
      setNotice({ kind: 'error', text: error instanceof Error ? error.message : 'Import impossible.' });
    }
  }

  const loopSeconds = Math.ceil(frames.length / fps);

  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-8">
      <div className="mb-6 flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-xl border border-amber-700/60 bg-amber-900/40 text-amber-100">
          <IconSync size={22} />
        </span>
        <div>
          <h1 className={`${TITLE} text-2xl`}>Synchronisation locale</h1>
          <p className={`text-sm ${MUTED}`}>Mobile ↔ ordinateur par QR codes, sans Internet ni compte.</p>
        </div>
      </div>

      {notice && (
        <p className={`mb-5 rounded-xl border px-4 py-3 text-sm ${NOTICE_STYLES[notice.kind]}`} role="status">
          {notice.text}
        </p>
      )}

      <section className="grid gap-5 sm:grid-cols-2">
        <div className={`flex flex-col p-5 ${CARD}`}>
          <h2 className={`${TITLE} text-lg`}>1. Envoyer</h2>
          <p className={`mt-1 text-sm ${MUTED}`}>
            Cet appareil affiche ses données en QR codes. L’autre appareil les filme.
          </p>

          {mode === 'sending' ? (
            <div className="mt-4 flex flex-col items-center">
              <canvas ref={canvasRef} className="w-full max-w-80 rounded-xl bg-white" />
              <p className="mt-3 font-mono text-sm text-amber-100">
                Image {frameIndex + 1} / {frames.length}
              </p>
              <p className={`text-xs ${MUTED}`}>Une boucle complète dure environ {loopSeconds} s.</p>
              {frames.length > 400 && (
                <p className="mt-2 text-xs text-amber-400">
                  Beaucoup de données : l’envoi sera long. La sauvegarde JSON est plus adaptée.
                </p>
              )}

              <div className="mt-3 flex gap-2" role="group" aria-label="Vitesse d’affichage">
                {SPEEDS.map((speed, index) => (
                  <button
                    key={speed.label}
                    type="button"
                    onClick={() => setSpeedIndex(index)}
                    aria-pressed={index === speedIndex}
                    className={`rounded-lg border px-3 py-1.5 text-xs ${
                      index === speedIndex
                        ? 'border-amber-600 bg-amber-700 font-semibold text-amber-50'
                        : 'border-amber-800 text-amber-100'
                    }`}
                  >
                    {speed.label}
                  </button>
                ))}
              </div>

              <button type="button" onClick={stopSending} className={`mt-4 w-full ${BTN_OUTLINE}`}>
                Arrêter l’envoi
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={startSending}
              disabled={mode === 'preparing'}
              className={`mt-4 ${BTN_PRIMARY}`}
            >
              {mode === 'preparing' ? 'Préparation…' : 'Afficher mes données en QR'}
            </button>
          )}
        </div>

        <div className={`flex flex-col p-5 ${CARD}`}>
          <h2 className={`${TITLE} text-lg`}>2. Recevoir</h2>
          <p className={`mt-1 text-sm ${MUTED}`}>
            Filme les QR codes de l’autre appareil jusqu’à ce que la barre soit pleine. L’ordre n’a pas d’importance.
          </p>
          <button type="button" onClick={openScanner} className={`mt-4 ${BTN_OUTLINE}`}>
            Scanner avec cet appareil
          </button>
          <p className={`mt-3 text-xs ${FAINT}`}>
            Pour que les deux appareils aient tout, refais l’opération dans l’autre sens.
          </p>
        </div>
      </section>

      <section className="mt-5 grid gap-3 sm:grid-cols-2">
        <button type="button" onClick={exportBackup} className={BTN_TILE}>
          Exporter une sauvegarde locale JSON
        </button>
        <button type="button" onClick={() => fileInputRef.current?.click()} className={BTN_TILE}>
          Importer une sauvegarde JSON
        </button>
        <input ref={fileInputRef} type="file" accept="application/json,.json" onChange={importBackup} className="hidden" />
      </section>

      {scannerOpen && (
        <div className="fixed inset-0 z-100 grid place-items-center bg-black/70 p-5" role="dialog" aria-modal="true" aria-label="Scanner les QR codes">
          <div className="w-full max-w-md rounded-2xl bg-neutral-950 p-4">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className={`${TITLE} text-lg`}>Scanner les QR codes</h2>
                <p className={`text-xs ${MUTED}`}>Garde le QR entier dans le cadre, sans reflets.</p>
              </div>
              <button
                type="button"
                onClick={closeScanner}
                aria-label="Fermer"
                className="grid size-9 place-items-center rounded-lg border border-amber-800 text-amber-100"
              >
                <IconClose size={18} />
              </button>
            </div>

            <div id="loomfiction-qr-reader" className="overflow-hidden rounded-xl" />

            <div className="mt-3">
              <div className="h-2 overflow-hidden rounded-full bg-neutral-900">
                <div
                  className="h-full bg-amber-500 transition-all"
                  style={{ width: progress ? `${(progress.received / progress.total) * 100}%` : '0%' }}
                />
              </div>
              <p className={`mt-1 text-center font-mono text-xs ${MUTED}`}>
                {progress ? `${progress.received} / ${progress.total} images reçues` : 'En attente du premier QR…'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}