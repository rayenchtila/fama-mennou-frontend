// The server no longer sends other members' e-mail addresses: it sends an identifier that has the shape of one
// ("m_k3v7…@membre.invalid"). Screens keep using it to open a profile or a chat, but must never print it.
const HIDDEN = /^m_[a-z2-7]+@membre\.invalid$/i;

export const isHiddenEmail = email => HIDDEN.test(String(email || ''));

// What to print for someone who has no name: the start of the address when we really have it (oneself, the admin's
// view), otherwise `fallback`.
export const emailName = (email, fallback = 'Membre') =>
  !email || isHiddenEmail(email) ? fallback : String(email).split('@')[0];

// The whole address when there is a real one to show, otherwise `fallback`.
export const shownEmail = (email, fallback = 'Membre') => (!email || isHiddenEmail(email) ? fallback : email);
