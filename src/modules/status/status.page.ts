/**
 * HTML for the live server status dashboard served at GET /test.
 * The page loads data from GET /test?format=json and refreshes every few seconds.
 * The inline script uses a per-request nonce so it works with the strict CSP.
 */
export const renderStatusPage = (nonce: string): string => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Server Status</title>
<style>
  :root {
    --bg: #0b0e14; --panel: #151a23; --panel-2: #1b2130; --border: #262d3d;
    --text: #e6e9ef; --muted: #8b93a7; --green: #3fb950; --yellow: #f2c94c;
    --red: #f85149; --blue: #58a6ff; --purple: #a371f7;
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--text);
         font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; font-size: 14px; }
  header { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between;
           padding: 14px 20px; background: var(--panel); border-bottom: 1px solid var(--border);
           position: sticky; top: 0; z-index: 5; }
  .brand { display: flex; align-items: center; gap: 12px; }
  .brand h1 { font-size: 18px; margin: 0; font-weight: 600; }
  .pill { padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; border: 1px solid var(--border); }
  .pill.env { color: var(--blue); }
  .pill.ok { color: var(--green); border-color: rgba(63,185,80,.4); background: rgba(63,185,80,.1); }
  .pill.bad { color: var(--red); border-color: rgba(248,81,73,.4); background: rgba(248,81,73,.1); }
  .actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .live { color: var(--muted); font-size: 12px; display: flex; align-items: center; gap: 6px; margin-right: 6px; }
  .live .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--green); animation: pulse 1.6s infinite; }
  .live.paused .dot { background: var(--muted); animation: none; }
  @keyframes pulse { 0% { opacity: 1; } 50% { opacity: .3; } 100% { opacity: 1; } }
  .btn { display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px; border-radius: 6px;
         border: 1px solid var(--border); background: var(--panel-2); color: var(--text);
         text-decoration: none; font-size: 13px; cursor: pointer; }
  .btn:hover { border-color: var(--blue); }
  .btn.primary { background: #238636; border-color: #2ea043; }
  .btn.primary:hover { background: #2ea043; }
  main { padding: 18px 20px 30px; display: grid; gap: 16px; }
  .grid { display: grid; gap: 16px; }
  .grid.stats { grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); }
  .grid.gauges { grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); }
  .grid.services { grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); }
  .grid.charts { grid-template-columns: repeat(auto-fit, minmax(380px, 1fr)); }
  .card { background: var(--panel); border: 1px solid var(--border); border-radius: 10px; padding: 14px 16px; }
  .card h3 { margin: 0 0 10px; font-size: 12px; font-weight: 600; color: var(--muted);
             text-transform: uppercase; letter-spacing: .06em; }
  .big { font-size: 26px; font-weight: 700; }
  .sub { color: var(--muted); font-size: 12px; margin-top: 4px; }
  .gauge { display: flex; flex-direction: column; align-items: center; }
  .gauge svg { width: 170px; height: 100px; }
  .gauge .value { font-size: 24px; font-weight: 700; margin-top: -34px; }
  .gauge .label { color: var(--muted); font-size: 12px; margin-top: 10px; text-align: center; }
  .service-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
  .service-head .name { font-size: 16px; font-weight: 600; display: flex; align-items: center; gap: 8px; }
  .status-dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; }
  .rows { display: grid; grid-template-columns: auto 1fr; gap: 6px 14px; font-size: 13px; }
  .rows dt { color: var(--muted); }
  .rows dd { margin: 0; text-align: right; font-family: Consolas, Menlo, monospace; word-break: break-all; }
  .chart svg { width: 100%; height: 170px; display: block; }
  .legend { display: flex; gap: 14px; font-size: 12px; color: var(--muted); margin-top: 6px; }
  .legend span::before { content: ""; display: inline-block; width: 10px; height: 3px; margin-right: 6px;
                         vertical-align: middle; background: currentColor; }
  .error { color: var(--red); }
  footer { color: var(--muted); font-size: 12px; text-align: center; padding-bottom: 20px; }
  select { background: var(--panel-2); color: var(--text); border: 1px solid var(--border); border-radius: 6px; padding: 6px; }
