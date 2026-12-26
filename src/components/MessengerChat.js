import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useRealtimeChannel } from '../lib/useRealtimeChannel';
import { cldImg, cldVideo } from '../utils/cloudinary';
import useBodyScrollLock from '../hooks/useBodyScrollLock';
import { firstWord } from '../utils/names';
import { toast } from './Toast';
import { emailName, shownEmail } from '../utils/memberId';

const API          = process.env.REACT_APP_API_URL || 'https://api.famamennou.tn/api';
const ADMIN_EMAIL  = 'admin@famamennou.com';
const ADMIN_NAME   = 'Fama Mennou TEAM';
const REACTIONS    = ['👍','❤️','😂','😮','😢','😡'];
const COLORS       = ['bg-indigo-500','bg-emerald-500','bg-rose-500','bg-amber-500','bg-sky-500','bg-fuchsia-500','bg-violet-500','bg-teal-500'];

function avatarColor(e) { return COLORS[(e?.charCodeAt(0) ?? 0) % COLORS.length]; }

// Turns any http(s):// or www. URL sitting in plain message text into a
// real clickable link — the main case being someone pasting a project's
// "Copy link" (ShareMenu.js -> `${origin}/project/:id`) straight into chat.
// Trailing punctuation ("check this: https://... .") is kept out of the
// href so a sentence-ending period doesn't 404 the link.
const URL_RE = /(https?:\/\/[^\s]+|www\.[^\s]+)/gi;
const TRAILING_PUNCT_RE = /[.,;:!?)\]}'"]+$/;
function linkify(text) {
  if (!text) return text;
  return text.split(URL_RE).map((part, i) => {
    if (i % 2 === 0) return part; // plain text between/around matches
    const trailMatch = part.match(TRAILING_PUNCT_RE);
    const trail = trailMatch ? trailMatch[0] : '';
    const clean = trail ? part.slice(0, -trail.length) : part;
    const href = clean.startsWith('http') ? clean : `https://${clean}`;
    return (
      <span key={i}>
        <a href={href} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}
          className="underline break-all" style={{ color: 'inherit', textDecorationColor: 'currentColor' }}>
          {clean}
        </a>
        {trail}
      </span>
    );
  });
}

// A voice note is stored as a normal message row — content carries just a
// "[voice:<seconds>]" marker (same bracket-prefix convention already used
// elsewhere in this codebase, e.g. proposals' "[portfolio:...]") and
// attachment_url points at the recording. No schema change needed.
const VOICE_RE = /^\[voice:(\d+)\]$/;
// A hard cap keeps voice notes squarely under the 15MB upload limit
// (routes/uploads.js) even on a browser recording an inefficient codec, and
// matches the "short clip", not "long memo", nature of a chat voice note.
const MAX_RECORDING_SECS = 180;
// "typing…" is announced at most this often while someone types (it used to be one request for EVERY keystroke,
// which drained the account's — and everyone behind the same address's — request budget), and the other person's
// badge goes away by itself this long after the last announcement, so a lost "stopped typing" can't leave it on.
const TYPING_EVERY_MS = 2500;
const TYPING_BADGE_MS = 6000;
function parseVoice(content) {
  const m = VOICE_RE.exec((content || '').trim());
  return m ? Number(m[1]) : null;
}
function fmtVoiceTime(s) {
  s = Math.max(0, Math.round(s));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function onlineStatus(lastSeen) {
  if (!lastSeen) return { online: false, label: 'Offline' };
  const m = Math.floor((Date.now() - new Date(lastSeen)) / 60000);
  if (m < 3)  return { online: true,  label: 'Active now' };
  if (m < 60) return { online: false, label: `Active ${m}m ago` };
  const h = Math.floor(m / 60);
  if (h < 24) return { online: false, label: `Active ${h}h ago` };
  return { online: false, label: `Active ${Math.floor(h / 24)}d ago` };
}

function fmtTime(ts) {
  return new Date(ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Africa/Tunis' });
}

function fmtDateSeparator(ts) {
  const d = new Date(ts);
  const day = d.toLocaleDateString('fr-FR', { day: '2-digit', timeZone: 'Africa/Tunis' });
  const month = d.toLocaleDateString('fr-FR', { month: 'long', timeZone: 'Africa/Tunis' });
  const monthCap = month.charAt(0).toUpperCase() + month.slice(1);
  const time = fmtTime(ts);
  return `Le ${day} ${monthCap}, ${time}`;
}

function fmtConvTime(ts) {
  const d = new Date(ts), h = (Date.now() - d) / 3600000;
  if (h < 24)  return fmtTime(ts);
  if (h < 168) return d.toLocaleDateString([], { weekday: 'short' });
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

// ── UserAvatar ─────────────────────────────────────────────────────────────────

function UserAvatar({ user, size = 'md', online }) {
  const sz  = { xl: 'w-14 h-14 text-lg', lg: 'w-11 h-11', md: 'w-10 h-10 text-sm', sm: 'w-8 h-8 text-xs' }[size] || 'w-10 h-10 text-sm';
  const dot = size === 'sm' ? 'w-2.5 h-2.5 border-[1.5px]' : 'w-3 h-3 border-2';
  return (
    <div className="relative shrink-0">
      {user?.photo
        ? <img src={cldImg(user.photo)} alt={user?.name || ''} className={`${sz} rounded-full object-cover`} />
        : <div className={`${sz} ${avatarColor(user?.email)} rounded-full flex items-center justify-center text-white font-bold`}>
            {(user?.name || user?.email || '?').slice(0, 2).toUpperCase()}
          </div>
      }
      {online !== undefined && (
        <span className={`absolute bottom-0 right-0 ${dot} rounded-full`}
          style={{ background: online ? 'var(--fm-success)' : 'var(--fm-text-7)', border: '2px solid var(--fm-surface-2)' }} />
      )}
    </div>
  );
}

// ── VoiceBubble ────────────────────────────────────────────────────────────────
// Playback UI for a voice note. The bar heights are a deterministic
// pseudo-waveform (seeded from the URL, so it's stable across re-renders and
// reloads) rather than a real audio analysis — visually reads the same as a
// true waveform without decoding the file client-side just to draw bars.
const VOICE_BARS = 27;
function seededBars(seed, count) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  const bars = [];
  for (let i = 0; i < count; i++) {
    h = (h * 1103515245 + 12345) >>> 0;
    bars.push(0.28 + (h % 100) / 100 * 0.72); // 0.28–1.0
  }
  return bars;
}

function VoiceBubble({ url, duration, isMine }) {
  const audioRef  = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [curTime, setCurTime] = useState(0);
  const [realDur, setRealDur] = useState(0);
  const bars = useMemo(() => seededBars(url || String(duration), VOICE_BARS), [url, duration]);

  const totalDur = realDur || duration || 0;
  const progress = totalDur ? Math.min(1, curTime / totalDur) : 0;
  const activeBars = Math.round(progress * VOICE_BARS);

  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    const onTime = () => setCurTime(a.currentTime);
    const onMeta = () => { if (isFinite(a.duration)) setRealDur(a.duration); };
    const onEnd  = () => { setPlaying(false); setCurTime(0); };
    a.addEventListener('timeupdate', onTime);
    a.addEventListener('loadedmetadata', onMeta);
    a.addEventListener('ended', onEnd);
    return () => {
      a.removeEventListener('timeupdate', onTime);
      a.removeEventListener('loadedmetadata', onMeta);
      a.removeEventListener('ended', onEnd);
    };
  }, []);

  function toggle() {
    const a = audioRef.current;
    if (!a) return;
    if (playing) { a.pause(); setPlaying(false); }
    else { a.play().catch(() => {}); setPlaying(true); }
  }

  function seekTo(e) {
    const a = audioRef.current;
    if (!a || !totalDur) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pct = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    a.currentTime = pct * totalDur;
    setCurTime(a.currentTime);
  }

  const fg = isMine ? '#fff' : 'var(--fm-primary-light)';
  const dim = isMine ? 'rgba(255,255,255,0.4)' : 'var(--fm-border-strong)';

  return (
    <div className="flex items-center gap-2.5" style={{ minWidth: 200, padding: '2px 2px' }}>
      <audio ref={audioRef} src={url} preload="metadata" />
      <button onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}
        className="shrink-0 w-9 h-9 rounded-full flex items-center justify-center transition-transform active:scale-90"
        style={{ background: isMine ? 'rgba(255,255,255,0.22)' : 'var(--fm-primary-soft-strong)', color: fg }}>
        {playing
          ? <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>
          : <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" style={{ marginLeft: 1 }}><path d="M8 5v14l11-7z"/></svg>
        }
      </button>

      <div className="flex-1 min-w-0 flex flex-col gap-1">
        <div onClick={seekTo} className="flex items-end gap-[2px] cursor-pointer" style={{ height: 22 }}>
          {bars.map((h, i) => (
            <span key={i} style={{
              flex: 1, height: `${h * 100}%`, minHeight: 2, borderRadius: 2,
              background: i < activeBars ? fg : dim,
              transition: 'background-color .1s',
            }} />
          ))}
        </div>
        <span className="text-[10.5px] tabular-nums" style={{ color: isMine ? 'rgba(255,255,255,0.75)' : 'var(--fm-text-7)' }}>
          {fmtVoiceTime(playing || curTime > 0 ? curTime : totalDur)}
        </span>
      </div>
    </div>
  );
}

// ── TypingDots ─────────────────────────────────────────────────────────────────

function TypingDots() {
  return (
    <div className="flex items-center gap-1 px-4 py-3 rounded-2xl rounded-bl-sm shadow-sm w-fit" style={{ background: 'var(--fm-surface-hover)', border: '1px solid var(--fm-border)' }}>
      {[0, 1, 2].map(i => (
        <motion.span key={i} className="w-2 h-2 rounded-full block" style={{ background: 'var(--fm-primary-light)' }}
          animate={{ y: [0, -5, 0] }}
          transition={{ duration: 0.6, repeat: Infinity, delay: i * 0.15, ease: 'easeInOut' }}
        />
      ))}
    </div>
  );
}

// ── ImageViewer ────────────────────────────────────────────────────────────────

