// Where an assigned mission stands, from the FREELANCER's side. It reads the same real fields as the client's view
// (utils/projectProgress.js) and answers the freelancer's own question: "can I start working yet?"
//
//   pay           the client has not sent a payment proof yet
//   pay_pending   the client's proof is waiting for the team to check it
//   pay_rejected  the team refused the client's last proof (the client must send a new one)
//   running       the client's payment is verified — the freelancer can work
//   completed     the admin closed the project (no rail: nothing in the data says the payment was verified for old ones)
//
// Whether a completed mission has been PAID OUT is a separate fact (a wallet transaction "PROJ-<id>"), see payoutFor().
import { projectProgress } from './projectProgress';

export const MISSION_STEPS = ['applied', 'accepted', 'paid', 'done'];

// `project` comes from GET /projects/assigned/:email, `payments` from GET /project-payments/project/:id (newest first).
export function missionProgress({ project, payments = [] } = {}) {
  // An assigned project always has its freelancer; projectProgress reads that as "hired".
  const base = projectProgress({ project: { ...project, freelancer_email: project?.freelancer_email || 'assigned' }, proposals: [], payments });
  if (base.stage === 'completed') return { stage: 'completed', steps: null };
  const position = base.stage === 'running' ? 3 : 2;      // "client's payment verified" is the current step until it is verified, then "completed"
  return {
    stage: base.stage,
    steps: MISSION_STEPS.map((key, i) => ({ key, state: i < position ? 'done' : i === position ? 'current' : 'todo' })),
  };
}

export const canStartWork = stage => stage === 'running';

// The money actually credited to the freelancer's balance for a project, taken from the wallet's transaction list
// (the API names that row PROJ-<project id> and already deducts the 6 % commission). null when none exists.
export function payoutFor(projectId, transactions = []) {
  const row = (Array.isArray(transactions) ? transactions : []).find(t => t.direction === 'incoming' && t.order_id === `PROJ-${projectId}`);
  const n = row ? Number(row.amount) : NaN;
  return Number.isFinite(n) ? n : null;
}
