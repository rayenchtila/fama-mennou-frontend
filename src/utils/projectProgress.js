// Where a client's project stands, derived ONLY from fields the API already returns:
//   project.status          open | in_progress | completed   (accepting a proposal sets in_progress; the admin sets completed)
//   project.freelancer_email set when a proposal is accepted
//   proposals[].status       pending | accepted | rejected
//   payments[].status        pending | approved | rejected    (project_payments, newest first; the admin approves/rejects)
//
// Stages
//   waiting       published, no proposal waiting for a decision
//   review        at least one proposal waits for the client's decision
//   pay           a freelancer is chosen, no payment proof sent yet
//   pay_pending   proof sent, the team has not reviewed it yet
//   pay_rejected  the team refused the last proof (and none is approved or waiting)
//   running       a payment is verified; the freelancer can work
//   completed     the admin closed the project
//
// A completed project has no rail: nothing in the data says whether its payment was verified
// (older projects pre-date the payment step), so the screen shows it as finished and claims no more.

export const STEP_KEYS = ['published', 'applications', 'hired', 'paid', 'done'];

// Index of the step the client is "on" for each stage; steps before it are done, steps after are to do.
const POSITION = { waiting: 1, review: 1, pay: 3, pay_pending: 3, pay_rejected: 3, running: 4 };

export function projectProgress({ project, proposals = [], payments = [] } = {}) {
  const props = Array.isArray(proposals) ? proposals : [];
  const pays = Array.isArray(payments) ? payments : [];
  const pendingProposals = props.filter(p => !p.status || p.status === 'pending').length;

  if (project?.status === 'completed') {
    return { stage: 'completed', steps: null, pendingProposals, position: null };
  }

  const hired = !!project?.freelancer_email || props.some(p => p.status === 'accepted');
  let stage;
  if (hired) {
    if (pays.some(p => p.status === 'approved')) stage = 'running';
    else if (pays.some(p => p.status === 'pending')) stage = 'pay_pending';
    else if (pays[0]?.status === 'rejected') stage = 'pay_rejected';
    else stage = 'pay';
  } else {
    stage = pendingProposals > 0 ? 'review' : 'waiting';
  }

  const position = POSITION[stage];
  const steps = STEP_KEYS.map((key, i) => ({ key, state: i < position ? 'done' : i === position ? 'current' : 'todo' }));
  return { stage, steps, pendingProposals, position };
}

// What the client has to do right now (null when it is the team's or a freelancer's turn).
export function clientActionFor(stage) {
  if (stage === 'review') return 'review';
  if (stage === 'pay' || stage === 'pay_rejected') return stage;
  return null;
}
