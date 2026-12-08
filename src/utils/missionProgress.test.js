import { missionProgress, canStartWork, payoutFor } from './missionProgress';

const assigned = { id: 7, status: 'in_progress', freelancer_email: 'f@x.tn' };
const states = r => r.steps.map(s => s.state);

describe('missionProgress (the freelancer\'s view)', () => {
  test('no payment proof yet: waiting for the client, "payment verified" is the current step', () => {
    const r = missionProgress({ project: assigned, payments: [] });
    expect(r.stage).toBe('pay');
    expect(states(r)).toEqual(['done', 'done', 'current', 'todo']);
    expect(canStartWork(r.stage)).toBe(false);
  });

  test('a proof waiting for the team is not yet permission to work', () => {
    const r = missionProgress({ project: assigned, payments: [{ status: 'pending' }] });
    expect(r.stage).toBe('pay_pending');
    expect(canStartWork(r.stage)).toBe(false);
  });

  test('a refused proof is shown as such', () => {
    expect(missionProgress({ project: assigned, payments: [{ status: 'rejected' }] }).stage).toBe('pay_rejected');
  });

  test('a verified payment means the freelancer can work; "completed" is the step ahead', () => {
    const r = missionProgress({ project: assigned, payments: [{ status: 'approved' }] });
    expect(r.stage).toBe('running');
    expect(states(r)).toEqual(['done', 'done', 'done', 'current']);
    expect(canStartWork(r.stage)).toBe(true);
  });

  test('an older refusal never hides a newer pending proof or an approval', () => {
    expect(missionProgress({ project: assigned, payments: [{ status: 'pending' }, { status: 'rejected' }] }).stage).toBe('pay_pending');
    expect(missionProgress({ project: assigned, payments: [{ status: 'approved' }, { status: 'rejected' }] }).stage).toBe('running');
  });

  test('a completed mission has no rail', () => {
    expect(missionProgress({ project: { ...assigned, status: 'completed' }, payments: [] })).toEqual({ stage: 'completed', steps: null });
  });

  test('an assigned project is always treated as hired, even if the row lacks the e-mail', () => {
    expect(missionProgress({ project: { id: 1, status: 'in_progress' }, payments: [] }).stage).toBe('pay');
  });

  test('missing input does not throw', () => {
    expect(missionProgress().stage).toBe('pay');
    expect(missionProgress({ project: assigned, payments: null }).stage).toBe('pay');
  });
});

describe('payoutFor', () => {
  const txs = [
    { id: 1, order_id: 'PROJ-7', direction: 'incoming', amount: '470.00' },
    { id: 2, order_id: 'PROJ-8', direction: 'outgoing', amount: '300.00' },
    { id: 3, order_id: 'COURSE-CP-5', direction: 'incoming', amount: '10.00' },
  ];
  test('finds the credited amount for that project (net of commission, as the API returns it)', () => {
    expect(payoutFor(7, txs)).toBe(470);
  });
  test('ignores money the person PAID, other projects and course sales', () => {
    expect(payoutFor(8, txs)).toBeNull();
    expect(payoutFor(9, txs)).toBeNull();
  });
  test('null for nothing or for junk', () => {
    expect(payoutFor(7, [])).toBeNull();
    expect(payoutFor(7, null)).toBeNull();
    expect(payoutFor(7, [{ order_id: 'PROJ-7', direction: 'incoming', amount: 'x' }])).toBeNull();
  });
});
