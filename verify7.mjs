import { spawn } from 'node:child_process';
import fs from 'node:fs';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const userDataDir = 'D:\\G10\\.chrome-profile-verify7';
const port = 9366;

const proc = spawn(CHROME, [
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${userDataDir}`,
  '--headless=new',
  '--disable-gpu',
  '--window-size=1500,1000',
  'about:blank'
], { stdio: 'ignore' });

await new Promise(r => setTimeout(r, 1800));

async function getWsUrl() {
  const res = await fetch(`http://127.0.0.1:${port}/json/version`);
  const json = await res.json();
  return json.webSocketDebuggerUrl;
}

let ws;
let id = 0;
const pending = new Map();
function send(method, params = {}) {
  return new Promise(resolve => {
    const msgId = ++id;
    pending.set(msgId, resolve);
    ws.send(JSON.stringify({ id: msgId, method, params }));
  });
}

const wsUrl = await getWsUrl();
ws = new WebSocket(wsUrl);
await new Promise(resolve => ws.addEventListener('open', resolve));
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg.result || {});
    pending.delete(msg.id);
  }
});

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1500, height: 1000, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: 'file:///D:/G10/index.html' });
await new Promise(r => setTimeout(r, 2500));

if (!fs.existsSync('D:/G10/shots7')) fs.mkdirSync('D:/G10/shots7');

async function settle() {
  await send('Runtime.evaluate', {
    expression: `new Promise(res => requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>res(true)))))`,
    awaitPromise: true, returnByValue: true
  });
  await new Promise(r => setTimeout(r, 1200));
}

async function shootSelector(selector, name, offset = -20) {
  await send('Runtime.evaluate', {
    expression: `
      (function(){
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return 'NOT FOUND';
        const r = el.getBoundingClientRect();
        window.scrollTo(0, Math.max(0, window.scrollY + r.top + ${offset}));
        return 'ok';
      })();
    `, returnByValue: true
  });
  await settle();
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(`D:/G10/shots7/${name}.png`, Buffer.from(shot.data, 'base64'));
  console.log('captured', name);
}

await shootSelector('.skills-row', 'zine-heading', -40);
await shootSelector('.gallery-quote-strip', 'gallery-end', -260);
await shootSelector('#social', 'social-start', -10);

await send('Browser.close').catch(()=>{});
ws.close();
proc.kill();
console.log('done');
