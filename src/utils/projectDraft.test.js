import {
  EMPTY_DRAFT, loadDraft, saveDraft, clearDraft, validateDraft, projectPayload,
  requestPublish, cancelPublish, publishRequested, publishDraft,
} from './projectDraft';

const GOOD = { title: '  Site vitrine  ', description: 'Deux pages, FR et AR.', budget: '450.4', experience: '3-5 ans', period: 'De 1 à 2 semaines' };

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
afterEach(() => { delete global.fetch; });

describe('the draft', () => {
  test('starts empty, keeps what was typed, and is erased once everything is blank again', () => {
    expect(loadDraft()).toEqual(EMPTY_DRAFT);
    saveDraft(GOOD);
    expect(loadDraft()).toEqual(GOOD);
    saveDraft({ ...EMPTY_DRAFT });
    expect(localStorage.getItem('fm_project_draft')).toBeNull();
  });

  test('ignores a damaged or foreign value instead of crashing', () => {
    localStorage.setItem('fm_project_draft', '{not json');
    expect(loadDraft()).toEqual(EMPTY_DRAFT);
    localStorage.setItem('fm_project_draft', JSON.stringify({ title: 5, description: ['x'], budget: '10', evil: 'x' }));
    expect(loadDraft()).toEqual({ ...EMPTY_DRAFT, budget: '10' });
  });

  test('clearDraft forgets it', () => {
    saveDraft(GOOD); clearDraft();
    expect(loadDraft()).toEqual(EMPTY_DRAFT);
  });
});

describe('validation and payload', () => {
  test('title, description, a budget above zero, the experience level and the period are all required', () => {
    expect(validateDraft(EMPTY_DRAFT)).toEqual({ title: 'required', description: 'required', budget: 'required', experience: 'required', period: 'required' });
    expect(validateDraft(GOOD)).toEqual({});
    expect(validateDraft({ ...GOOD, experience: '' })).toEqual({ experience: 'required' });
    expect(validateDraft({ ...GOOD, period: '' })).toEqual({ period: 'required' });
    expect(validateDraft({ ...GOOD, experience: '   ', period: '  ' })).toEqual({ experience: 'required', period: 'required' });
    expect(validateDraft({ ...GOOD, budget: '0' }).budget).toBe('required');
    expect(validateDraft({ ...GOOD, budget: '-5' }).budget).toBe('required');
    expect(validateDraft({ ...GOOD, budget: 'abc' }).budget).toBe('required');
    expect(validateDraft({ ...GOOD, title: '   ' }).title).toBe('required');
  });

  test('the body is the one the project dialog sends: trimmed text, whole-number budget as text', () => {
    expect(projectPayload(GOOD)).toEqual({
      title: 'Site vitrine', description: 'Deux pages, FR et AR.', budget: '450', experience: '3-5 ans', period: 'De 1 à 2 semaines', keywords: '',
    });
    expect(projectPayload({ ...GOOD, title: 'x'.repeat(500) }).title).toHaveLength(200);
  });
});

describe('the intent to publish', () => {
  test('is set by a visitor pressing Publish, expires, and can be withdrawn', () => {
    expect(publishRequested()).toBe(false);
    requestPublish();
    expect(publishRequested()).toBe(true);
    expect(publishRequested(Date.now() + 14 * 60 * 1000)).toBe(true);
    expect(publishRequested(Date.now() + 16 * 60 * 1000)).toBe(false);
    cancelPublish();
    expect(publishRequested()).toBe(false);
  });
});

describe('publishDraft', () => {
  const reply = (status, json) => { global.fetch = jest.fn(async () => ({ ok: status < 400, status, json: async () => json })); return global.fetch; };

  test('posts the saved draft, then erases the draft and the intent', async () => {
    saveDraft(GOOD); requestPublish();
    const f = reply(200, { id: 41, title: 'Site vitrine' });
    const r = await publishDraft('/api');
    expect(r).toEqual({ ok: true, project: { id: 41, title: 'Site vitrine' } });
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0];
    expect([url, init.method]).toEqual(['/api/projects', 'POST']);
    expect(JSON.parse(init.body)).toEqual(projectPayload(GOOD));
    expect(loadDraft()).toEqual(EMPTY_DRAFT);
    expect(publishRequested()).toBe(false);
  });

  test.each([
    [403, 'notAllowed'], [401, 'notAllowed'], [429, 'rate'], [500, 'server'], [400, 'server'],
  ])('a %i answer keeps the draft and says why (%s)', async (status, reason) => {
    saveDraft(GOOD); requestPublish();
    reply(status, { error: 'nope' });
    expect(await publishDraft('/api')).toEqual({ ok: false, reason, status });
    expect(loadDraft()).toEqual(GOOD);
    expect(publishRequested()).toBe(false);
  });

  test('a lost connection keeps the draft', async () => {
    saveDraft(GOOD);
    global.fetch = jest.fn(async () => { throw new Error('offline'); });
    expect(await publishDraft('/api')).toEqual({ ok: false, reason: 'network' });
    expect(loadDraft()).toEqual(GOOD);
  });

  test('an incomplete draft is never sent', async () => {
    saveDraft({ ...GOOD, budget: '' });
    const f = reply(200, { id: 1 });
    expect(await publishDraft('/api')).toEqual({ ok: false, reason: 'incomplete' });
    expect(f).not.toHaveBeenCalled();
  });

  test.each(['experience', 'period'])('a draft without its %s is never sent either', async (missing) => {
    saveDraft({ ...GOOD, [missing]: '' });
    const f = reply(200, { id: 1 });
    expect(await publishDraft('/api')).toEqual({ ok: false, reason: 'incomplete' });
    expect(f).not.toHaveBeenCalled();
  });
});
