import { useReveal } from './Approach';

// Same grouping the rest of the app already uses for counts (1 234).
const nf = new Intl.NumberFormat('fr-TN');

/**
 * A live figure. When it is first seen its digits rise into place one after the other — it does not
 * count up (a counting number says "this is being calculated"; these are simply there). When the
 * figure changes later (a freelancer got verified, an account was removed) only the digits that
 * changed rise again. The DOM text is always the real number, so screen readers, copy-paste and
 * tests read "128", not a column of digits. While the value is unknown it shows `fallback`.
 */
export default function Tally({ value, fallback = '…', className = '' }) {
  const known = value != null && !Number.isNaN(Number(value));
  const ref = useReveal(known);
  if (!known) return <span className={className}>{fallback}</span>;
  const chars = [...nf.format(Number(value))];
  return (
    <span ref={ref} className={`fm-tally ${className}`.trim()}>
      {chars.map((ch, i) => (
        // the key holds the character: a changed digit is a new element, so only it plays again
        <span key={`${i}:${ch}`} className="fm-ch" style={{ '--i': i }}>{ch}</span>
      ))}
    </span>
  );
}
