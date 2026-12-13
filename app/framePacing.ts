export type PacingClock = { rawMs: number; deltaMs: number; active: boolean };
type Sample = { at: number; interval: number; clock?: PacingClock };
/** Observational only: no new RAF, animation clock, or renderer changes. */
export class FramePacingWindow {
  private rows: Sample[] = [];
  private key = '';
  private started = 0;
  private last = 0;
  private overflow = 0;
  reset() { this.rows = []; this.key = ''; this.started = this.last = 0; this.overflow = 0; }
  add(now: number, interval: number, key: string, visible: boolean, clock?: PacingClock) {
    if (!visible || !Number.isFinite(now) || !Number.isFinite(interval) || interval < 0) { this.reset(); return; }
    if (this.key !== key || now <= this.last) {
      this.reset(); this.key = key; this.started = this.last = now; return;
    }
    this.last = now;
    // Retain complete intervals only, never truncate a long frame into a shorter one.
    this.rows.push({at: now, interval, clock});
    while (this.rows.length && this.rows[0].at <= now - 10000) this.rows.shift();
    while (this.rows.length > 2048) { this.rows.shift(); this.overflow++; }
  }
  snapshot() {
    const values = this.rows.map(r => r.interval).sort((a,b)=>a-b);
    const q=(p:number)=>values.length ? values[Math.max(0,Math.ceil(values.length*p)-1)] : null;
    const clocks=this.rows.map(r=>r.clock).filter((c):c is PacingClock=>Boolean(c?.active && Number.isFinite(c.rawMs) && Number.isFinite(c.deltaMs) && c.rawMs>=0 && c.deltaMs>=0));
    return { key:this.key, count:values.length, windowMs:Math.min(10000,Math.max(0,this.last-this.started)),
      p50Ms:q(.5),p95Ms:q(.95),p99Ms:q(.99),maxMs:q(1),over33_3:values.filter(v=>v>33.3).length,over50:values.filter(v=>v>50).length,
      clockSamples:clocks.length,clockDeltaMs:clocks.reduce((a,c)=>a+c.deltaMs,0),clockLostMs:clocks.reduce((a,c)=>a+Math.max(0,c.rawMs-c.deltaMs),0),
      clockMaxLostMs:clocks.reduce((a,c)=>Math.max(a,Math.max(0,c.rawMs-c.deltaMs)),0),overflow:this.overflow };
  }
}
