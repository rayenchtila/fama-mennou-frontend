import { useEffect, useState } from 'react';
import { isHiddenEmail } from '../utils/memberId';

const API = process.env.REACT_APP_API_URL || 'https://api.famamennou.tn/api';

// A link may name a member by their address (links shared before addresses were hidden) or by their hidden
// identifier. This gives the form the rest of the app uses for that member — the person's own address when it is
// the signed-in person — and `publicId`, the only form that belongs in the address bar.
// With `eager`, a hidden identifier is used at once instead of waiting for the server.
// `id` is null while the answer is on its way; if the server cannot answer, the link is used as it is.
export default function useMemberId(raw, userEmail, { eager = false } = {}) {
  const known = !raw || String(raw).toLowerCase() === 'admin@famamennou.com';
  const [state, setState] = useState({ key: null, id: null, publicId: null });
  const key = `${raw}|${userEmail || ''}`;

  useEffect(() => {
    if (known) return undefined;
    let live = true;
    fetch(`${API}/users/resolve/${encodeURIComponent(raw)}`)
      .then(r => (r.ok ? r.json() : null))
      .catch(() => null)
      .then(d => {
        if (live) setState({ key, id: d?.email || raw, publicId: isHiddenEmail(d?.public_id) ? d.public_id : null });
      });
    return () => { live = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  if (known) return { id: raw || null, publicId: null };
  return state.key === key ? { id: state.id, publicId: state.publicId } : { id: eager && isHiddenEmail(raw) ? raw : null, publicId: null };
}
