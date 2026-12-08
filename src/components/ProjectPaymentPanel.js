import { useState, useEffect, useRef, useId } from 'react';
import { useTranslation } from 'react-i18next';
import d17Logo from '../CARTE/D17.png';
import flouciLogo from '../CARTE/FLOUCI.png';
import ribLogo from '../CARTE/RIB.png';
import Icon from './ds/Icon';

const API   = process.env.REACT_APP_API_URL || 'https://famamennou-server.onrender.com/api';
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const IMAGE_MAX   = 10 * 1024 * 1024;

const METHODS = [
  { key: 'd17',    label: 'D17',    logo: d17Logo },
  { key: 'flouci', label: 'Flouci', logo: flouciLogo },
  { key: 'rib',    labelKey: 'pp.method_rib', logo: ribLogo },
];

// Signed direct-to-Cloudinary upload for a PRIVATE payment_proof asset.
// Not src/utils/upload.js's uploadImage() — that always signs a PUBLIC
// delivery. A payment screenshot can show a phone number or account
// number, so it needs the same private/signed-read path as CIN documents:
// /uploads/sign with upload_type (see services/cloudinary.js signUpload()).
// Failures throw a code ('upload'); the panel turns it into a message in the visitor's language.
async function uploadPaymentProof(file) {
  const signRes = await fetch(`${API}/uploads/sign`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ upload_type: 'payment_proof', content_type: file.type, file_size: file.size }),
  });
  const sign = await signRes.json();
  if (!signRes.ok || !sign.success) throw new Error('upload');

  const formData = new FormData();
  formData.append('file', file);
  formData.append('api_key', sign.api_key);
  formData.append('timestamp', sign.timestamp);
  formData.append('signature', sign.signature);
  formData.append('folder', sign.folder);
  formData.append('type', sign.type);

  const uploadRes = await fetch(`https://api.cloudinary.com/v1_1/${sign.cloud_name}/${sign.resource_type}/upload`, {
    method: 'POST', body: formData,
  });
  const result = await uploadRes.json();
  if (result.error) throw new Error('upload');
  return { public_id: result.public_id, secure_url: result.secure_url };
}

/* ══════════════════════════════════════════════════════════════
   PROJECT PAYMENT PANEL — inline, embedded directly on the
   client's project card once a freelancer is accepted. Client
   enters the amount (must be >= the project's agreed amount),
   picks D17 / Flouci / RIB, copies the number, uploads a proof
   screenshot (camera or gallery), then Valider / Annuler.
   ══════════════════════════════════════════════════════════════ */
