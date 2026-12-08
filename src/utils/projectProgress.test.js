import { projectProgress, clientActionFor } from './projectProgress';

const open = { id: 1, status: 'open', freelancer_email: null };
const hired = { id: 1, status: 'in_progress', freelancer_email: 'f@x.tn' };
const states = r => r.steps.map(s => s.state);

describe('projectProgress', () => {
  test('a new project with no proposal is waiting on the applications step', () => {
    const r = projectProgress({ project: open, proposals: [], payments: [] });
    expect(r.stage).toBe('waiting');
    expect(states(r)).toEqual(['done', 'current', 'todo', 'todo', 'todo']);
    expect(clientActionFor(r.stage)).toBeNull();
  });

  test('a pending proposal puts the decision on the client', () => {
    const r = projectProgress({ project: open, proposals: [{ status: 'pending' }, { status: 'pending' }] });
    expect(r.stage).toBe('review');
    expect(r.pendingProposals).toBe(2);
    expect(clientActionFor(r.stage)).toBe('review');
  });

  test('a proposal with no status field counts as pending (older rows)', () => {
    expect(projectProgress({ project: open, proposals: [{}] }).pendingProposals).toBe(1);
  });

  test('rejected-only proposals leave the client waiting, not reviewing', () => {
    expect(projectProgress({ project: open, proposals: [{ status: 'rejected' }] }).stage).toBe('waiting');
  });

  test('a chosen freelancer with no payment proof asks the client to pay', () => {
    const r = projectProgress({ project: hired, proposals: [{ status: 'accepted' }], payments: [] });
    expect(r.stage).toBe('pay');
    expect(states(r)).toEqual(['done', 'done', 'done', 'current', 'todo']);
    expect(clientActionFor(r.stage)).toBe('pay');
  });

  test('hired is detected from an accepted proposal even if freelancer_email is missing', () => {
    expect(projectProgress({ project: { status: 'open' }, proposals: [{ status: 'accepted' }] }).stage).toBe('pay');
  });

  test('a proof waiting for the team is the team\'s turn, not the client\'s', () => {
    const r = projectProgress({ project: hired, payments: [{ status: 'pending' }] });
    expect(r.stage).toBe('pay_pending');
    expect(clientActionFor(r.stage)).toBeNull();
  });

  test('a refused proof asks for a new one', () => {
    const r = projectProgress({ project: hired, payments: [{ status: 'rejected' }] });
    expect(r.stage).toBe('pay_rejected');
    expect(clientActionFor(r.stage)).toBe('pay_rejected');
  });

  test('an older refusal never hides a newer pending proof or an approval', () => {
    // API order is newest first
    expect(projectProgress({ project: hired, payments: [{ status: 'pending' }, { status: 'rejected' }] }).stage).toBe('pay_pending');
    expect(projectProgress({ project: hired, payments: [{ status: 'approved' }, { status: 'rejected' }] }).stage).toBe('running');
  });

  test('a verified payment means the freelancer can work; the last step is still ahead', () => {
    const r = projectProgress({ project: hired, payments: [{ status: 'approved' }] });
    expect(r.stage).toBe('running');
    expect(states(r)).toEqual(['done', 'done', 'done', 'done', 'current']);
    expect(clientActionFor(r.stage)).toBeNull();
  });

  test('a completed project has no rail and claims nothing about its payment', () => {
    const r = projectProgress({ project: { status: 'completed', freelancer_email: 'f@x.tn' }, payments: [] });
    expect(r.stage).toBe('completed');
    expect(r.steps).toBeNull();
  });

  test('missing or malformed input does not throw', () => {
    expect(projectProgress().stage).toBe('waiting');
    expect(projectProgress({ project: open, proposals: null, payments: 'x' }).stage).toBe('waiting');
  });
});
