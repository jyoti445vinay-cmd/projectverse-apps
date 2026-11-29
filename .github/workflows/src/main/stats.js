// WidgetVerse – live system statistics sampler
const os = require('os');
let si = null;
try { si = require('systeminformation'); } catch { /* fallback to os module */ }

class StatsSampler {
  constructor(onSample) {
    this.onSample = onSample;
    this.interval = 1500;
    this.timer = null;
    this.prevCpu = os.cpus();
    this.slow = { disk: [], battery: null, ts: 0 };
    this.last = null;
    this.busy = false;
  }

  start(interval) {
    if (interval) this.interval = Math.max(500, interval);
    this.stop();
    this._tick();
    this.timer = setInterval(() => this._tick(), this.interval);
  }
  stop() { clearInterval(this.timer); this.timer = null; }

  _cpuFromOs() {
    const now = os.cpus();
    const cores = now.map((c, i) => {
      const p = this.prevCpu[i] || c;
      const idle = c.times.idle - p.times.idle;
      const total = Object.keys(c.times).reduce((s, k) => s + (c.times[k] - p.times[k]), 0);
      return total > 0 ? Math.max(0, Math.min(100, 100 - (idle / total) * 100)) : 0;
    });
    this.prevCpu = now;
    const load = cores.reduce((a, b) => a + b, 0) / (cores.length || 1);
    return { load, cores, model: now[0] ? now[0].model.trim() : 'CPU', speed: now[0] ? now[0].speed : 0 };
  }

  async _slowSample() {
    // Disk & battery change slowly – sample every 15 s
    if (Date.now() - this.slow.ts < 15000) return;
    this.slow.ts = Date.now();
    if (!si) return;
    try {
      const fsz = await si.fsSize();
      this.slow.disk = fsz
        .filter(d => d.size > 0)
        .map(d => ({ mount: d.mount || d.fs, size: d.size, used: d.used, pct: d.use }))
        .slice(0, 6);
    } catch { /* ignore */ }
    try {
      const b = await si.battery();
      this.slow.battery = { hasBattery: !!b.hasBattery, percent: b.percent, charging: !!b.isCharging, timeRemaining: b.timeRemaining };
    } catch { /* ignore */ }
  }

  async _tick() {
    if (this.busy) return;
    this.busy = true;
    try {
      const cpu = this._cpuFromOs();
      const total = os.totalmem();
      const free = os.freemem();
      let net = { rx: 0, tx: 0, iface: '' };
      if (si) {
        try {
          const ns = await si.networkStats();
          const active = ns.filter(n => n.operstate === 'up' || n.rx_sec > 0);
          const rx = active.reduce((s, n) => s + (n.rx_sec > 0 ? n.rx_sec : 0), 0);
          const tx = active.reduce((s, n) => s + (n.tx_sec > 0 ? n.tx_sec : 0), 0);
          net = { rx, tx, iface: active[0] ? active[0].iface : '' };
        } catch { /* ignore */ }
      }
      await this._slowSample();
      this.last = {
        ts: Date.now(),
        cpu,
        mem: { total, used: total - free, pct: ((total - free) / total) * 100 },
        disk: this.slow.disk,
        net,
        battery: this.slow.battery,
        uptime: os.uptime(),
        hostname: os.hostname(),
        platform: `${os.type()} ${os.release()}`,
        user: (() => { try { return os.userInfo().username; } catch { return 'User'; } })()
      };
      this.onSample(this.last);
    } finally {
      this.busy = false;
    }
  }
}

module.exports = { StatsSampler };
