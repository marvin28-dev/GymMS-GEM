import { useEffect, useRef, useState } from 'react';
import { ScanLine } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { checkIn } from '../services/attendance.service';
import { checkInErrorText } from '../utils/checkin';

export default function CardScanner({ onChecked }) {
  const { t } = useLanguage();
  const video = useRef(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const current = useRef(null);
  useEffect(() => { current.current = { t, onChecked }; }, [t, onChecked]);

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
            setBusy(true);
            const { t, onChecked } = current.current;
            try {
              const { data } = await checkIn({ qr: qr.data });
              onChecked(data);
              setResult({ text: [data.member.firstName, data.member.lastName, t('frontDesk.checkedInSuccess')].join(' ') });
            } catch (err) {
              setResult({ error: true, text: err.response?.data?.code === 'INVALID_CARD' ? t('card.invalid') : checkInErrorText(err, t, t('frontDesk.checkInFailed')) });
            } finally { setBusy(false); }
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

  return <div style={{ marginBottom: 12, textAlign: 'center' }}>
    <button type="button" disabled={busy} onClick={() => { setResult(null); setOpen(!open); }}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 8, borderRadius: 10, background: 'var(--accent-gold-dim)', border: '1px solid var(--border-subtle)', color: 'var(--accent-gold)', padding: '10px 16px', cursor: 'pointer' }}>
      <ScanLine size={18} />{t(open ? 'card.close' : 'card.scan')}
    </button>
    {open && <video ref={video} muted playsInline style={{ width: '100%', maxHeight: 280, borderRadius: 12 }} />}
    {result && <div role="status" style={{ marginTop: 10, color: result.error ? 'var(--accent-red)' : '#34d399' }}>{result.text}</div>}
  </div>;
}
