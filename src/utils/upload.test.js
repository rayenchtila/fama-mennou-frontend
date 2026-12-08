// A lesson upload must say WHY it failed, and must not spend more signatures than it uses.
import { uploadVideo, warmVideoUpload, uploadErrorKey } from './upload';

const json = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const signature = { signature: 's', timestamp: 1, folder: 'famamennou/videos', api_key: 'k', resource_type: 'video' };

// a browser XHR that answers however the test says
let xhrBehaviour;
class FakeXhr {
  constructor() { this.upload = { addEventListener() {} }; this.listeners = {}; }
  addEventListener(name, fn) { this.listeners[name] = fn; }
  open() {} setRequestHeader() {}
  send() { setTimeout(() => xhrBehaviour(this), 0); }
}
const file = new Blob(['x'], { type: 'video/mp4' });

beforeEach(() => { global.fetch = jest.fn(); global.XMLHttpRequest = FakeXhr; });

describe('uploadErrorKey — the sentence shown to the person who uploaded', () => {
  test.each([
    ['rate_limited', 'cdp.upload_err_rate'],
    ['auth', 'cdp.upload_err_auth'],
    ['too_large', 'cdp.upload_err_size'],
    ['network', 'cdp.upload_err_network'],
    ['timeout', 'cdp.upload_err_network'],
    ['cloudinary', 'cdp.upload_failed_desc'],
    [undefined, 'cdp.upload_failed_desc'],
  ])('%s → %s', (code, key) => { expect(uploadErrorKey({ code })).toBe(key); });
  test('no error at all still gives a sentence', () => { expect(uploadErrorKey(null)).toBe('cdp.upload_failed_desc'); });
});

describe('uploadVideo — what went wrong is carried by the error', () => {
  test('a refused signature (429) is "rate_limited", not "check your connection"', async () => {
    global.fetch.mockResolvedValueOnce(json(429, { error: 'too_many_requests' }));
    await expect(uploadVideo(file)).rejects.toMatchObject({ code: 'rate_limited' });
  });
  test('an expired session (401) is "auth"', async () => {
    global.fetch.mockResolvedValueOnce(json(401, { error: 'unauthorized' }));
    await expect(uploadVideo(file)).rejects.toMatchObject({ code: 'auth' });
  });
  test('Cloudinary refusing a big file is "too_large"', async () => {
    global.fetch.mockResolvedValueOnce(json(200, signature));
    xhrBehaviour = x => { x.responseText = JSON.stringify({ error: { message: 'File size too large. Got 150000000. Maximum is 100000000.' } }); x.listeners.load(); };
    await expect(uploadVideo(file)).rejects.toMatchObject({ code: 'too_large' });
  });
  test('a dropped connection is "network"', async () => {
    global.fetch.mockResolvedValueOnce(json(200, signature));
    xhrBehaviour = x => x.listeners.error();
    await expect(uploadVideo(file)).rejects.toMatchObject({ code: 'network' });
  });
  test('a good upload returns the address of the video', async () => {
    global.fetch.mockResolvedValueOnce(json(200, signature));
    xhrBehaviour = x => { x.responseText = JSON.stringify({ secure_url: 'https://res.cloudinary.com/demo/video/upload/a.mp4', public_id: 'a' }); x.listeners.load(); };
    await expect(uploadVideo(file)).resolves.toMatchObject({ secure_url: 'https://res.cloudinary.com/demo/video/upload/a.mp4' });
  });
});

describe('signatures are not wasted (the limiter allows only so many)', () => {
  test('an upload costs ONE signature request, not two', async () => {
    global.fetch.mockResolvedValue(json(200, signature));
    xhrBehaviour = x => { x.responseText = JSON.stringify({ secure_url: 'https://res.cloudinary.com/demo/video/upload/a.mp4' }); x.listeners.load(); };
    await uploadVideo(file, 'famamennou/videos-one');
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });
  test('a signature fetched when the form opened is used, and nothing more is fetched behind it', async () => {
    global.fetch.mockResolvedValue(json(200, signature));
    xhrBehaviour = x => { x.responseText = JSON.stringify({ secure_url: 'https://res.cloudinary.com/demo/video/upload/a.mp4' }); x.listeners.load(); };
    warmVideoUpload('famamennou/videos-warm');
    await new Promise(r => setTimeout(r, 0));          // the warm-up request is in
    expect(global.fetch).toHaveBeenCalledTimes(1);
    await uploadVideo(file, 'famamennou/videos-warm');
    expect(global.fetch).toHaveBeenCalledTimes(1);     // it used the warmed one; before the fix a replacement was fetched here
  });
});