function ImageViewer({ src, onClose }) {
  useBodyScrollLock(true); // this component only exists while the viewer is open
  useEffect(() => {
    const h = e => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-[200] bg-black/96 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div className="absolute top-4 right-4 flex gap-2 z-10" onClick={e => e.stopPropagation()}>
        <a href={src} download target="_blank" rel="noreferrer"
          className="w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors">
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/>
          </svg>
        </a>
        <button onClick={onClose}
          className="w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors">
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12"/>
          </svg>
        </button>
      </div>
      <motion.img
        initial={{ scale: 0.88, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 280, damping: 22 }}
        src={src} alt="Full size"
        className="max-w-full max-h-full object-contain rounded-xl shadow-2xl"
        onClick={e => e.stopPropagation()}
      />
    </motion.div>
  );
}

// ── Main Component ─────────────────────────────────────────────────────────────

export default function MessengerChat({ currentUser, allUsers = [], initialChat = null, fullScreen = false }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const senderEmail = currentUser?.isAdmin ? ADMIN_EMAIL : (currentUser?.email || '');
  // The server stores and returns every address lower-cased (message senders, reaction lists, typing events…).
  // An account whose address has capitals ("Sarra@Gmail.com") must still recognise its OWN messages, so every
  // "is this me?" test below compares against this, never against the raw address.
  const meLc = senderEmail.toLowerCase();

  // Like everywhere else on the platform only the FIRST word of a name is shown, so chatting with
  // someone does not reveal their full identity. Admins are exempt — they moderate conversations
  // and need to know exactly who is who. Falls back to the email, unchanged, when there is no name.
  const shownName = (name, fallback) => {
    const n = name || fallback || '';
    return currentUser?.isAdmin ? n : (firstWord(n) || n);
  };

  function goToProfile(email) {
    if (!email || email === ADMIN_EMAIL) return;
    navigate(`/profile/${encodeURIComponent(email)}`);
  }

  // mobile: 'list' | 'chat' — single-panel toggle on small screens
  const [mobileSide, setMobileSide] = useState(initialChat ? 'chat' : 'list');

  const [conversations, setConversations] = useState([]);
  const [selectedChat,  setSelectedChat]  = useState(initialChat ? initialChat.toLowerCase() : null);
  const [messages,      setMessages]      = useState([]);
  const [newMsg,        setNewMsg]        = useState('');
  const [replyTo,       setReplyTo]       = useState(null);
  const [stagedFile,    setStagedFile]    = useState(null);
  const [uploading,     setUploading]     = useState(false);
  const [otherTyping,   setOtherTyping]   = useState(false);
  const [isDragging,    setIsDragging]    = useState(false);
  const [viewerSrc,     setViewerSrc]     = useState(null);
  const [hoveredMsg,    setHoveredMsg]    = useState(null);
  const [showEmojiFor,  setShowEmojiFor]  = useState(null);
  const [openMenuId,    setOpenMenuId]    = useState(null);
  const [menuPos,       setMenuPos]       = useState({ top: 0, left: 0 });
  const [editingId,     setEditingId]     = useState(null);
  const [editText,      setEditText]      = useState('');
  const [editStagedFile,setEditStagedFile]= useState(null);
  const [showPicker,    setShowPicker]    = useState(false);  // kept for legacy click-outside handler
  const [pickerSearch,  setPickerSearch]  = useState('');    // unused — merged into convSearch
  const [convSearch,    setConvSearch]    = useState('');
  const [forwardMsg,    setForwardMsg]    = useState(null);
  const [fwdSearch,     setFwdSearch]     = useState('');
  const [showAttachMenu,setShowAttachMenu]= useState(false);
  const [recording,     setRecording]     = useState(false);
  const [recordingSecs, setRecordingSecs] = useState(0);
  const [micError,      setMicError]      = useState('');
  useBodyScrollLock(!!forwardMsg);

  // Admin-only: payment status panels for the selected conversation
  const [userCourseReq, setUserCourseReq] = useState(null);
  const [reqAmount,     setReqAmount]     = useState('');
  const [statusSaving,  setStatusSaving]  = useState(false);
  const [userProjects,  setUserProjects]  = useState([]);   // ALL projects for this freelancer
  const [projSavingId,  setProjSavingId]  = useState(null); // id of project currently saving
  // legacy aliases kept for compatibility
  const userProject = userProjects[0] || null;
  const projAmount  = userProject ? Number(userProject.amount || 0).toFixed(2) : '';

  const endRef           = useRef();
  const msgsContainerRef = useRef();   // scroll container
  const userScrolledUp   = useRef(false);  // true when user has scrolled away from bottom
  const prevMsgCount     = useRef(0);      // to detect genuinely new messages
  const inputRef      = useRef();
  const fileRef       = useRef();
  const editFileRef   = useRef();
  const msgPollRef    = useRef();
  const convPollRef   = useRef();
  const typingPollRef = useRef();
  const typingTimer   = useRef();
  const typingSentAt  = useRef(0);        // when "typing…" was last announced to the other person
  const otherTypingTimer = useRef();      // clears the badge if the other person's "stopped" never arrives
  const dragCounter   = useRef(0);
  const mediaRecorderRef  = useRef(null);
  const recordedChunksRef = useRef([]);
  const recordingStreamRef= useRef(null);
  const recordingTimerRef = useRef(null);

  // user lookup
  const usersMap = {};
  (allUsers || []).forEach(u => { if (u?.email) usersMap[u.email.toLowerCase()] = u; });

  function resolveUser(email) {
    if (!email) return null;
    const e = email.toLowerCase();
    if (e === ADMIN_EMAIL) return { name: ADMIN_NAME, email: ADMIN_EMAIL, photo: null, role: 'admin' };
    return usersMap[e] || { name: emailName(e), email: e, photo: null, role: 'user' };
  }

  // ── Conversations ────────────────────────────────────────────────────────────

  const loadConvs = useCallback(async () => {
    try {
      const url = currentUser?.isAdmin
        ? `${API}/messages/admin/conversations`
        : `${API}/messages/conversations/${encodeURIComponent(senderEmail)}`;
      const data = await fetch(url).then(r => r.json());
      if (Array.isArray(data)) setConversations(data);
    } catch {}
  }, [currentUser?.isAdmin, senderEmail]);

  useEffect(() => {
    loadConvs();
    convPollRef.current = setInterval(loadConvs, 60000);
    return () => clearInterval(convPollRef.current);
  }, [loadConvs]);

  // React to initialChat prop changes (e.g. navigating to ?with=email while component is mounted)
  const didMountRef = useRef(false);
  useEffect(() => {
    if (!didMountRef.current) { didMountRef.current = true; return; }
    if (initialChat) {
      setSelectedChat(initialChat.toLowerCase());
      setMobileSide('chat');
    } else {
      setSelectedChat(null);
      setMobileSide('list');
      setMessages([]);
    }
  }, [initialChat]);

  // ── Messages ─────────────────────────────────────────────────────────────────

  const loadMsgs = useCallback(async (other) => {
    if (!other) return;
    try {
      const data = await fetch(
        `${API}/messages/${encodeURIComponent(senderEmail)}/${encodeURIComponent(other)}`
      ).then(r => r.json());
      if (Array.isArray(data)) {
        setMessages(data);
        fetch(`${API}/messages/read/${encodeURIComponent(other)}/${encodeURIComponent(senderEmail)}`, { method: 'PATCH' }).catch(() => {});
      }
    } catch {}
  }, [senderEmail]);

  useEffect(() => {
    if (!selectedChat) { setMessages([]); return; }
    loadMsgs(selectedChat);
    clearInterval(msgPollRef.current);
    msgPollRef.current = setInterval(() => loadMsgs(selectedChat), 60000);
    return () => clearInterval(msgPollRef.current);
  }, [selectedChat, loadMsgs]);

  // Realtime: instant updates for new messages, conversation list, and typing
  useRealtimeChannel(senderEmail, {
    new_message: useCallback(() => {
      loadConvs();
      if (selectedChat) loadMsgs(selectedChat);
    }, [loadConvs, loadMsgs, selectedChat]),
    typing: useCallback((payload) => {
      if (!selectedChat || String(payload?.from || '').toLowerCase() !== selectedChat) return;
      setOtherTyping(true);
      // the sender repeats the announcement every few seconds while they type; if it stops coming (closed tab,
      // lost connection) the badge must not stay on for ever
      clearTimeout(otherTypingTimer.current);
      otherTypingTimer.current = setTimeout(() => setOtherTyping(false), TYPING_BADGE_MS);
    }, [selectedChat]),
    'stop-typing': useCallback((payload) => {
      if (!selectedChat || String(payload?.from || '').toLowerCase() !== selectedChat) return;
      clearTimeout(otherTypingTimer.current);
      setOtherTyping(false);
    }, [selectedChat]),
  });

  useEffect(() => () => clearTimeout(otherTypingTimer.current), []);

  // Scroll: always jump instantly to last message — no visible scroll animation ever
  const isInitialLoad = useRef(true);
  useEffect(() => {
    const newCount = messages.length;
    const isNewMessage = newCount > prevMsgCount.current;
    prevMsgCount.current = newCount;
    if (!userScrolledUp.current || isNewMessage) {
      const snap = () => {
        const el = msgsContainerRef.current;
        if (el) el.scrollTop = el.scrollHeight;
      };
      // Double rAF for layout flush, then a 120ms timeout as fallback
      // (images in messages can delay the container's final scrollHeight)
      requestAnimationFrame(() => { requestAnimationFrame(snap); });
      setTimeout(snap, 120);
    }
    if (isInitialLoad.current && newCount > 0) isInitialLoad.current = false;
  }, [messages]);

  useEffect(() => {
    if (otherTyping && !userScrolledUp.current) {
      const el = msgsContainerRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    }
  }, [otherTyping]);

  // Reset scroll tracking when switching conversations
  useEffect(() => {
    userScrolledUp.current = false;
    prevMsgCount.current = 0;
    isInitialLoad.current = true;
  }, [selectedChat]);

  // ── Typing ───────────────────────────────────────────────────────────────────

  const sendTypingSignal = useCallback(async () => {
    if (!selectedChat) return;
    try {
      await fetch(`${API}/messages/typing`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: senderEmail, to: selectedChat }),
      });
    } catch {}
  }, [selectedChat, senderEmail]);

  const stopTypingSignal = useCallback(async () => {
    // nothing was announced (or it was already stopped) → nothing to retract
    if (!typingSentAt.current || !selectedChat) return;
    typingSentAt.current = 0;
    try {
      await fetch(`${API}/messages/stop-typing`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: senderEmail, to: selectedChat }),
      });
    } catch {}
  }, [senderEmail, selectedChat]);

  // Typing state is driven entirely by Socket.io events (useRealtimeChannel above).
  // Reset when switching conversations so a stale "typing" badge doesn't persist.
  useEffect(() => {
    if (!selectedChat) setOtherTyping(false);
  }, [selectedChat]);

  function handleInputChange(e) {
    const value = e.target.value;
    setNewMsg(value);
    clearTimeout(typingTimer.current);
    // an emptied field is "stopped typing"; otherwise announce at most once every TYPING_EVERY_MS
    if (!value.trim()) { stopTypingSignal(); return; }
    const now = Date.now();
    if (now - typingSentAt.current >= TYPING_EVERY_MS) {
      typingSentAt.current = now;
      sendTypingSignal();
    }
    typingTimer.current = setTimeout(stopTypingSignal, 3000);
  }

  // ── Outside clicks ───────────────────────────────────────────────────────────

  useEffect(() => {
    const h = e => {
      if (!e.target.closest('[data-picker]'))    setShowPicker(false);
      if (!e.target.closest('[data-menu]'))       setOpenMenuId(null);
      if (!e.target.closest('[data-emoji-pick]')) setShowEmojiFor(null);
      if (!e.target.closest('[data-msg-wrap]'))   setHoveredMsg(null);
      if (!e.target.closest('[data-attach]'))     setShowAttachMenu(false);
    };
    document.addEventListener('click', h);
    return () => document.removeEventListener('click', h);
  }, []);

  // ── Drag & drop ──────────────────────────────────────────────────────────────

  function onDragEnter(e) {
    e.preventDefault(); dragCounter.current++;
    if (e.dataTransfer.types.includes('Files')) setIsDragging(true);
  }
  function onDragLeave(e) {
    e.preventDefault();
    if (--dragCounter.current <= 0) { dragCounter.current = 0; setIsDragging(false); }
  }
  function onDragOver(e)  { e.preventDefault(); }
  function onDrop(e) {
    e.preventDefault(); dragCounter.current = 0; setIsDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f && f.type.startsWith('image/')) setStagedFile({ file: f, previewUrl: URL.createObjectURL(f) });
  }

  // ── File inputs ──────────────────────────────────────────────────────────────

  function handleFileSelect(e) {
    const f = e.target.files?.[0];
    if (f) setStagedFile({ file: f, previewUrl: URL.createObjectURL(f) });
    e.target.value = '';
  }

  function handleEditFileSelect(e) {
    const f = e.target.files?.[0];
    if (f) setEditStagedFile({ file: f, previewUrl: URL.createObjectURL(f) });
    e.target.value = '';
  }

  // ── Voice notes ──────────────────────────────────────────────────────────────
  // Recording browsers report the MediaRecorder blob in whichever container
  // they natively support — Chrome/Firefox/Edge: webm+opus, Safari: mp4/aac.
  // Trying isTypeSupported() in this order picks the best one available and
  // falls back to the browser's own default (empty string) so this never
  // hard-fails just because none of the guesses matched.
  function pickAudioMimeType() {
    if (typeof window === 'undefined' || !window.MediaRecorder) return '';
    const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/ogg'];
    for (const c of candidates) {
      if (MediaRecorder.isTypeSupported?.(c)) return c;
    }
    return '';
  }

  function stopRecordingTracks() {
    clearInterval(recordingTimerRef.current);
    recordingTimerRef.current = null;
    recordingStreamRef.current?.getTracks().forEach(tr => tr.stop());
    recordingStreamRef.current = null;
  }

  async function startRecording() {
    // Guards a double-tap/double-click from opening two overlapping mic
    // streams before the first getUserMedia() promise has even resolved.
    if (recording || mediaRecorderRef.current) return;
    setMicError('');
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setMicError(t('mgc.voice_unsupported'));
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordingStreamRef.current = stream;
      const mimeType = pickAudioMimeType();
      const mr = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recordedChunksRef.current = [];
      mr.ondataavailable = e => { if (e.data && e.data.size > 0) recordedChunksRef.current.push(e.data); };
      mr.start();
      mediaRecorderRef.current = mr;
      setRecordingSecs(0);
      setRecording(true);
      recordingTimerRef.current = setInterval(() => setRecordingSecs(s => s + 1), 1000);
    } catch (err) {
      setMicError(err?.name === 'NotAllowedError' ? t('mgc.voice_denied') : t('mgc.voice_error'));
    }
  }

  function cancelRecording() {
    const mr = mediaRecorderRef.current;
    if (mr && mr.state !== 'inactive') { mr.ondataavailable = null; mr.onstop = null; mr.stop(); }
    stopRecordingTracks();
    mediaRecorderRef.current = null;
    recordedChunksRef.current = [];
    setRecording(false);
    setRecordingSecs(0);
  }

  async function stopAndSendRecording() {
    const mr = mediaRecorderRef.current;
    if (!mr || mr.state === 'inactive') return;
    const duration = Math.max(1, recordingSecs);

    await new Promise(resolve => { mr.onstop = resolve; mr.stop(); });
    stopRecordingTracks();
    mediaRecorderRef.current = null;
    setRecording(false);
    setRecordingSecs(0);

    const chunks = recordedChunksRef.current;
    recordedChunksRef.current = [];
    // A near-zero-byte blob means the mic never actually produced audio
    // (permission race, or stop fired within the same tick as start) —
    // sending it would just create a voice bubble that fails to play.
    if (!chunks.length) return;
    const mimeType = chunks[0].type || mr.mimeType || 'audio/webm';
    const blob = new Blob(chunks, { type: mimeType });
    if (blob.size < 500) return;

    await sendVoiceNote(blob, duration);
  }

  async function sendVoiceNote(blob, duration) {
    if (!selectedChat) return;
    setUploading(true);
    try {
      const ext = blob.type.includes('mp4') ? 'm4a' : blob.type.includes('ogg') ? 'ogg' : blob.type.includes('wav') ? 'wav' : 'webm';
      const fd = new FormData();
      fd.append('file', blob, `voice-${Date.now()}.${ext}`);
      const up = await fetch(`${API}/uploads/voice`, { method: 'POST', body: fd });
      const d = await up.json().catch(() => ({}));
      const attachmentUrl = up.ok ? (d.secure_url || null) : null;
      if (!attachmentUrl) { toast.error(t('mgc.err_upload')); return; }
      const res = await fetch(`${API}/messages`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senderEmail, receiverEmail: selectedChat, content: `[voice:${duration}]`, attachmentUrl, replyToId: null }),
      });
      if (res.ok) { loadMsgs(selectedChat); loadConvs(); }
      else toast.error(res.status === 429 ? t('mgc.err_rate') : t('mgc.err_send'));
    } catch { toast.error(t('mgc.err_network')); } finally { setUploading(false); }
  }

  // Stop any in-progress recording whenever the selected conversation
  // changes (switching chats, or the component unmounting entirely) —
  // otherwise a recording started in one conversation could get sent to
  // whichever chat happens to be selected by the time it's stopped, and the
  // mic stream would keep running in the background either way.
  useEffect(() => () => {
    const mr = mediaRecorderRef.current;
    if (mr && mr.state !== 'inactive') { mr.ondataavailable = null; mr.onstop = null; mr.stop(); }
    stopRecordingTracks();
    mediaRecorderRef.current = null;
    recordedChunksRef.current = [];
    setRecording(false);
    setRecordingSecs(0);
  }, [selectedChat]);

  // Auto-stop (and send) once the recording hits MAX_RECORDING_SECS. A
  // fresh effect closure on every render always sees the current
  // recordingSecs — calling stopAndSendRecording() directly from inside the
  // setInterval callback in startRecording would instead close over
  // recordingSecs as it was when that interval was created (i.e. 0), a
  // classic stale-closure bug.
  useEffect(() => {
    if (recording && recordingSecs >= MAX_RECORDING_SECS) stopAndSendRecording();
  }, [recordingSecs]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Send ─────────────────────────────────────────────────────────────────────

  async function sendMsg() {
    if (!selectedChat || (!newMsg.trim() && !stagedFile)) return;
    const content = newMsg.trim(), replyToId = replyTo?.id || null;
    const staged = stagedFile, quoted = replyTo;
    setNewMsg(''); setReplyTo(null);
    clearTimeout(typingTimer.current); stopTypingSignal();
    userScrolledUp.current = false; // snap to bottom after own send

    let attachmentUrl = null;
    if (staged) {
      setUploading(true);
      try {
        const fd = new FormData();
        fd.append('file', staged.file);
        const up = await fetch(`${API}/uploads/image`, { method: 'POST', body: fd });
        const d = await up.json().catch(() => ({}));
        attachmentUrl = up.ok ? (d.secure_url || null) : null;
      } catch {}
      setUploading(false);
      if (!attachmentUrl) {
        // The picture did not upload. Nothing is sent — this used to go out as an EMPTY message — and the draft,
        // the picture and the quoted message are put back, so pressing send again is all it takes.
        setNewMsg(content); setReplyTo(quoted);
        toast.error(t('mgc.err_upload'));
        return;
      }
      setStagedFile(null);
    }

    try {
      const res = await fetch(`${API}/messages`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senderEmail, receiverEmail: selectedChat, content, attachmentUrl, replyToId }),
      });
      if (!res.ok) {
        // This used to silently drop the message with zero feedback — from
        // the user's side that reads as "sending is just broken", no
        // indication why, no way to tell it apart from a real network glitch.
        // Restore the draft either way, and say *why* whenever the backend
        // told us (account not approved/rejected, too many requests); other
        // failures still get a generic error rather than nothing.
        setNewMsg(content); setReplyTo(quoted); if (staged) setStagedFile(staged);
        let reason = '';
        try { reason = (await res.json())?.error || ''; } catch {}
        const reasons = {
          accountPendingApproval: t('mgc.err_pending'),
          accountRejected:        t('mgc.err_rejected'),
          too_many_requests:      t('mgc.err_rate'),
        };
        toast.error(reasons[reason] || (res.status === 429 ? t('mgc.err_rate') : t('mgc.err_send')));
        return;
      }
      loadMsgs(selectedChat); loadConvs();
    } catch {
      setNewMsg(content); setReplyTo(quoted); if (staged) setStagedFile(staged);
      toast.error(t('mgc.err_network'));
    }
  }

  // ── Edit ─────────────────────────────────────────────────────────────────────

  async function saveEdit() {
    if (!editingId || (!editText.trim() && !editStagedFile)) return;
    let attachmentUrl;
    if (editStagedFile) {
      try {
        const fd = new FormData();
        fd.append('file', editStagedFile.file);
        const up = await fetch(`${API}/uploads/image`, { method: 'POST', body: fd });
        const d = await up.json().catch(() => ({}));
        attachmentUrl = up.ok ? (d.secure_url || undefined) : undefined;
      } catch {}
      if (attachmentUrl === undefined) {
        // keep the editor open with the picture still staged — the edit is not lost
        toast.error(t('mgc.err_upload'));
        return;
      }
      setEditStagedFile(null);
    }
    try {
      const res = await fetch(`${API}/messages/${editingId}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senderEmail, content: editText, ...(attachmentUrl !== undefined ? { attachmentUrl } : {}) }),
      });
      if (!res.ok) { toast.error(res.status === 429 ? t('mgc.err_rate') : t('mgc.err_edit')); return; }
      setEditingId(null); setEditText('');
      loadMsgs(selectedChat);
    } catch { toast.error(t('mgc.err_network')); }
  }

  // ── Delete ───────────────────────────────────────────────────────────────────

  async function deleteMsg(id) {
    setOpenMenuId(null); setHoveredMsg(null);
    try {
      const res = await fetch(`${API}/messages/${id}`, {
        method: 'DELETE', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senderEmail }),
      });
      if (!res.ok) toast.error(res.status === 429 ? t('mgc.err_rate') : t('mgc.err_delete'));
      loadMsgs(selectedChat); loadConvs();
    } catch { toast.error(t('mgc.err_network')); }
  }

  // ── Forward ──────────────────────────────────────────────────────────────────

  async function forwardTo(targetEmail) {
    if (!forwardMsg || !targetEmail) return;
    try {
      const res = await fetch(`${API}/messages`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderEmail,
          receiverEmail: targetEmail,
          content: forwardMsg.content || '',
          attachmentUrl: forwardMsg.attachment_url || null,
        }),
      });
      if (!res.ok) toast.error(res.status === 429 ? t('mgc.err_rate') : t('mgc.err_send'));
      loadConvs();
    } catch { toast.error(t('mgc.err_network')); }
    setForwardMsg(null); setFwdSearch(''); setOpenMenuId(null); setHoveredMsg(null);
  }

  // ── React ────────────────────────────────────────────────────────────────────

  async function reactMsg(id, emoji) {
    setShowEmojiFor(null); setHoveredMsg(null);
    setMessages(prev => prev.map(m => {
      if (m.id !== id) return m;
      const existing = m.reactions || {};
      const alreadyOnThis = (existing[emoji] || []).includes(meLc);
      // Build new reactions: remove user from all emojis first
      const r = {};
      for (const [k, arr] of Object.entries(existing)) {
        const filtered = (arr || []).filter(e => e !== meLc);
        if (filtered.length > 0) r[k] = filtered;
      }
      // Toggle-on only if they weren't already on this emoji
      if (!alreadyOnThis) {
        r[emoji] = [...(r[emoji] || []), meLc];
      }
      return { ...m, reactions: r };
    }));
    try {
      const res = await fetch(`${API}/messages/${id}/react`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userEmail: senderEmail, emoji }),
      });
      // the reaction was shown at once; if the server refused it, show what is really stored
      if (!res.ok) loadMsgs(selectedChat);
    } catch { loadMsgs(selectedChat); }
  }

  function copyMsg(content) {
    navigator.clipboard.writeText(content || '').catch(() => {});
    setOpenMenuId(null);
  }

  // ── Select conversation ───────────────────────────────────────────────────────

  function selectChat(rawEmail) {
    // the server speaks lower-case addresses (events, history, reactions): keep the open conversation in that form
    const email = String(rawEmail || '').toLowerCase();
    if (!email || email === selectedChat) return;
    clearTimeout(typingTimer.current); stopTypingSignal();   // "typing…" must not follow us into the next chat
    setSelectedChat(email);
    setMobileSide('chat');
    setNewMsg(''); setReplyTo(null); setStagedFile(null); setMicError('');
    setEditingId(null); setEditText('');
    setOtherTyping(false); setHoveredMsg(null);
    setOpenMenuId(null); setShowEmojiFor(null);
  }

  // ── Context menu position (clamped to viewport) ───────────────────────────────

  function openContextMenu(e, msgId) {
    e.stopPropagation();
    const rect  = e.currentTarget.getBoundingClientRect();
    const top   = Math.min(rect.bottom + 4, window.innerHeight - 180);
    // On mobile, anchor to left so menu doesn't clip off right edge
    const left  = window.innerWidth < 640
      ? Math.max(8, Math.min(rect.left, window.innerWidth - 180))
      : undefined;
    const right = window.innerWidth >= 640
      ? Math.max(8, window.innerWidth - rect.right)
      : undefined;
    setMenuPos({ top, left, right });
    setOpenMenuId(openMenuId === msgId ? null : msgId);
  }

  // ── Message group builder ─────────────────────────────────────────────────────

  function buildGroups(msgs) {
    const groups = [];
    let cur = null;
    let prevTs = null;
    for (const m of msgs) {
      const gap  = cur ? (new Date(m.created_at) - new Date(cur.messages[cur.messages.length - 1].created_at)) : Infinity;
      const same = cur && cur.sender === m.sender_email && gap < 120000;
      const dayGap = prevTs ? (new Date(m.created_at) - prevTs) : Infinity;
      const showSeparator = dayGap >= 86400000;
      if (same && !showSeparator) cur.messages.push(m);
      else { cur = { sender: m.sender_email, messages: [m], showSeparator }; groups.push(cur); }
      prevTs = new Date(m.created_at);
    }
    return groups;
  }

  // ── Admin: course purchase & freelancer gains payment-status panels ──────────

  const fetchUserCourseReq = useCallback(async (email) => {
    if (!email) { setUserCourseReq(null); return; }
    try {
      const data = await fetch(`${API}/course-requests`).then(r => r.json());
      if (Array.isArray(data)) {
        const mine = data
          .filter(r => r.user_email === email.toLowerCase() && r.status !== 'rejected')
          .sort((a, b) => new Date(b.requested_at) - new Date(a.requested_at));
        const req = mine[0] || null;
        setUserCourseReq(req);
        setReqAmount(req ? Number(req.amount || 0).toFixed(2) : '');
      }
    } catch {}
  }, []);

  const fetchUserProject = useCallback(async (email) => {
    if (!email) { setUserProjects([]); return; }
    try {
      const data = await fetch(`${API}/projects/assigned/${encodeURIComponent(email)}`).then(r => r.json());
      if (Array.isArray(data)) {
        const mine = data
          .filter(p => p.freelancer_email === email.toLowerCase())
          .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
        setUserProjects(mine);
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!currentUser?.isAdmin || !selectedChat) { setUserCourseReq(null); setUserProjects([]); return; }
    fetchUserCourseReq(selectedChat);
    fetchUserProject(selectedChat);
  }, [currentUser?.isAdmin, selectedChat, fetchUserCourseReq, fetchUserProject]);

  async function setPaymentStatus(status) {
    if (!userCourseReq) return;
    setStatusSaving(true);
    try {
      await fetch(`${API}/course-requests/${userCourseReq.id}/payment-status`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, montant: reqAmount === '' ? null : Number(reqAmount) }),
      });
      await fetchUserCourseReq(selectedChat);
      loadMsgs(selectedChat);
    } catch {}
    finally { setStatusSaving(false); }
  }

  async function setProjectPaymentStatus(status, projectId) {
    const proj = userProjects.find(p => p.id === projectId);
    if (!proj) return;
    setProjSavingId(projectId);
    try {
      await fetch(`${API}/projects/${projectId}/payment-status`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, montant: Number(proj.amount || 0) }),
      });
      await fetchUserProject(selectedChat);
      loadMsgs(selectedChat);
    } catch {}
    finally { setProjSavingId(null); }
  }

  // ── Derived data ──────────────────────────────────────────────────────────────

  const convLc        = convSearch.toLowerCase();
  const filteredConvs = conversations.filter(c => {
    const u    = resolveUser(c.other_email);
    const name = (u?.name || c.user_name || '').toLowerCase();
    const mail = (c.other_email || '').toLowerCase();
    return !convLc || name.includes(convLc) || mail.includes(convLc);
  });

  const basePickerUsers = (allUsers || []).filter(u => u?.email && u.email.toLowerCase() !== senderEmail.toLowerCase());
  const pickerItems = currentUser?.isAdmin
    ? basePickerUsers
    : [{ name: ADMIN_NAME, email: ADMIN_EMAIL, photo: null, role: 'admin' }, ...basePickerUsers.filter(u => u.email.toLowerCase() !== ADMIN_EMAIL)];
  const filteredPicker = pickerItems.filter(u => {
    if (!pickerSearch) return true;
    const q = pickerSearch.toLowerCase();
    return (u.name || '').toLowerCase().includes(q) || shownEmail(u.email, '').toLowerCase().includes(q);
  }).slice(0, 40);

  const otherUser   = selectedChat ? resolveUser(selectedChat) : null;
  const otherStatus = onlineStatus(otherUser?.last_seen || otherUser?.lastSeen);
  const groups      = buildGroups(messages);

  // ── Render ────────────────────────────────────────────────────────────────────

  return (
    <div
      className={`flex h-full overflow-hidden ${fullScreen ? 'rounded-none' : 'rounded-none md:rounded-2xl'}`}
      style={fullScreen
        ? { background: 'var(--fm-surface)' }
        : { background: 'var(--fm-surface)', border: '1px solid var(--fm-border)', boxShadow: '0 32px 80px -8px var(--fm-shadow), 0 0 0 1px var(--fm-primary-soft)' }}
      onDragEnter={onDragEnter} onDragLeave={onDragLeave} onDragOver={onDragOver} onDrop={onDrop}
    >

      {/* ══ LEFT PANEL: Conversations ══════════════════════════════════════════ */}
      <div
        className={`flex-col w-full md:w-72 md:shrink-0 ${mobileSide === 'chat' ? 'hidden md:flex' : 'flex'}`}
        style={{ borderRight: '1px solid var(--fm-border)', background: 'var(--fm-surface-2)' }}
      >

        {/* Header */}
        <div className="px-4 pt-5 pb-3">
          <div className="flex items-center justify-between mb-3.5">
            <div className="flex items-center gap-2.5">
              <h2 className="text-lg font-extrabold tracking-tight" style={{ color: 'var(--fm-text-1)', letterSpacing:'-0.02em' }}>{t('msg.page_title')}</h2>
            </div>
            {conversations.length > 0 && (
              <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 20, background: 'var(--fm-primary-soft)', border: '1px solid var(--fm-primary-border)', color: 'var(--fm-primary-light)' }}>
                {conversations.length}
              </span>
            )}
          </div>
          {/* Search — also discovers new users to chat with */}
          <div className="relative">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 pointer-events-none" style={{ color: 'var(--fm-text-7)' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0"/>
            </svg>
            <input value={convSearch} onChange={e => setConvSearch(e.target.value)}
              placeholder={t('mgc.search_conversations')}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl outline-none transition-all"
              style={{ background: 'var(--fm-surface-hover-soft)', border: '1px solid var(--fm-border)', color: 'var(--fm-text-2)' }}
              onFocus={e => { e.target.style.borderColor='var(--fm-primary-soft-strong)'; e.target.style.background='var(--fm-primary-soft)'; }}
              onBlur={e => { e.target.style.borderColor='var(--fm-border)'; e.target.style.background='var(--fm-surface-hover-soft)'; }}
            />
          </div>
        </div>

        {/* Conversations list */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-2 pb-4 space-y-0.5">
          {/* Existing conversations */}
          {filteredConvs.length === 0 && !convSearch && (
            <div className="flex flex-col items-center justify-center py-16 gap-2">
              <svg className="w-10 h-10" style={{ color: 'var(--fm-border-strong)' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z"/>
              </svg>
              <p className="text-sm" style={{ color: 'var(--fm-text-6)' }}>{t('msg.no_convs')}</p>
            </div>
          )}
          {filteredConvs.map(conv => {
            const u         = resolveUser(conv.other_email);
            const status    = onlineStatus(conv.user_last_seen || u?.last_seen || u?.lastSeen);
            const unread    = Number(conv.unread_count || 0);
            const active    = selectedChat === String(conv.other_email || '').toLowerCase();
            const convVoice = parseVoice(conv.last_message);
            return (
              <button key={conv.other_email} onClick={() => selectChat(conv.other_email)}
                className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-left transition-colors"
                style={{
                  background: active ? 'var(--fm-primary-soft-strong)' : 'transparent',
                  border: active ? '1px solid var(--fm-primary-border)' : '1px solid transparent',
                  boxShadow: active ? 'inset 3px 0 0 var(--fm-primary)' : 'none',
                }}
                onMouseEnter={e => { if (!active) e.currentTarget.style.background = 'var(--fm-surface-hover)'; }}
                onMouseLeave={e => { if (!active) e.currentTarget.style.background = 'transparent'; }}
              >
                <UserAvatar user={u} size="md" online={status.online} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline justify-between gap-1">
                    <p className="text-sm truncate font-semibold" style={{ color: unread > 0 ? 'var(--fm-text-1)' : 'var(--fm-text-4)', fontWeight: unread > 0 ? 700 : 600 }}>
                      {shownName(u?.name, shownEmail(conv.other_email))}
                    </p>
                    <span className="text-[11px] shrink-0 tabular-nums" style={{ color: 'var(--fm-text-7)' }}>{fmtConvTime(conv.created_at)}</span>
                  </div>
                  <div className="flex items-center gap-1 mt-0.5">
                    <p className="text-xs truncate flex-1" style={{ color: unread > 0 ? 'var(--fm-text-5)' : 'var(--fm-text-6)', fontWeight: unread > 0 ? 500 : 400 }}>
                      {String(conv.sender_email || '').toLowerCase() === meLc ? t('mgc.you_prefix') : ''}
                      {convVoice != null ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}><svg width="11" height="11" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4"/></svg>{t('mgc.voice_message')}</span>
                      ) : conv.last_message || (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}><svg width="11" height="11" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"/><circle cx="12" cy="13" r="4"/></svg>{t('mgc.photo')}</span>
                      )}
                    </p>
                    {unread > 0 && (
                      <span className="shrink-0 min-w-[18px] h-[18px] text-white text-[10px] font-extrabold rounded-full flex items-center justify-center px-1 leading-none" style={{ background: 'var(--fm-primary)' }}>
                        {unread > 9 ? '9+' : unread}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}

          {/* New users — only visible while searching, show users not yet in conversations */}
          {convSearch.trim() && (() => {
            const existingEmails = new Set(conversations.map(c => c.other_email?.toLowerCase()));
            const q = convSearch.trim().toLowerCase();
            const newUsers = pickerItems.filter(u => {
              if (existingEmails.has(u.email?.toLowerCase())) return false;
              return (u.name || '').toLowerCase().includes(q) || shownEmail(u.email, '').toLowerCase().includes(q);
            }).slice(0, 20);
            if (newUsers.length === 0) return null;
            return (
              <>
                <p className="px-3 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--fm-text-7)' }}>{t('mgc.start_new_chat')}</p>
                {newUsers.map(u => (
                  <button key={u.email} onClick={() => { selectChat(u.email); setConvSearch(''); }}
                    className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-left transition-colors"
                    style={{ background: selectedChat === String(u.email || '').toLowerCase() ? 'var(--fm-primary-soft-strong)' : 'transparent' }}
                    onMouseEnter={e => { if (selectedChat !== u.email) e.currentTarget.style.background = 'var(--fm-surface-hover)'; }}
                    onMouseLeave={e => { if (selectedChat !== u.email) e.currentTarget.style.background = 'transparent'; }}
                  >
                    <UserAvatar user={u} size="md" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate" style={{ color: 'var(--fm-text-1)' }}>{shownName(u.name, shownEmail(u.email))}</p>
                      <p className="text-xs truncate capitalize" style={{ color: 'var(--fm-text-6)' }}>{u.role || 'user'}</p>
                    </div>
                    <svg className="w-4 h-4 ml-auto shrink-0" style={{ color: 'var(--fm-primary-light)' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z"/>
                    </svg>
                  </button>
                ))}
              </>
            );
          })()}
        </div>
      </div>

      {/* ══ RIGHT PANEL ════════════════════════════════════════════════════════ */}

      {/* Empty state — only visible when no chat on desktop, or on mobile list side */}
      {!selectedChat && (
        <div className="flex-1 flex-col items-center justify-center gap-5 hidden md:flex" style={{ background: 'var(--fm-surface)' }}>
          <div style={{ position: 'relative' }}>
            <div style={{ width: 80, height: 80, borderRadius: 24, background: 'rgba(124,108,246,.22)', border: '1px solid rgba(124,108,246,.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 0 40px -8px rgba(124,108,246,.3)' }}>
              <svg width="36" height="36" style={{ color: '#9b8cff' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z"/>
              </svg>
            </div>
            <div style={{ position: 'absolute', bottom: -4, right: -4, width: 22, height: 22, borderRadius: 8, background: '#10b981', border: '2px solid #16142e', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="10" height="10" fill="none" viewBox="0 0 24 24" stroke="#fff" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12"/>
              </svg>
            </div>
          </div>
          <div className="text-center" style={{ maxWidth: 240 }}>
            <p className="font-bold text-base" style={{ color: 'var(--fm-text-1)', letterSpacing: '-0.01em' }}>{t('mgc.your_messages')}</p>
            <p className="text-xs mt-1.5 leading-relaxed" style={{ color: 'var(--fm-text-6)' }}>{t('mgc.select_conversation_hint')}</p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {[
              <path key="a" strokeLinecap="round" strokeLinejoin="round" d="M20 7H4a2 2 0 00-2 2v10a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2z M16 3H8l-2 4h12l-2-4z"/>,
              <><path key="b1" strokeLinecap="round" strokeLinejoin="round" d="M12 2L15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></>,
              <path key="c" strokeLinecap="round" strokeLinejoin="round" d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/>,
            ].map((icon, i) => (
              <div key={i} style={{ width: 32, height: 32, borderRadius: 10, background: 'rgba(124,108,246,0.08)', border: '1px solid rgba(124,108,246,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="var(--fm-primary-light)" strokeWidth={1.8}>{icon}</svg>
              </div>
            ))}
          </div>
        </div>
      )}

      {selectedChat && (
        <div
          className={`flex-1 flex-col min-w-0 relative ${mobileSide === 'list' ? 'hidden md:flex' : 'flex'}`}
          style={{ background: 'var(--fm-surface)' }}
        >
          {/* Drag overlay */}
          {isDragging && (
            <div className="absolute inset-0 z-50 flex items-center justify-center pointer-events-none" style={{ background: 'var(--fm-primary-soft)', backdropFilter: 'blur(2px)', border: '2px dashed var(--fm-primary-border)' }}>
              <div className="rounded-2xl px-10 py-8 shadow-2xl text-center" style={{ background: 'var(--fm-surface-2)', border: '1px solid var(--fm-primary-border)', boxShadow: '0 24px 64px -8px var(--fm-primary-border)' }}>
                <div style={{ width: 56, height: 56, borderRadius: 16, background: 'var(--fm-primary-soft-strong)', border: '1px solid var(--fm-primary-border)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
                  <svg width="24" height="24" fill="none" viewBox="0 0 24 24" stroke="var(--fm-primary-light)" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>
                  </svg>
                </div>
                <p className="font-bold text-sm" style={{ color: 'var(--fm-primary-light)' }}>{t('mgc.drop_to_send')}</p>
                <p className="text-xs mt-1" style={{ color: 'var(--fm-text-7)' }}>{t('mgc.release_to_upload')}</p>
              </div>
            </div>
          )}

          {/* Chat header */}
          <div className="shrink-0 flex items-center gap-2 px-3 sm:px-4 py-3 z-10" style={{ borderBottom: '1px solid var(--fm-border)', background: 'var(--fm-surface-2)', boxShadow: '0 4px 16px -8px var(--fm-shadow)' }}>
            {/* Back button — mobile only */}
            <button
              onClick={() => setMobileSide('list')}
              className="md:hidden w-9 h-9 rounded-xl flex items-center justify-center transition-colors shrink-0"
              style={{ color: 'var(--fm-text-6)' }}
              onMouseEnter={e => { e.currentTarget.style.background='var(--fm-surface-hover)'; }}
              onMouseLeave={e => { e.currentTarget.style.background='transparent'; }}
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7"/>
              </svg>
            </button>

            <button
              onClick={() => goToProfile(selectedChat)}
              style={{ background: 'none', border: 'none', padding: 0, cursor: selectedChat !== ADMIN_EMAIL ? 'pointer' : 'default', borderRadius: '50%' }}
            >
              <UserAvatar user={otherUser} size="md" online={otherStatus.online} />
            </button>
            <div className="flex-1 min-w-0">
              <button
                onClick={() => goToProfile(selectedChat)}
                style={{ background: 'none', border: 'none', padding: 0, cursor: selectedChat !== ADMIN_EMAIL ? 'pointer' : 'default', textAlign: 'left', maxWidth: '100%' }}
              >
                <p className="font-bold truncate text-sm" style={{ color: 'var(--fm-text-1)', letterSpacing: '-0.01em' }}>
                  {shownName(otherUser?.name, selectedChat)}
                </p>
              </button>
              <p className="text-xs font-medium flex items-center gap-1.5" style={{ color: otherStatus.online ? 'var(--fm-success)' : 'var(--fm-text-7)' }}>
                {otherTyping
                  ? <><span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--fm-primary-light)', display: 'inline-block' }} className="animate-pulse" /><span style={{ color: 'var(--fm-primary-light)' }}>{t('mgc.typing')}</span></>
                  : <>{otherStatus.online && <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--fm-success)', display: 'inline-block', flexShrink: 0 }} />}{otherStatus.label}</>
                }
              </p>
            </div>
          </div>

          {/* Admin: course payment status (3 buttons) */}
          {currentUser?.isAdmin && userCourseReq && (
            <div className="shrink-0 flex flex-wrap items-center gap-2 px-3 sm:px-4 py-2 z-10" style={{ borderBottom: '1px solid var(--fm-border)', background: 'var(--fm-surface-hover-soft)' }}>
              <span className="text-[11px] font-bold truncate max-w-[160px]" style={{ color: 'var(--fm-text-5)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <svg width="11" height="11" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M2 3h6a4 4 0 014 4v14a3 3 0 00-3-3H2z"/><path d="M22 3h-6a4 4 0 00-4 4v14a3 3 0 013-3h7z"/></svg>
                {userCourseReq.course_title}
              </span>
              <span className="text-xs font-bold px-2 py-1 rounded-lg" style={{ border: '1px solid var(--fm-border-strong)', background: 'var(--fm-surface-hover)', color: 'var(--fm-text-4)' }}>
                {Number(reqAmount || 0).toFixed(2)} TND
              </span>
              {[
                { id: 'en_attente', dot: '#f59e0b', label: 'En attente' },
                { id: 'termine',    dot: '#10b981', label: 'Terminé' },
                { id: 'refuse',     dot: '#ef4444', label: 'Refusé' },
              ].map(s => {
                const isActive = userCourseReq.payment_status === s.id;
                return (
                  <button key={s.id} disabled={statusSaving} onClick={() => setPaymentStatus(s.id)}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 20, border: `1px solid ${isActive ? s.dot : 'var(--fm-border)'}`, background: isActive ? s.dot + '20' : 'var(--fm-surface-hover-soft)', color: isActive ? s.dot : 'var(--fm-text-6)', cursor: 'pointer', transition: 'all 0.15s' }}>
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: s.dot, display: 'inline-block', flexShrink: 0 }} />
                    {s.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Admin: show the ONE project referenced in the chat's automatic messages */}
          {currentUser?.isAdmin && (() => {
            const lastProjId = [...messages].reverse().find(m => m.project_id)?.project_id;
            const proj = lastProjId
              ? (userProjects.find(p => p.id === lastProjId) || userProjects[0])
              : userProjects[0];
            if (!proj) return null;
            return (
              <div className="shrink-0 flex flex-wrap items-center gap-2 px-3 sm:px-4 py-2 z-10" style={{ borderBottom: '1px solid var(--fm-border)', background: 'var(--fm-surface-hover-soft)' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 700, color: 'var(--fm-text-5)', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  <svg width="11" height="11" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v2"/></svg>
                  {proj.title}
                </span>
                <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 8, border: '1px solid var(--fm-border-strong)', background: 'var(--fm-surface-hover)', color: 'var(--fm-text-4)' }}>
                  {proj.amount ? `${Number(proj.amount).toFixed(2)} TND` : '— TND'}
                </span>
                {[
                  { id: 'en_attente',     dot: '#f59e0b', label: 'En attente' },
                  { id: 'en_cours',       dot: '#3ec2e8', label: 'En cours' },
                  { id: 'projet_termine', dot: '#7c6cf6', label: 'Terminée' },
                  { id: 'termine',        dot: '#10b981', label: 'Confirmée' },
                ].map(s => {
                  const isActive = proj.payment_status === s.id;
                  return (
                    <button key={s.id} disabled={projSavingId === proj.id} onClick={() => setProjectPaymentStatus(s.id, proj.id)}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 20, border: `1px solid ${isActive ? s.dot : 'var(--fm-border)'}`, background: isActive ? s.dot + '20' : 'var(--fm-surface-hover-soft)', color: isActive ? s.dot : 'var(--fm-text-6)', cursor: 'pointer', opacity: projSavingId === proj.id ? 0.5 : 1, transition: 'all 0.15s' }}>
                      <span style={{ width: 6, height: 6, borderRadius: '50%', background: s.dot, display: 'inline-block', flexShrink: 0 }} />
                      {s.label}
                    </button>
                  );
                })}
              </div>
            );
          })()}

          {/* Messages */}
          <div
            ref={msgsContainerRef}
            onScroll={() => {
              const el = msgsContainerRef.current;
              if (!el) return;
              userScrolledUp.current = (el.scrollHeight - el.scrollTop - el.clientHeight) > 80;
            }}
            className="flex-1 overflow-y-auto overscroll-contain px-3 sm:px-4 pt-12 pb-4 space-y-1"
            style={{ background: 'var(--fm-overlay)' }}
          >
            {groups.map((group, gi) => {
              const isMine    = String(group.sender || '').toLowerCase() === meLc;
              const groupUser = isMine
                ? (currentUser?.isAdmin ? { name: ADMIN_NAME, email: ADMIN_EMAIL, photo: null } : currentUser)
                : resolveUser(group.sender);

              return (
                <div key={gi} className="flex flex-col">
                  {group.showSeparator && (
                    <div style={{ display: 'flex', justifyContent: 'center', margin: '12px 0' }}>
                      <span style={{ padding: '3px 12px', borderRadius: 20, background: 'var(--fm-surface-hover)', border: '1px solid var(--fm-border)', color: 'var(--fm-text-7)', fontSize: 10, fontWeight: 600, letterSpacing: '0.02em' }}>
                        {fmtDateSeparator(group.messages[0].created_at)}
                      </span>
                    </div>
                  )}
                <div className={`flex flex-col gap-0.5 ${isMine ? 'items-end' : 'items-start'} mb-1`}>
                  {group.messages.map((m, mi) => {
                    const isFirst   = mi === 0;
                    const isLast    = mi === group.messages.length - 1;
                    const isEditing = editingId === m.id;
                    const reactions = m.reactions || {};
                    const hasReact  = Object.keys(reactions).some(k => (reactions[k] || []).length > 0);
                    const voiceDur  = parseVoice(m.content); // seconds, or null if not a voice note

                    const bubbleRound = isMine
                      ? `rounded-2xl ${isFirst ? 'rounded-tr-sm' : ''} ${isLast ? 'rounded-br-sm' : ''}`
                      : `rounded-2xl ${isFirst ? 'rounded-tl-sm' : ''} ${isLast ? 'rounded-bl-sm' : ''}`;

                    return (
                      <div key={m.id}
                        className={`flex items-end gap-1 sm:gap-2 w-full ${isMine ? 'justify-end' : 'justify-start'}`}
                      >
                        {/* Avatar slot for received messages */}
                        {!isMine && (
                          <div className="w-7 sm:w-8 shrink-0 self-end mb-0.5">
                            {isLast && (
                              <button
                                onClick={() => goToProfile(group.sender)}
                                style={{ background: 'none', border: 'none', padding: 0, cursor: group.sender !== ADMIN_EMAIL ? 'pointer' : 'default', borderRadius: '50%', display: 'block' }}
                              >
                                <UserAvatar user={groupUser} size="sm" />
                              </button>
                            )}
                          </div>
                        )}

                        {/* Message wrapper */}
                        <div
                          data-msg-wrap
                          className={`relative group max-w-[75%] sm:max-w-[68%]`}
                          onMouseEnter={() => setHoveredMsg(m.id)}
                          onMouseLeave={() => {
                            if (showEmojiFor === m.id || openMenuId === m.id) return;
                            setHoveredMsg(null);
                          }}
                          onClick={e => {
                            // Toggle action bar on tap — only for text messages
                            if (m.attachment_url) return;
                            setShowPicker(false);
                            setOpenMenuId(null);
                            setShowEmojiFor(null);
                            setHoveredMsg(hoveredMsg === m.id ? null : m.id);
                            e.stopPropagation();
                          }}
                        >
                          {/* Hover / tap action bar — text messages only (photos use overlay ⋯) */}
                          <AnimatePresence>
                            {hoveredMsg === m.id && !isEditing && !m.attachment_url && (
                              <motion.div
                                initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                                transition={{ duration: 0.12 }}
                                className={`absolute ${isMine ? 'right-0' : 'left-0'} -top-9 flex items-center gap-0.5 rounded-full shadow-lg px-1.5 py-1 z-30`}
                                style={{ background: 'var(--fm-surface-2)', border: '1px solid var(--fm-border-strong)' }}
                                onClick={e => e.stopPropagation()}
                              >
                                {/* Emoji react */}
                                <button data-emoji-pick
                                  onClick={e => { e.stopPropagation(); setShowEmojiFor(showEmojiFor === m.id ? null : m.id); }}
                                  style={{ width: 32, height: 32, borderRadius: '50%', background: 'transparent', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--fm-text-7)', transition: 'all 0.15s' }}
                                  onMouseEnter={e => { e.currentTarget.style.background='var(--fm-surface-hover)'; e.currentTarget.style.color='var(--fm-warning)'; }}
                                  onMouseLeave={e => { e.currentTarget.style.background='transparent'; e.currentTarget.style.color='var(--fm-text-7)'; }}>
                                  <svg width="15" height="15" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
                                    <circle cx="12" cy="12" r="10"/><path d="M8 13s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/>
                                  </svg>
                                </button>
                                {/* Edit — own messages only */}
                                {isMine && (
                                  <button onClick={e => { e.stopPropagation(); setEditingId(m.id); setEditText(m.content || ''); setEditStagedFile(null); setHoveredMsg(null); }}
                                    className="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center transition-colors">
                                    <svg className="w-4 h-4 text-slate-500 dark:text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                      <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
                                    </svg>
                                  </button>
                                )}
                                {/* Delete — own messages, any age. The backend's DELETE /:id has no
                                    time restriction either (sender ownership is the only check) —
                                    this used to also require < 1h old, which made Delete silently
                                    vanish from the UI for any message past that window even though
                                    deleting it would have worked fine. */}
                                {isMine && (
                                  <button onClick={e => { e.stopPropagation(); deleteMsg(m.id); }}
                                    className="w-8 h-8 rounded-full hover:bg-rose-50 dark:hover:bg-rose-900/20 flex items-center justify-center transition-colors">
                                    <svg className="w-4 h-4 text-rose-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                                    </svg>
                                  </button>
                                )}
                              </motion.div>
                            )}
                          </AnimatePresence>

                          {/* Emoji reaction picker */}
                          <AnimatePresence>
                            {showEmojiFor === m.id && (
                              <motion.div data-emoji-pick
                                initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.85 }}
                                transition={{ type: 'spring', stiffness: 320, damping: 22 }}
                                className={`absolute ${isMine ? 'right-0' : 'left-0'} -top-16 flex items-center gap-0.5 rounded-full shadow-2xl px-2 py-1.5 z-40`}
                                style={{ background: 'var(--fm-surface-2)', border: '1px solid var(--fm-border-strong)', minWidth: 'max-content' }}
                                onClick={e => e.stopPropagation()}
                              >
                                {REACTIONS.map(emoji => (
                                  <button key={emoji} onClick={() => reactMsg(m.id, emoji)}
                                    className={`w-9 h-9 rounded-full flex items-center justify-center text-xl transition-all hover:scale-125 active:scale-110 ${(reactions[emoji] || []).includes(meLc) ? 'bg-indigo-100 dark:bg-indigo-900/40' : ''}`}>
                                    {emoji}
                                  </button>
                                ))}
                              </motion.div>
                            )}
                          </AnimatePresence>

                          {/* Editing mode */}
                          {isEditing ? (
                            <div data-clarity-mask="true" className="flex flex-col gap-2 min-w-[200px]" onClick={e => e.stopPropagation()}>
                              {m.attachment_url && (
                                <div className="relative w-fit">
                                  <img src={editStagedFile?.previewUrl || cldImg(m.attachment_url)} alt="" className="w-28 h-28 object-cover rounded-xl" />
                                  <button onClick={() => editFileRef.current?.click()}
                                    className="absolute bottom-1 right-1 bg-black/65 hover:bg-black/80 text-white text-xs rounded-lg px-2 py-0.5 transition-colors">
                                    Replace
                                  </button>
                                  <input type="file" accept="image/*" ref={editFileRef} className="hidden" onChange={handleEditFileSelect} />
                                </div>
                              )}
                              <input value={editText} onChange={e => setEditText(e.target.value)} autoFocus
                                onKeyDown={e => {
                                  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); saveEdit(); }
                                  if (e.key === 'Escape') { setEditingId(null); setEditText(''); setEditStagedFile(null); }
                                }}
                                className="text-sm px-3 py-2 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white outline-none ring-2 ring-indigo-300 dark:ring-indigo-800 w-full"
                              />
                              <div className="flex items-center gap-3 text-xs px-1">
                                <button onClick={saveEdit} className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline">{t('mgc.save')}</button>
                                <button onClick={() => { setEditingId(null); setEditText(''); setEditStagedFile(null); }} className="text-slate-400 hover:underline">{t('mgc.cancel')}</button>
                              </div>
                            </div>
                          ) : (
                            <>
                              {/* Bubble — data-clarity-mask: private message content must
                                  never reach a session-replay recording. */}
                              <motion.div
                                data-clarity-mask="true"
                                initial={{ opacity: 0, y: 6, scale: 0.97 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                transition={{ duration: 0.18, ease: 'easeOut' }}
                                className={`${bubbleRound} ${m.attachment_url && !m.content ? 'p-1' : 'px-3 sm:px-3.5 py-2 sm:py-2.5'} shadow-sm text-sm`}
                                style={isMine
                                  ? { background: '#7c6cf6', color: '#fff', boxShadow: '0 4px 16px -4px rgba(124,108,246,.55), inset 0 1px 0 rgba(255,255,255,.2)' }
                                  : { background: 'var(--fm-surface-hover)', color: 'var(--fm-text-2)', border: '1px solid var(--fm-border)' }
                                }
                              >
                                {/* Reply preview */}
                                {m.reply_to_id && (
                                  <div className={`mb-2 pl-2.5 border-l-[3px] rounded-lg pr-2 py-1 ${isMine ? 'border-white/40 bg-white/10' : 'border-indigo-400 bg-indigo-50 dark:bg-indigo-900/20'}`}>
                                    <p className={`text-[11px] font-bold mb-0.5 ${isMine ? 'text-white/80' : 'text-indigo-500'}`}>
                                      {shownName(resolveUser(m.reply_sender)?.name, m.reply_sender) || 'Reply'}
                                    </p>
                                    <p className={`text-xs truncate ${isMine ? 'text-white/70' : 'text-slate-500 dark:text-slate-400'}`}>
                                      {parseVoice(m.reply_content) != null ? (
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}><svg width="11" height="11" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4"/></svg>{t('mgc.voice_message')}</span>
                                      ) : m.reply_attachment_url ? (
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}><svg width="11" height="11" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"/><circle cx="12" cy="13" r="4"/></svg>{t('mgc.photo')}</span>
                                      ) : (m.reply_content || '')}
                                    </p>
                                  </div>
                                )}
                                {/* Image */}
                                {m.attachment_url && voiceDur == null && (
                                  <div className="relative w-fit">
                                    <img src={cldImg(m.attachment_url)} alt="Photo"
                                      className={`max-w-[220px] sm:max-w-[260px] w-full object-cover rounded-xl block cursor-zoom-in ${m.content ? 'mb-2' : ''}`}
                                      onClick={e => { e.stopPropagation(); setViewerSrc(m.attachment_url); }}
                                    />
                                    {/* ⋯ overlay — own images only → Reply + Delete */}
                                    {isMine && (
                                      <button data-menu
                                        onClick={e => { e.stopPropagation(); openContextMenu(e, m.id); }}
                                        className="absolute top-2 right-2 w-9 h-9 rounded-full bg-black/60 hover:bg-black/80 active:bg-black/90 flex items-center justify-center text-white shadow-lg transition-colors z-10">
                                        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                                          <circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/>
                                        </svg>
                                      </button>
                                    )}
                                  </div>
                                )}
                                {/* Voice note */}
                                {m.attachment_url && voiceDur != null && (
                                  <div className="relative" onClick={e => e.stopPropagation()}>
                                    <VoiceBubble url={cldVideo(m.attachment_url)} duration={voiceDur} isMine={isMine} />
                                    {/* ⋯ overlay — own voice notes only → Reply + Delete */}
                                    {isMine && (
                                      <button data-menu
                                        onClick={e => { e.stopPropagation(); openContextMenu(e, m.id); }}
                                        className="absolute -top-1 -right-1 w-7 h-7 rounded-full flex items-center justify-center shadow-lg transition-colors z-10"
                                        style={{ background: 'rgba(0,0,0,0.35)', color: '#fff' }}>
                                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                                          <circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/>
                                        </svg>
                                      </button>
                                    )}
                                  </div>
                                )}
                                {/* Text */}
                                {m.content && voiceDur == null && (
                                  m.flagged ? (
                                    <span className="block">
                                      <span className="break-words leading-relaxed whitespace-pre-wrap blur-sm select-none">{m.content}</span>
                                      <span className="block mt-1 text-[11px] font-bold" style={{ color: 'var(--fm-danger)', display: 'flex', alignItems: 'center', gap: 4 }}>
                                        <svg width="10" height="10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></svg>
                                        Pour votre sécurité, la communication hors plateforme est interdite.
                                      </span>
                                    </span>
                                  ) : (
                                    <span className="break-words leading-relaxed whitespace-pre-wrap">{linkify(m.content)}</span>
                                  )
                                )}
                              </motion.div>

                              {/* Time + receipt */}
                              <div className={`flex items-center gap-1 mt-0.5 px-1 ${isMine ? 'justify-end' : 'justify-start'}`}>
                                {/* ⋯ — own text messages only (image/voice already have their own
                                    overlay ⋯). Inline, not absolutely positioned like the hover
                                    action bar above, so it's never clipped off-screen for a message
                                    near the top of the scroll area, and it's always visible — no
                                    hover/tap-to-reveal needed to find Delete. Same viewport-clamped
                                    menu (openContextMenu/menuPos) already used by images and voice
                                    notes, so this is identical for every role: client, freelancer,
                                    admin. */}
                                {isMine && !m.attachment_url && (
                                  <button data-menu
                                    onClick={e => { e.stopPropagation(); openContextMenu(e, m.id); }}
                                    aria-label={t('mgc.more_options')}
                                    className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors"
                                    style={{ color: 'var(--fm-text-7)' }}
                                    onMouseEnter={e => { e.currentTarget.style.background = 'var(--fm-surface-hover)'; e.currentTarget.style.color = 'var(--fm-text-4)'; }}
                                    onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--fm-text-7)'; }}>
                                    <svg width="12" height="12" fill="currentColor" viewBox="0 0 24 24">
                                      <circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/>
                                    </svg>
                                  </button>
                                )}
                                {m.edited_at && <span className="text-[10px] italic" style={{ color: 'var(--fm-text-7)' }}>{t('mgc.edited')}</span>}
                                <span className="text-[10px] tabular-nums" style={{ color: 'var(--fm-text-7)' }}>{fmtTime(m.created_at)}</span>
                                {isMine && isLast && (
                                  m.is_read
                                    ? <svg className="w-4 h-4 shrink-0" style={{ color: 'var(--fm-primary-light)' }} viewBox="0 0 20 10" fill="none"><path d="M1 5l3.5 3.5L12 1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/><path d="M7 5l3.5 3.5L18 1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
                                    : <svg className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--fm-text-7)' }} viewBox="0 0 14 10" fill="none"><path d="M1 5l3.5 3.5L13 1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
                                )}
                              </div>

                              {/* Reaction pills */}
                              {hasReact && (
                                <div className={`flex flex-wrap gap-1 mt-1 ${isMine ? 'justify-end' : 'justify-start'}`}>
                                  {Object.entries(reactions).filter(([, a]) => (a || []).length > 0).map(([emoji, arr]) => {
                                    const mine = arr.includes(meLc);
                                    return (
                                      <button key={emoji}
                                        onClick={e => { e.stopPropagation(); reactMsg(m.id, emoji); }}
                                        className={`flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-xs font-semibold border shadow-sm transition-colors ${
                                          mine
                                            ? 'bg-indigo-100 dark:bg-indigo-900/50 border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300'
                                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                                        }`}>
                                        {emoji} <span>{arr.length}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </>
                          )}
                        </div>

                        {isMine && <div className="w-7 sm:w-8 shrink-0" />}
                      </div>
                    );
                  })}
                </div>
                </div>
              );
            })}

            {/* Typing indicator */}
            {otherTyping && (
              <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                className="flex items-end gap-2">
                <div className="w-7 sm:w-8 shrink-0 self-end mb-0.5">
                  <UserAvatar user={otherUser} size="sm" />
                </div>
                <TypingDots />
              </motion.div>
            )}
            <div ref={endRef} />
          </div>

          {/* Context menu — fixed, clamped to viewport */}
          {openMenuId && (() => {
            const msg       = messages.find(x => x.id === openMenuId);
            if (!msg) return null;
            const isImg     = !!msg.attachment_url;
            const isMineMsg = String(msg.sender_email || '').toLowerCase() === meLc;
            // Own message, any age — the backend's DELETE /:id only ever checks
            // sender ownership, no time limit. This menu is also what serves
            // voice notes (they carry an attachment_url too, same as images),
            // so this one flag covers text, image, and voice message delete.
            const canDelete = isMineMsg;
            return (
              <div data-menu
                className="fixed z-[60] rounded-2xl shadow-2xl overflow-hidden min-w-[180px] py-1"
                style={{ background: 'var(--fm-surface-2)', border: '1px solid var(--fm-border-strong)', top: menuPos.top, ...(menuPos.left !== undefined ? { left: menuPos.left } : { right: menuPos.right }) }}
                onClick={e => e.stopPropagation()}
              >
                {isImg ? (
                  /* ── Image message menu: Reply + Delete only ── */
                  <>
                    <button onClick={() => { setReplyTo(msg); setOpenMenuId(null); setHoveredMsg(null); setTimeout(() => inputRef.current?.focus(), 50); }}
                      className="flex items-center gap-3 w-full px-4 py-3 text-sm transition-colors text-left" style={{ color: 'var(--fm-text-4)' }} onMouseEnter={e=>e.currentTarget.style.background='var(--fm-surface-hover)'} onMouseLeave={e=>e.currentTarget.style.background='transparent'}>
                      <svg className="w-4 h-4 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6"/>
                      </svg>
                      Reply
                    </button>
                    {canDelete && (
                      <button onClick={() => deleteMsg(openMenuId)}
                        className="flex items-center gap-3 w-full px-4 py-3 text-sm transition-colors text-left" style={{ color: 'var(--fm-danger)' }} onMouseEnter={e=>e.currentTarget.style.background='var(--fm-danger-bg)'} onMouseLeave={e=>e.currentTarget.style.background='transparent'}>
                        <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                        </svg>
                        Delete
                      </button>
                    )}
                  </>
                ) : (
                  /* ── Text message menu: Copy · Forward · Delete ── */
                  <>
                    {msg.content && (
                      <button onClick={() => copyMsg(msg.content)}
                        className="flex items-center gap-3 w-full px-4 py-3 text-sm transition-colors text-left" style={{ color: 'var(--fm-text-4)' }} onMouseEnter={e=>e.currentTarget.style.background='var(--fm-surface-hover)'} onMouseLeave={e=>e.currentTarget.style.background='transparent'}>
                        <svg className="w-4 h-4 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/>
                        </svg>
                        Copy text
                      </button>
                    )}
                    <button onClick={() => { setForwardMsg(msg); setFwdSearch(''); setOpenMenuId(null); setHoveredMsg(null); }}
                      className="flex items-center gap-3 w-full px-4 py-3 text-sm transition-colors text-left" style={{ color: 'var(--fm-text-4)' }} onMouseEnter={e=>e.currentTarget.style.background='var(--fm-surface-hover)'} onMouseLeave={e=>e.currentTarget.style.background='transparent'}>
                      <svg className="w-4 h-4 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M13 9l3 3m0 0l-3 3m3-3H8m13 0a9 9 0 11-18 0 9 9 0 0118 0z"/>
                      </svg>
                      Forward
                    </button>
                    {canDelete && (
                      <button onClick={() => deleteMsg(openMenuId)}
                        className="flex items-center gap-3 w-full px-4 py-3 text-sm transition-colors text-left" style={{ color: 'var(--fm-danger)' }} onMouseEnter={e=>e.currentTarget.style.background='var(--fm-danger-bg)'} onMouseLeave={e=>e.currentTarget.style.background='transparent'}>
                        <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                        </svg>
                        Delete
                      </button>
                    )}
                  </>
                )}
              </div>
            );
          })()}

          {/* ── Forward dialog ────────────────────────────────────────────── */}
          {forwardMsg && (
            <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/40 fm-backdrop-blur-in"
              onClick={() => { setForwardMsg(null); setFwdSearch(''); }}>
              <div className="w-full sm:w-96 rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden max-h-[80vh] flex flex-col"
                style={{ background: 'var(--fm-surface-2)', border: '1px solid var(--fm-border)' }}
                onClick={e => e.stopPropagation()}>
                {/* Header */}
                <div className="flex items-center justify-between px-4 py-3 shrink-0" style={{ borderBottom: '1px solid var(--fm-border)' }}>
                  <span className="font-semibold text-sm" style={{ color: 'var(--fm-text-1)' }}>{t('mgc.forward_message')}</span>
                  <button onClick={() => { setForwardMsg(null); setFwdSearch(''); }}
                    className="w-7 h-7 rounded-full flex items-center justify-center" style={{ color: 'var(--fm-text-6)' }}>
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12"/>
                    </svg>
                  </button>
                </div>
                {/* Preview of what's being forwarded */}
                <div className="px-4 py-2.5 shrink-0" style={{ background: 'var(--fm-surface-hover-soft)', borderBottom: '1px solid var(--fm-border)' }}>
                  {forwardMsg.attachment_url && parseVoice(forwardMsg.content) == null && (
                    <img src={cldImg(forwardMsg.attachment_url)} alt="" className="w-12 h-12 object-cover rounded-lg mb-1"/>
                  )}
                  {parseVoice(forwardMsg.content) != null ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <svg width="12" height="12" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4"/></svg>
                      {t('mgc.voice_message')}
                    </p>
                  ) : forwardMsg.content && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{forwardMsg.content}</p>
                  )}
                </div>
                {/* Search */}
                <div className="px-4 py-2 shrink-0" style={{ borderBottom: '1px solid var(--fm-border)' }}>
                  <input autoFocus value={fwdSearch} onChange={e => setFwdSearch(e.target.value)}
                    placeholder={t('mgc.search_by_name')}
                    className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                    style={{ background: 'var(--fm-surface-2)', border: '1px solid var(--fm-border)', color: 'var(--fm-text-2)' }}/>
                </div>
                {/* Recipients list */}
                <div className="overflow-y-auto flex-1">
                  {(() => {
                    const q = fwdSearch.trim().toLowerCase();
                    // Build unified list: conversations first, then allUsers not already in convs
                    const convEmails = new Set(conversations.map(c => String(c.other_email || '').toLowerCase()));
                    const convItems = conversations.map(c => ({
                      email: c.other_email,
                      name: c.user_name || c.other_email,
                      photo: c.user_photo,
                    }));
                    const extraUsers = (allUsers || []).filter(u => u?.email && !convEmails.has(u.email.toLowerCase()) && u.email.toLowerCase() !== meLc).map(u => ({
                      email: u.email,
                      name: u.name || u.email,
                      photo: u.photo,
                    }));
                    const all = [...convItems, ...extraUsers].filter(u =>
                      !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
                    );
                    if (all.length === 0) return (
                      <p className="text-center text-sm text-slate-400 py-8">{t('msg.no_results')}</p>
                    );
                    return all.map(u => (
                      <button key={u.email} onClick={() => forwardTo(u.email)}
                        className="flex items-center gap-3 w-full px-4 py-3 transition-colors text-left"
                        onMouseEnter={e=>e.currentTarget.style.background='var(--fm-surface-hover)'}
                        onMouseLeave={e=>e.currentTarget.style.background='transparent'}>
                        {u.photo
                          ? <img src={cldImg(u.photo)} alt="" className="w-10 h-10 rounded-full object-cover shrink-0"/>
                          : <div className="w-10 h-10 rounded-full flex items-center justify-center text-white text-sm font-bold shrink-0"
                              style={{ background: `hsl(${[...u.email].reduce((a,c)=>a+c.charCodeAt(0),0)%360},55%,50%)` }}>
                              {u.name[0]?.toUpperCase()}
                            </div>
                        }
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate" style={{ color: 'var(--fm-text-1)' }}>{shownName(u.name)}</p>
                          <p className="text-xs truncate" style={{ color: 'var(--fm-text-6)' }}>{shownEmail(u.email, '')}</p>
                        </div>
                        <svg className="w-4 h-4 ml-auto shrink-0" style={{ color: 'var(--fm-primary-light)' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M13 9l3 3m0 0l-3 3m3-3H8m13 0a9 9 0 11-18 0 9 9 0 0118 0z"/>
                        </svg>
                      </button>
                    ));
                  })()}
                </div>
              </div>
            </div>
          )}

          {/* Input area */}
          <div className="shrink-0" style={{ borderTop: '1px solid var(--fm-surface-hover)', background: 'var(--fm-bg-3)' }}>

            {/* Reply banner */}
            {replyTo && (
              <div className="flex items-center gap-2 px-3 sm:px-4 pt-2.5 pb-0">
                <div style={{ flex: 1, paddingLeft: 10, borderLeft: '3px solid var(--fm-primary-light)', background: 'var(--fm-primary-soft)', paddingRight: 10, paddingTop: 6, paddingBottom: 6, borderRadius: 8, minWidth: 0 }}>
                  <p style={{ fontSize: 11, fontWeight: 700, color: 'var(--fm-primary-light)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {shownName(resolveUser(replyTo.sender_email)?.name, replyTo.sender_email)}
                  </p>
                  <p style={{ fontSize: 11, color: 'var(--fm-text-6)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {parseVoice(replyTo.content) != null ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}><svg width="11" height="11" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4"/></svg>{t('mgc.voice_message')}</span>
                    ) : replyTo.attachment_url && !replyTo.content ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}><svg width="11" height="11" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"/><circle cx="12" cy="13" r="4"/></svg>{t('mgc.photo')}</span>
                    ) : replyTo.content}
                  </p>
                </div>
                <button onClick={() => setReplyTo(null)}
                  style={{ width: 28, height: 28, borderRadius: '50%', background: 'transparent', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--fm-text-7)', cursor: 'pointer', flexShrink: 0 }}
                  onMouseEnter={e => e.currentTarget.style.background='var(--fm-surface-hover)'}
                  onMouseLeave={e => e.currentTarget.style.background='transparent'}>
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12"/>
                  </svg>
                </button>
              </div>
            )}

            {/* Mic error banner */}
            {micError && (
              <div className="flex items-center justify-between gap-2 px-3 sm:px-4 pt-2.5 pb-0">
                <p className="flex-1 text-xs font-bold px-3 py-1.5 rounded-lg" style={{ color: 'var(--fm-danger)', background: 'var(--fm-danger-bg)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <svg width="12" height="12" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
                  {micError}
                </p>
                <button onClick={() => setMicError('')}
                  className="w-7 h-7 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-400 transition-colors shrink-0">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12"/>
                  </svg>
                </button>
              </div>
            )}

            {/* Staged image preview */}
            {stagedFile && !recording && (
              <div className="flex items-center gap-2 px-3 sm:px-4 pt-2.5 pb-0">
                <div className="relative">
                  <img src={stagedFile.previewUrl} alt="" className="w-14 h-14 sm:w-16 sm:h-16 object-cover rounded-xl ring-2 ring-indigo-300" />
                  <button onClick={() => setStagedFile(null)}
                    className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-slate-700 hover:bg-slate-900 text-white flex items-center justify-center text-[11px] font-bold transition-colors shadow">
                    ×
                  </button>
                </div>
                {uploading && (
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <svg className="w-4 h-4 animate-spin text-indigo-500" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                    </svg>
                    Uploading…
                  </div>
                )}
              </div>
            )}

            {/* Recording bar — replaces the whole compose row while recording */}
            {recording ? (
              <div className="flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-2.5">
                <button onClick={cancelRecording} title={t('mgc.cancel')}
                  className="w-9 h-9 shrink-0 rounded-xl flex items-center justify-center transition-colors"
                  style={{ color: 'var(--fm-danger)', background: 'var(--fm-danger-bg)', border: '1px solid transparent' }}
                  onMouseEnter={e => { e.currentTarget.style.background = 'rgba(248,113,113,0.22)'; }}
                  onMouseLeave={e => { e.currentTarget.style.background = 'var(--fm-danger-bg)'; }}>
                  <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                  </svg>
                </button>

                <motion.span
                  animate={{ opacity: [1, 0.3, 1] }} transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
                  style={{ width: 9, height: 9, borderRadius: '50%', background: 'var(--fm-danger)', flexShrink: 0 }}
                />
                <span className="text-sm font-semibold tabular-nums" style={{ color: 'var(--fm-text-2)', minWidth: 36 }}>
                  {fmtVoiceTime(recordingSecs)}
                </span>

                <div className="flex-1 flex items-center justify-center gap-[3px]" style={{ height: 24 }}>
                  {Array.from({ length: 20 }).map((_, i) => (
                    <motion.span key={i}
                      animate={{ scaleY: [0.3, 1, 0.3] }}
                      transition={{ duration: 0.7 + (i % 5) * 0.1, repeat: Infinity, ease: 'easeInOut', delay: i * 0.05 }}
                      style={{ width: 3, height: 16, borderRadius: 2, background: 'var(--fm-primary-light)', display: 'inline-block' }}
                    />
                  ))}
                </div>

                <button onClick={stopAndSendRecording} title={t('mgc.send')}
                  className="w-9 h-9 shrink-0 rounded-xl flex items-center justify-center transition-all"
                  style={{ background: '#7c6cf6', color: '#fff', boxShadow: '0 4px 16px -4px rgba(124,108,246,.7)' }}
                  onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.06)'; }}
                  onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}>
                  <svg width="15" height="15" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                </button>
              </div>
            ) : (
            /* Input row */
            <div className="flex items-end gap-1.5 sm:gap-2 px-2 sm:px-3 py-2 sm:py-2.5">
              {/* Single attach button */}
              <div data-attach style={{ position:'relative' }}>
                <button onClick={() => setShowAttachMenu(v => !v)}
                  className="w-9 h-9 shrink-0 rounded-xl flex items-center justify-center transition-all mb-0.5"
                  style={{ color: showAttachMenu ? 'var(--fm-primary-light)' : 'var(--fm-text-7)', background: showAttachMenu ? 'var(--fm-primary-soft)' : 'var(--fm-surface-hover-soft)', border: showAttachMenu ? '1px solid var(--fm-primary-border)' : '1px solid var(--fm-border)' }}
                  onMouseEnter={e => { if (!showAttachMenu) { e.currentTarget.style.color='var(--fm-primary-light)'; e.currentTarget.style.borderColor='var(--fm-primary-border)'; e.currentTarget.style.background='var(--fm-primary-soft)'; }}}
                  onMouseLeave={e => { if (!showAttachMenu) { e.currentTarget.style.color='var(--fm-text-7)'; e.currentTarget.style.borderColor='var(--fm-border)'; e.currentTarget.style.background='var(--fm-surface-hover-soft)'; }}}>
                  <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48"/>
                  </svg>
                </button>
                {showAttachMenu && (
                  <div style={{ position:'absolute', bottom:'calc(100% + 8px)', left:0, background:'var(--fm-surface)', border:'1px solid var(--fm-border)', borderRadius:14, padding:'6px', display:'flex', flexDirection:'column', gap:4, minWidth:190, boxShadow:'0 8px 32px var(--fm-shadow)', zIndex:50 }}>
                    <button
                      onClick={() => { setShowAttachMenu(false); fileRef.current?.click(); }}
                      style={{ display:'flex', alignItems:'center', gap:10, padding:'9px 12px', borderRadius:10, background:'none', border:'none', color:'var(--fm-text-4)', fontSize:13, fontWeight:600, cursor:'pointer', transition:'background .15s', textAlign:'left', width:'100%' }}
                      onMouseEnter={e=>e.currentTarget.style.background='var(--fm-surface-hover)'}
                      onMouseLeave={e=>e.currentTarget.style.background='none'}>
                      <svg width="15" height="15" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" style={{ color:'var(--fm-primary-light)', flexShrink:0 }}>
                        <rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>
                      </svg>
                      Choisir depuis la galerie
                    </button>
                    <button
                      onClick={() => { setShowAttachMenu(false); const c = document.createElement('input'); c.type='file'; c.accept='image/*'; c.capture='environment'; c.onchange=handleFileSelect; c.click(); }}
                      style={{ display:'flex', alignItems:'center', gap:10, padding:'9px 12px', borderRadius:10, background:'none', border:'none', color:'var(--fm-text-4)', fontSize:13, fontWeight:600, cursor:'pointer', transition:'background .15s', textAlign:'left', width:'100%' }}
                      onMouseEnter={e=>e.currentTarget.style.background='var(--fm-surface-hover)'}
                      onMouseLeave={e=>e.currentTarget.style.background='none'}>
                      <svg width="15" height="15" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" style={{ color:'var(--fm-cyan)', flexShrink:0 }}>
                        <path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"/><circle cx="12" cy="13" r="4"/>
                      </svg>
                      Prendre une photo
                    </button>
                  </div>
                )}
              </div>
              <input type="file" accept="image/*" ref={fileRef} className="hidden" onChange={e => { setShowAttachMenu(false); handleFileSelect(e); }} />

              {/* Textarea */}
              <textarea ref={inputRef} value={newMsg} onChange={handleInputChange} rows={1}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMsg(); } }}
                placeholder={t('mgc.write_message')} aria-label={t('mgc.write_message')}
                className="flex-1 rounded-2xl px-3.5 sm:px-4 py-2.5 text-sm outline-none resize-none overflow-y-auto leading-relaxed transition-all"
                style={{ minHeight: 40, maxHeight: 100, background: 'var(--fm-surface-hover-soft)', border: '1px solid var(--fm-border)', color: 'var(--fm-text-2)' }}
                onFocus={e => { e.target.style.borderColor='var(--fm-primary-soft-strong)'; e.target.style.background='var(--fm-primary-soft)'; e.target.style.boxShadow='0 0 0 3px var(--fm-primary-soft)'; }}
                onBlur={e => { e.target.style.borderColor='var(--fm-border)'; e.target.style.background='var(--fm-surface-hover-soft)'; e.target.style.boxShadow='none'; }}
              />

              {/* Send — or, when there's nothing typed/staged yet, a mic button to record a voice note instead */}
              {(newMsg.trim() || stagedFile || uploading) ? (
                <button type="button" onClick={sendMsg} disabled={uploading || (!newMsg.trim() && !stagedFile)} aria-label={t('mgc.send')}
                  className="w-9 h-9 shrink-0 rounded-xl flex items-center justify-center mb-0.5 transition-all"
                  style={{ background: '#7c6cf6', color: '#fff', boxShadow: '0 4px 16px -4px rgba(124,108,246,.7)', transform: 'scale(1)' }}
                  onMouseEnter={e => { e.currentTarget.style.transform='scale(1.06)'; e.currentTarget.style.boxShadow='0 6px 20px -4px rgba(124,108,246,.8)'; }}
                  onMouseLeave={e => { e.currentTarget.style.transform='scale(1)'; e.currentTarget.style.boxShadow='0 4px 16px -4px rgba(124,108,246,.7)'; }}
                >
                  {uploading
                    ? <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>
                    : <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg>
                  }
                </button>
              ) : (
                <button onClick={startRecording} title={t('mgc.record_voice')}
                  className="w-9 h-9 shrink-0 rounded-xl flex items-center justify-center mb-0.5 transition-all"
                  style={{ color: 'var(--fm-text-7)', background: 'var(--fm-surface-hover-soft)', border: '1px solid var(--fm-border)' }}
                  onMouseEnter={e => { e.currentTarget.style.color='var(--fm-primary-light)'; e.currentTarget.style.borderColor='var(--fm-primary-border)'; e.currentTarget.style.background='var(--fm-primary-soft)'; }}
                  onMouseLeave={e => { e.currentTarget.style.color='var(--fm-text-7)'; e.currentTarget.style.borderColor='var(--fm-border)'; e.currentTarget.style.background='var(--fm-surface-hover-soft)'; }}
                >
                  <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4"/>
                  </svg>
                </button>
              )}
            </div>
            )}
          </div>
        </div>
      )}

      {/* Full-screen image viewer */}
      <AnimatePresence>
        {viewerSrc && <ImageViewer src={viewerSrc} onClose={() => setViewerSrc(null)} />}
      </AnimatePresence>
    </div>
  );
}