</style>
</head>
<body>
<header>
  <div class="brand">
    <h1 id="app-name">Server Status</h1>
    <span class="pill env" id="env">-</span>
    <span class="pill" id="overall">loading…</span>
  </div>
  <div class="actions">
    <span class="live" id="live"><span class="dot"></span><span id="updated">connecting…</span></span>
    <select id="interval" title="Refresh interval">
      <option value="2000">2s</option>
      <option value="5000" selected>5s</option>
      <option value="10000">10s</option>
      <option value="0">Paused</option>
    </select>
    <a class="btn primary" id="swagger-link" href="/api-docs" target="_blank" rel="noopener">Swagger API Docs</a>
    <a class="btn" href="/health" target="_blank" rel="noopener">Health</a>
    <a class="btn" href="/test?format=json" target="_blank" rel="noopener">Raw JSON</a>
  </div>
</header>

<main>
  <section class="grid stats">
    <div class="card"><h3>Server uptime</h3><div class="big" id="uptime-process">-</div><div class="sub" id="started-at">-</div></div>
    <div class="card"><h3>System uptime</h3><div class="big" id="uptime-system">-</div><div class="sub" id="hostname">-</div></div>
    <div class="card"><h3>CPU cores</h3><div class="big" id="cpu-cores">-</div><div class="sub" id="cpu-model">-</div></div>
    <div class="card"><h3>Total memory</h3><div class="big" id="mem-total">-</div><div class="sub" id="mem-free">-</div></div>
    <div class="card"><h3>Node.js</h3><div class="big" id="node">-</div><div class="sub" id="platform">-</div></div>
    <div class="card"><h3>Process</h3><div class="big" id="pid">-</div><div class="sub" id="mode">-</div></div>
  </section>

  <section class="grid gauges">
    <div class="card gauge" id="g-cpu-system"></div>
    <div class="card gauge" id="g-cpu-process"></div>
    <div class="card gauge" id="g-mem"></div>
    <div class="card gauge" id="g-heap"></div>
  </section>

  <section class="grid charts">
    <div class="card chart">
      <h3>CPU usage (%) · last 60 samples</h3>
      <svg id="chart-cpu" viewBox="0 0 600 170" preserveAspectRatio="none"></svg>
      <div class="legend"><span style="color: var(--blue)">System</span><span style="color: var(--purple)">Process</span></div>
    </div>
    <div class="card chart">
      <h3>Memory usage (%) · last 60 samples</h3>
      <svg id="chart-mem" viewBox="0 0 600 170" preserveAspectRatio="none"></svg>
      <div class="legend"><span style="color: var(--green)">System memory</span><span style="color: var(--yellow)">Heap used / total</span></div>
    </div>
  </section>

  <section class="grid services">
    <div class="card" id="svc-mongodb"></div>
    <div class="card" id="svc-redis"></div>
    <div class="card" id="svc-socket"></div>
  </section>
</main>
<footer id="footer">-</footer>

