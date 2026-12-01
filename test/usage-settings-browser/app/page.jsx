'use client';
import { useEffect, useRef, useState } from 'react';
export default function Harness() {
  const [size, setSize] = useState('desktop');
  const [scenario, setScenario] = useState('normal');
  const [metrics, setMetrics] = useState('Waiting for Settings');
  const frame = useRef(null);
  const width = size === 'phone' ? 375 : 1280;
  const height = size === 'phone' ? 812 : 800;
  useEffect(() => {
    const timer = setInterval(() => {
      const win = frame.current?.contentWindow;
      const doc = win?.document;
      if (!doc?.querySelector('dialog[open]')) return;
      const dialog = doc.querySelector('dialog');
      const sections = [...doc.querySelectorAll('section[aria-label$="usage limit"]')];
      const overflow = dialog.scrollWidth > dialog.clientWidth || sections.some(s => s.scrollWidth > s.clientWidth);
      setMetrics(`Viewport ${win.innerWidth}×${win.innerHeight}; meters ${doc.querySelectorAll('[role="meter"]').length}; recovery lines ${[...doc.querySelectorAll('p')].filter(p => p.textContent.startsWith('Frees up gradually')).length}; horizontal overflow ${overflow ? 'YES' : 'NO'}`);
    }, 500);
    return () => clearInterval(timer);
  }, []);
  return <main style={{ padding: 8 }}>
    <div style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
      <button onClick={() => setSize('phone')}>Phone 375×812</button>
      <button onClick={() => setSize('desktop')}>Desktop 1280×800</button>
      <label>Scenario <select value={scenario} onChange={e => setScenario(e.target.value)}>{['normal', 'unused', 'error-retry', 'empty', 'demo', 'expired', 'exhausted', 'loading', 'admin'].map(s => <option key={s}>{s}</option>)}</select></label>
      <span role="status">{metrics}</span>
    </div>
    <iframe ref={frame} title="Synthetic Settings test" key={`${size}-${scenario}`} src={`/settings?scenario=${scenario}`} width={width} height={height} style={{ border: '1px solid var(--line)', display: 'block' }} />
  </main>;
}
