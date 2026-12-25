import { render, impulse } from './synth.js';
onmessage = ({ data: { id, job, sr } }) => {
  try {
    const ch = job.impulse ? impulse(sr) : render(job, sr);
    postMessage({ id, ch }, ch.map((c) => c.buffer));
  } catch (e) { postMessage({ id, error: String(e) }); }
};