<script nonce="${nonce}">
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var history = { cpuSystem: [], cpuProcess: [], mem: [], heap: [] };
  var MAX_POINTS = 60;
  var timer = null;

  function escapeHtml(value) {
    return String(value == null ? '-' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function formatBytes(bytes) {
    if (bytes == null) return '-';
    var units = ['B', 'KB', 'MB', 'GB', 'TB'];
    var i = 0;
    while (bytes >= 1024 && i < units.length - 1) { bytes /= 1024; i++; }
    return bytes.toFixed(i === 0 ? 0 : 1) + ' ' + units[i];
  }
  function formatDuration(seconds) {
    var d = Math.floor(seconds / 86400), h = Math.floor((seconds % 86400) / 3600),
        m = Math.floor((seconds % 3600) / 60), s = seconds % 60;
    if (d) return d + 'd ' + h + 'h ' + m + 'm';
    if (h) return h + 'h ' + m + 'm ' + s + 's';
    if (m) return m + 'm ' + s + 's';
    return s + 's';
  }
  function colorFor(percent) {
    if (percent >= 85) return 'var(--red)';
    if (percent >= 60) return 'var(--yellow)';
    return 'var(--green)';
  }

  function renderGauge(id, label, percent, detail) {
    var p = Math.max(0, Math.min(100, percent || 0));
    $(id).innerHTML =
      '<h3>' + escapeHtml(label) + '</h3>' +
      '<svg viewBox="0 0 120 70">' +
        '<path d="M10 62 A50 50 0 0 1 110 62" fill="none" stroke="#262d3d" stroke-width="11" stroke-linecap="round" pathLength="100"/>' +
        '<path d="M10 62 A50 50 0 0 1 110 62" fill="none" stroke="' + colorFor(p) + '" stroke-width="11" stroke-linecap="round" pathLength="100" stroke-dasharray="' + p + ' 100"/>' +
      '</svg>' +
      '<div class="value" style="color:' + colorFor(p) + '">' + p.toFixed(1) + '%</div>' +
      '<div class="label">' + escapeHtml(detail) + '</div>';
  }

  function renderChart(id, series) {
    var width = 600, height = 170, pad = 4;
    var grid = '';
    [0, 25, 50, 75, 100].forEach(function (v) {
      var y = height - pad - (v / 100) * (height - pad * 2);
      grid += '<line x1="0" x2="' + width + '" y1="' + y + '" y2="' + y + '" stroke="#262d3d" stroke-width="1"/>' +
              '<text x="4" y="' + (v === 100 ? y + 11 : y - 3) + '" fill="#8b93a7" font-size="10">' + v + '%</text>';
    });
    var lines = series.map(function (s) {
      if (s.data.length < 2) return '';
      var step = width / (MAX_POINTS - 1);
      var offset = (MAX_POINTS - s.data.length) * step;
      var points = s.data.map(function (v, i) {
        var y = height - pad - (Math.min(100, v) / 100) * (height - pad * 2);
        return (offset + i * step).toFixed(1) + ',' + y.toFixed(1);
      }).join(' ');
      return '<polyline fill="none" stroke="' + s.color + '" stroke-width="2" points="' + points + '"/>';
    }).join('');
    $(id).innerHTML = grid + lines;
  }

  function renderService(id, title, svc, rows) {
    var ok = svc && svc.ok;
    var html =
      '<div class="service-head">' +
        '<div class="name"><span class="status-dot" style="background:' + (ok ? 'var(--green)' : 'var(--red)') + '"></span>' +
        escapeHtml(title) + '</div>' +
        '<span class="pill ' + (ok ? 'ok' : 'bad') + '">' + escapeHtml(svc ? svc.status : 'unknown') + '</span>' +
      '</div><dl class="rows">';
    rows.forEach(function (row) { html += '<dt>' + escapeHtml(row[0]) + '</dt><dd>' + escapeHtml(row[1]) + '</dd>'; });
    html += '</dl>';
    if (svc && svc.error) html += '<div class="sub error">' + escapeHtml(svc.error) + '</div>';
    $(id).innerHTML = html;
  }

  function push(list, value) {
    list.push(value);
    if (list.length > MAX_POINTS) list.shift();
  }

  function render(data) {
    var heapPercent = data.memory.process.heapTotal
      ? (data.memory.process.heapUsed / data.memory.process.heapTotal) * 100 : 0;

    document.title = data.app.name + ' · Status';
    $('app-name').textContent = data.app.name;
    $('env').textContent = data.app.environment + ' · v' + data.app.version;
    var overall = $('overall');
    overall.textContent = data.status === 'healthy' ? 'All systems operational' : 'Degraded';
    overall.className = 'pill ' + (data.status === 'healthy' ? 'ok' : 'bad');

    $('uptime-process').textContent = formatDuration(data.uptime.process);
    $('started-at').textContent = 'since ' + new Date(data.app.startedAt).toLocaleString();
    $('uptime-system').textContent = formatDuration(data.uptime.system);
    $('hostname').textContent = data.app.hostname;
    $('cpu-cores').textContent = data.cpu.cores;
    $('cpu-model').textContent = data.cpu.model;
    $('mem-total').textContent = formatBytes(data.memory.total);
    $('mem-free').textContent = formatBytes(data.memory.free) + ' free';
    $('node').textContent = data.app.node;
    $('platform').textContent = data.app.platform;
    $('pid').textContent = 'PID ' + data.app.pid;
    $('mode').textContent = data.app.mode;

    renderGauge('g-cpu-system', 'System CPU', data.cpu.systemPercent, data.cpu.cores + ' cores');
    renderGauge('g-cpu-process', 'Server process CPU', data.cpu.processPercent, 'this Node.js process');
    renderGauge('g-mem', 'System memory', data.memory.usedPercent,
      formatBytes(data.memory.used) + ' / ' + formatBytes(data.memory.total));
    renderGauge('g-heap', 'Node.js heap', heapPercent,
      formatBytes(data.memory.process.heapUsed) + ' / ' + formatBytes(data.memory.process.heapTotal) +
      ' · RSS ' + formatBytes(data.memory.process.rss));

    push(history.cpuSystem, data.cpu.systemPercent);
    push(history.cpuProcess, data.cpu.processPercent);
    push(history.mem, data.memory.usedPercent);
    push(history.heap, heapPercent);
    renderChart('chart-cpu', [
      { data: history.cpuSystem, color: '#58a6ff' },
      { data: history.cpuProcess, color: '#a371f7' },
    ]);
    renderChart('chart-mem', [
      { data: history.mem, color: '#3fb950' },
      { data: history.heap, color: '#f2c94c' },
    ]);

    var m = data.services.mongodb, r = data.services.redis, s = data.services.socket;
    renderService('svc-mongodb', 'MongoDB', m, [
      ['Host', m.host], ['Database', m.database],
      ['Ping', m.latencyMs != null ? m.latencyMs + ' ms' : '-'],
    ]);
    renderService('svc-redis', 'Redis', r, [
      ['Host', r.host], ['DB', r.db], ['Version', r.version],
      ['Ping', r.latencyMs != null ? r.latencyMs + ' ms' : '-'],
      ['Memory used', r.usedMemory], ['Keys', r.keys], ['Clients', r.connectedClients],
    ]);
    renderService('svc-socket', 'Socket.io', s, [
      ['Connected clients', s.connectedClients],
    ]);

    var swagger = $('swagger-link');
    if (data.links.swagger) { swagger.href = data.links.swagger; swagger.style.display = ''; }
    else { swagger.style.display = 'none'; }

    $('footer').textContent = 'Load average: ' + data.cpu.loadAverage.join(' / ') +
      ' · Server time: ' + new Date(data.timestamp).toLocaleString();
    $('updated').textContent = 'updated ' + new Date().toLocaleTimeString();
  }

  function load() {
    fetch('/test?format=json', { headers: { Accept: 'application/json' }, cache: 'no-store' })
      .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); })
      .then(render)
      .catch(function (err) {
        var overall = $('overall');
        overall.textContent = 'Server unreachable';
        overall.className = 'pill bad';
        $('updated').textContent = 'error: ' + err.message;
      });
  }

  function schedule() {
    if (timer) clearInterval(timer);
    var ms = Number($('interval').value);
    $('live').className = ms ? 'live' : 'live paused';
    if (ms) timer = setInterval(load, ms);
  }

  $('interval').addEventListener('change', function () { schedule(); load(); });
  load();
  schedule();
})();
</script>
</body>
</html>`;
