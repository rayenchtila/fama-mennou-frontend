import { useEffect, useState } from 'react';

// A person's photo, or their initial when there is none — or when the photo will not load (a broken or removed upload
// used to leave an empty tile). The photo is decorative: the name is always written next to it.
export default function Avatar({ src, initial, className = '' }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [src]);
  return (
    <div className={className}>
      {src && !failed ? <img src={src} alt="" className="h-full w-full object-cover" onError={() => setFailed(true)} /> : initial}
    </div>
  );
}