// projects.budget is the client's own published amount (free text, e.g.
// "500" or "500 DT") — the reference the payment must meet or exceed, per
// spec. Same digit-stripping convention as the backend (routes/
// projectPayments.js's parseBudget) and as routes/projects.js's existing
// sort-by-budget.
//
// fr-TN writes a decimal with a comma ("500,50"), not a period — a lone
// comma followed by 1-2 trailing digits means that, and is normalized to a
// '.' first, or the digit-only strip below silently reads it as "50050".
function parseBudget(budgetText) {
  const text = String(budgetText || '');
  const commaCount = (text.match(/,/g) || []).length;
  const normalized = commaCount === 1 && /,\d{1,2}$/.test(text) ? text.replace(',', '.') : text;
  const n = parseFloat(normalized.replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

const LABEL = 'mb-1.5 block text-[11px] font-bold uppercase tracking-[0.06em] text-ds-mute';
const BOX   = 'rounded-xl border border-ds-line bg-ds-high/60';

export default function ProjectPaymentPanel({ project }) {
  const { t } = useTranslation();
  const uid = useId();
  const projectAmount = parseBudget(project.budget);

  const [methods, setMethods]           = useState(null);
  const [activeMethod, setActiveMethod] = useState(null);
  const [copied, setCopied]             = useState(false);
  const [amount, setAmount]             = useState(projectAmount ? String(projectAmount) : '');
  const [file, setFile]                 = useState(null);
  const [preview, setPreview]           = useState(null);
  const [current, setCurrent]           = useState(null); // latest project_payments row, if any
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [sending, setSending]           = useState(false);
  const [err, setErr]                   = useState('');
  const [showCaptureChoice, setShowCaptureChoice] = useState(false);
  const cameraInputRef  = useRef(null);
  const galleryInputRef = useRef(null);

  useEffect(() => {
    fetch(`${API}/project-payments/methods`).then(r => r.json()).then(setMethods).catch(() => setMethods({}));
    fetch(`${API}/project-payments/project/${project.id}`).then(r => r.json())
      .then(rows => setCurrent(Array.isArray(rows) && rows.length ? rows[0] : null))
      .catch(() => setCurrent(null))
      .finally(() => setLoadingStatus(false));
  }, [project.id]);

  function resetForm() {
    setAmount(projectAmount ? String(projectAmount) : '');
    setActiveMethod(null);
    setFile(null);
    setPreview(null);
    setErr('');
    setShowCaptureChoice(false);
  }

  function handleFile(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!IMAGE_TYPES.includes(f.type)) { setErr(t('pp.err_format')); return; }
    if (f.size > IMAGE_MAX) { setErr(t('pp.err_size')); return; }
    setErr('');
    setFile(f);
    setPreview(URL.createObjectURL(f));
    setShowCaptureChoice(false);
  }

  function copyNumber(number) {
    navigator.clipboard?.writeText(number).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  const amountNum = Number(amount);
  const amountInvalid = amount !== '' && (!Number.isFinite(amountNum) || amountNum < projectAmount);

  async function submit() {
    if (!amountNum || amountInvalid) { setErr(t('pp.amount_bad')); return; }
    if (!activeMethod) { setErr(t('pp.err_method')); return; }
    if (!file) { setErr(t('pp.err_file')); return; }
    setSending(true); setErr('');
    try {
      const { public_id, secure_url } = await uploadPaymentProof(file);
      const res = await fetch(`${API}/project-payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ project_id: project.id, amount: amountNum, method: activeMethod, proof_public_id: public_id, proof_url: secure_url }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error === 'payment_already_pending'
          ? t('pp.err_pending')
          : (data.message || t('pp.err_send')));
        return;
      }
      setCurrent(data);
    } catch (e) {
      setErr(e.message === 'upload' ? t('pp.err_upload') : t('pp.err_network'));
    } finally {
      setSending(false);
    }
  }

  const showForm = !loadingStatus && current?.status !== 'approved' && current?.status !== 'pending';
  const methodLabel = m => m.label || t(m.labelKey);
  const activeMethodInfo = METHODS.find(m => m.key === activeMethod);
  const activeNumber = activeMethod === 'd17' ? methods?.d17_number : activeMethod === 'flouci' ? methods?.flouci_number : activeMethod === 'rib' ? methods?.rib : null;
  const id = name => `${uid}-${name}`;

  const captureBtn = 'flex flex-1 flex-col items-center justify-center gap-1.5 rounded-xl border border-ds-line bg-ds-high/60 px-2 py-4 text-[12px] font-bold text-ds-ink-2 hover:bg-ds-high';

  return (
    // data-clarity-mask: the whole payment panel — amount, method, account
    // number shown to pay, proof screenshot — is payment detail, never sent
    // to session-replay.
    <div data-clarity-mask="true" className="ds border-t border-ds-line px-5 py-4 md:px-6" style={{ fontFamily: 'inherit' }}>
      <p className="m-0 mb-3 text-[11px] font-extrabold uppercase tracking-[0.08em] text-ds-mute">{t('pp.title')}</p>

      {loadingStatus ? (
        <p className="m-0 text-[13px] text-ds-mute" role="status">{t('pp.loading')}</p>
      ) : current?.status === 'approved' ? (
        <p role="status" className="m-0 flex items-center gap-2 rounded-xl border border-ds-ok/30 bg-ds-ok/10 px-3.5 py-2.5 text-[13px] font-extrabold text-ds-ok">
          <Icon name="check_circle" size={18} fill />{t('pp.verified', { amount: Number(current.amount).toFixed(2) })}
        </p>
      ) : current?.status === 'pending' ? (
        <p role="status" className="m-0 flex items-center gap-2 rounded-xl border border-ds-warn/30 bg-ds-warn/10 px-3.5 py-2.5 text-[13px] font-extrabold text-ds-warn">
          <Icon name="schedule" size={18} />{t('pp.pending')}
        </p>
      ) : showForm ? (
        <div className="flex max-w-[420px] flex-col gap-3.5">
          {current?.status === 'rejected' && (
            <div role="alert" className="rounded-xl border border-ds-bad/30 bg-ds-bad/10 px-3 py-2.5">
              <p className="m-0 mb-0.5 text-[12px] font-bold text-ds-bad">{t('pp.rejected_title')}</p>
              <p className="m-0 text-[12px] text-ds-ink-2">{t('pp.rejected_text', { reason: current.rejection_reason || t('pp.no_reason') })}</p>
            </div>
          )}

          <div>
            <label htmlFor={id('amount')} className={LABEL}>{t('pp.amount')} <span aria-hidden="true" className="text-ds-bad">*</span></label>
            <input id={id('amount')} type="number" min={projectAmount} step="0.01" value={amount} onChange={e => setAmount(e.target.value)}
              aria-invalid={amountInvalid ? 'true' : undefined} aria-describedby={id('amount-hint')}
              className={`ds-input text-[14px] font-bold tabular-nums ${amountInvalid ? '!border-ds-bad !text-ds-bad' : ''}`} />
            <p id={id('amount-hint')} className={`m-0 mt-1.5 text-[12px] ${amountInvalid ? 'font-bold text-ds-bad' : 'text-ds-faint'}`}>
              {amountInvalid ? t('pp.amount_bad') : t('pp.amount_min', { amount: projectAmount.toFixed(2) })}
            </p>
          </div>

          <div role="group" aria-labelledby={id('method')}>
            <span id={id('method')} className={LABEL}>{t('pp.method')} <span aria-hidden="true" className="text-ds-bad">*</span></span>
            <div className="flex gap-2">
              {METHODS.map(m => {
                const on = activeMethod === m.key;
                return (
                  <button key={m.key} type="button" aria-pressed={on} aria-label={methodLabel(m)}
                    onClick={() => { setActiveMethod(m.key); setCopied(false); }}
                    className={`flex flex-1 flex-col items-center gap-1.5 rounded-xl border-[1.5px] px-1.5 py-2.5 transition-colors ${on ? 'border-ds-accent bg-ds-accent-soft' : 'border-ds-line bg-ds-high/60 hover:bg-ds-high'}`}>
                    <img src={m.logo} alt="" className="h-9 object-contain" />
                    <span className={`text-[11px] font-bold ${on ? 'text-ds-ink' : 'text-ds-mute'}`}>{methodLabel(m)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {activeMethod && (
            <div className={`flex items-center justify-between gap-3 px-3.5 py-2.5 ${BOX}`}>
              <div className="min-w-0">
                <p className="m-0 mb-0.5 text-[11px] font-bold uppercase text-ds-mute">{methodLabel(activeMethodInfo)}</p>
                <p className="m-0 break-all text-[14px] font-extrabold tracking-[0.02em] text-ds-ink" dir="ltr">{activeNumber || t('pp.not_configured')}</p>
              </div>
              {activeNumber && (
                <button type="button" onClick={() => copyNumber(activeNumber)}
                  className={`ds-btn ds-btn-sm flex-none ${copied ? 'ds-btn-tonal !text-ds-ok' : 'ds-btn-tonal'}`}>
                  {copied ? <><Icon name="check" size={16} />{t('pp.copied')}</> : t('pp.copy')}
                </button>
              )}
            </div>
          )}

          <div>
            <span className={LABEL}>{t('pp.proof')} <span aria-hidden="true" className="text-ds-bad">*</span></span>

            {/* Two separate hidden inputs — one forces the camera
                (capture="environment"), one opens the plain gallery/file
                picker. A single input with `capture` set removes the
                "choose from library" option on several mobile browsers, so
                the explicit choice below is what guarantees both paths
                actually work regardless of which the user picks. */}
            <input ref={cameraInputRef}  type="file" accept="image/*" capture="environment" onChange={handleFile} className="hidden" tabIndex={-1} aria-hidden="true" />
            <input ref={galleryInputRef} type="file" accept="image/*" onChange={handleFile} className="hidden" tabIndex={-1} aria-hidden="true" />

            {preview ? (
              <button type="button" onClick={() => setShowCaptureChoice(true)} aria-label={t('pp.proof_change')}
                className="block w-full overflow-hidden rounded-xl border-[1.5px] border-dashed border-ds-line-strong bg-ds-high/60">
                <img src={preview} alt={t('pp.proof_preview_alt')} className="block max-h-[200px] w-full object-contain" />
              </button>
            ) : showCaptureChoice ? (
              <div className="flex gap-2">
                <button type="button" onClick={() => cameraInputRef.current?.click()} className={captureBtn}>
                  <Icon name="photo_camera" size={22} />{t('pp.take_photo')}
                </button>
                <button type="button" onClick={() => galleryInputRef.current?.click()} className={captureBtn}>
                  <Icon name="image" size={22} />{t('pp.choose_file')}
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => setShowCaptureChoice(true)}
                className="flex min-h-[90px] w-full flex-col items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-dashed border-ds-line-strong bg-ds-high/60 text-[12px] font-semibold text-ds-mute hover:bg-ds-high">
                <Icon name="upload" size={22} />{t('pp.add_proof')}
              </button>
            )}
          </div>

          {err && <p role="alert" className="m-0 text-[12.5px] font-bold text-ds-bad">{err}</p>}

          <div className="flex gap-2.5">
            <button type="button" onClick={submit} disabled={sending} className="ds-btn ds-btn-lg flex-1 !bg-[#15803d] !text-white">
              {sending ? t('pp.sending') : t('pp.submit')}
            </button>
            <button type="button" onClick={resetForm} disabled={sending} className="ds-btn ds-btn-lg flex-1 !border-ds-bad/60 !text-ds-bad">
              {t('pp.cancel')}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
