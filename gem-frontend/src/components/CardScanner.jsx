import { createPortal } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { ScanLine } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { checkIn } from '../services/attendance.service';
import { checkInErrorText } from '../utils/checkin';

export default function CardScanner({ onChecked, right = 34 }) {
  const { t } = useLanguage();
  const video = useRef(null);
  const [pending, setPending] = useState(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const current = useRef(null);
  useEffect(() => {
    current.current = { t, submit: async (qr, accessCode) => {
      setBusy(true);
      try {
        const { data } = await checkIn({ qr, accessCode });
        onChecked(data);
        setResult({ text: [data.member.firstName, data.member.lastName, t('frontDesk.checkedInSuccess')].join(' ') });
      } catch (err) {
        if (err.response?.data?.code === 'PIN_REQUIRED') return setPending(qr);
        setResult({ error: true, text: err.response?.data?.code === 'INVALID_CARD' ? t('card.invalid') : checkInErrorText(err, t, t('frontDesk.checkInFailed')) });
      } finally { setBusy(false); }
    } };
  }, [t, onChecked]);

  useEffect(() => {
    if (!open) return;
    let stream, timer, stopped = false;
    const stop = () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach(track => track.stop());
    };
    async function start() {
      const { default: decode } = await import('jsqr');
      if (stopped) return;
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } });
      if (stopped) return stop();
      const camera = video.current;
      camera.srcObject = stream;
      await camera.play();
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d', { willReadFrequently: true });
      async function scan() {
        if (stopped) return;
        if (camera.videoWidth && camera.videoHeight) {
          const w = canvas.width = Math.min(800, camera.videoWidth);
          const h = canvas.height = Math.round(w * camera.videoHeight / camera.videoWidth);
          context.drawImage(camera, 0, 0, w, h);
          const qr = decode(context.getImageData(0, 0, w, h).data, w, h);
          if (qr) {
            stop();
            setOpen(false);
            await current.current.submit(qr.data);
            return;
          }
        }
        timer = setTimeout(scan, 160);
      }
      scan();
    }
    start().catch(() => {
      if (stopped) return;
      stop();
      setOpen(false);
      setResult({ error: true, text: current.current.t('card.camera') });
    });
    return stop;
  }, [open]);

  return <>
    <button type="button" title={t('card.scan')} aria-label={t('card.scan')} disabled={busy} onClick={() => setOpen(true)}
      style={{ position: 'absolute', right, top: '50%', transform: 'translateY(-50%)', display: 'flex', borderRadius: 8, background: 'var(--accent-gold-dim)', border: 0, color: 'var(--accent-gold)', padding: 8, cursor: 'pointer', zIndex: 1 }}>
      <ScanLine size={18} />
    </button>
    {(open || result || pending || busy) && createPortal(
      <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, zIndex: 10000, background: '#0009', display: 'grid', placeItems: 'center' }}>
        <div style={{ padding: 20, background: 'var(--bg-card)', maxWidth: '90vw', borderRadius: 12, textAlign: 'center' }}>
          {open && <video ref={video} muted playsInline style={{ width: '100%', maxHeight: 280, borderRadius: 12 }} />}
          {pending && <form onSubmit={e => {
            e.preventDefault();
            current.current.submit(pending, e.currentTarget.pin.value);
            setPending(null);
          }}>
            <label>{t('card.pin')} <input autoFocus required name="pin" type="password" inputMode="numeric" maxLength={6} /></label>
            <button type="submit">OK</button>
          </form>}
          {result && <div role="status" style={{ color: result.error ? 'var(--accent-red)' : '#34d399' }}>{result.text}</div>}
          <button type="button" disabled={busy} style={{ marginTop: 12, padding: 8 }} onClick={() => { setOpen(false); setPending(null); setResult(null); }}>{t('card.close')}</button>
        </div>
      </div>, document.body)}
  </>;
}
