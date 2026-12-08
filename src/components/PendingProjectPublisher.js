import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { toast } from './Toast';
import { publishDraft, publishRequested, cancelPublish } from '../utils/projectDraft';

const API = process.env.REACT_APP_API_URL || 'https://famamennou-server.onrender.com/api';

// Renders nothing. A visitor who filled in the home page's "Add your project" form and pressed Publish signed out is asked to
// sign in or up with Google; the moment they are in as a client, this sends their saved draft — and only then. Anyone else who
// signs in (a freelancer, say) is told why nothing was published, and the draft is kept either way unless the server accepts it.
export default function PendingProjectPublisher() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const running = useRef(false);

  useEffect(() => {
    if (!user || running.current || !publishRequested()) return;
    if (user.role !== 'client') {
      cancelPublish();
      toast.error(t('home.add.clients_only'));
      return;
    }
    running.current = true;
    publishDraft(API).then(r => {
      if (r.ok) {
        toast.success(t('home.add.published'));
        navigate(`/projects?project=${r.project.id}`);
      } else {
        toast.error(t(`home.add.err_${r.reason}`));
      }
    }).finally(() => { running.current = false; });
  // The user object changes whenever the profile does; the intent in sessionStorage is what decides, and it is spent on first use.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  return null;
}
