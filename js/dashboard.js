/**
 * js/dashboard.js - PHC Staff Dashboard with PIN auth, SVG charts, and live SSE alerts.
 */
(function (root) {
  'use strict';

  const PIN_STORAGE_KEY = 'asha_awaaz_phc_pin';
  const dict = root.AshaDictionary;

  let currentPin = '';
  let eventSource = null;

  const el = {
    pinSection: document.getElementById('pin-section'),
    pinForm: document.getElementById('pin-form'),
    pinInput: document.getElementById('pin-input'),
    pinError: document.getElementById('pin-error'),
    dashboardError: document.getElementById('dashboard-error'),
    dashboardSection: document.getElementById('dashboard-section'),
    btnLogout: document.getElementById('btn-logout'),
    sseStatus: document.getElementById('sse-status'),
    sseStatusText: document.getElementById('sse-status-text'),
    liveAlertBanner: document.getElementById('live-alert-banner'),
    liveAlertText: document.getElementById('live-alert-text'),
    btnDismissAlert: document.getElementById('btn-dismiss-alert'),
    kpiTotal: document.getElementById('kpi-total'),
    kpiHigh: document.getElementById('kpi-high'),
    kpiOverdue: document.getElementById('kpi-overdue'),
    kpiToday: document.getElementById('kpi-today'),
    highRiskList: document.getElementById('high-risk-list'),
    highRiskEmpty: document.getElementById('high-risk-empty'),
    riskDonut: document.getElementById('risk-donut'),
    riskLegend: document.getElementById('risk-legend'),
    topSymptomsList: document.getElementById('top-symptoms-list'),
    overdueTbody: document.getElementById('overdue-tbody'),
    overdueEmpty: document.getElementById('overdue-empty'),
    ashaTbody: document.getElementById('asha-tbody')
  };

  function symptomLabel(id) {
    if (!dict || !dict.SYMPTOM_DICTIONARY) return id;
    const found = dict.SYMPTOM_DICTIONARY.find((s) => s.id === id);
    return found ? found.labelHi : id;
  }

  function formatDate(iso) {
    if (!iso) return '-';
    const d = iso.slice(0, 10).split('-');
    return d.length === 3 ? `${d[2]}-${d[1]}-${d[0]}` : iso;
  }

  function renderDonut(byRisk) {
    const high = byRisk.high || 0;
    const med = byRisk.medium || 0;
    const low = byRisk.low || 0;
    const total = high + med + low;
    const svg = el.riskDonut;
    svg.replaceChildren();

    const ns = 'http://www.w3.org/2000/svg';
    const r = 44;
    const cx = 60;
    const cy = 60;
    const circ = 2 * Math.PI * r;

    if (total === 0) {
      const bg = document.createElementNS(ns, 'circle');
      bg.setAttribute('cx', cx);
      bg.setAttribute('cy', cy);
      bg.setAttribute('r', r);
      bg.setAttribute('fill', 'none');
      bg.setAttribute('stroke', '#e2e8f0');
      bg.setAttribute('stroke-width', '18');
      svg.appendChild(bg);
    } else {
      const segments = [
        { val: high, color: '#b91c1c' },
        { val: med, color: '#d97706' },
        { val: low, color: '#15803d' }
      ];
      let offset = 0;
      for (const seg of segments) {
        if (seg.val <= 0) continue;
        const dash = (seg.val / total) * circ;
        const circle = document.createElementNS(ns, 'circle');
        circle.setAttribute('cx', cx);
        circle.setAttribute('cy', cy);
        circle.setAttribute('r', r);
        circle.setAttribute('fill', 'none');
        circle.setAttribute('stroke', seg.color);
        circle.setAttribute('stroke-width', '18');
        circle.setAttribute('stroke-dasharray', `${dash} ${circ - dash}`);
        circle.setAttribute('stroke-dashoffset', String(-offset));
        circle.setAttribute('transform', `rotate(-90 ${cx} ${cy})`);
        svg.appendChild(circle);
        offset += dash;
      }
    }

    const txt = document.createElementNS(ns, 'text');
    txt.setAttribute('x', cx);
    txt.setAttribute('y', cy + 6);
    txt.setAttribute('text-anchor', 'middle');
    txt.setAttribute('font-size', '20');
    txt.setAttribute('font-weight', '900');
    txt.setAttribute('fill', '#0f172a');
    txt.textContent = String(total);
    svg.appendChild(txt);

    el.riskLegend.replaceChildren();
    [
      { label: `🔴 ज़्यादा खतरा: ${high}`, color: '#b91c1c' },
      { label: `🟡 मध्यम: ${med}`, color: '#d97706' },
      { label: `🟢 कम: ${low}`, color: '#15803d' }
    ].forEach((item) => {
      const row = document.createElement('div');
      row.className = 'legend-row';
      const sw = document.createElement('span');
      sw.className = 'swatch';
      sw.style.background = item.color;
      const lbl = document.createElement('span');
      lbl.textContent = item.label;
      row.append(sw, lbl);
      el.riskLegend.appendChild(row);
    });
  }

  function createHighRiskItem(r, flash) {
    const li = document.createElement('li');
    li.className = `hr-item${flash ? ' flash' : ''}`;
    const top = document.createElement('div');
    top.className = 'hr-top';
    const nameSpan = document.createElement('span');
    nameSpan.textContent = `${r.name} (${r.age ?? '?'} साल)`;
    const bpSpan = document.createElement('span');
    bpSpan.textContent = r.systolic ? `BP ${r.systolic}/${r.diastolic}` : 'BP —';
    top.append(nameSpan, bpSpan);

    const syms = document.createElement('div');
    syms.className = 'hr-meta';
    const symTxt = (r.symptoms || []).map(symptomLabel).join(', ') || 'कोई लक्षण नहीं';
    syms.textContent = `लक्षण: ${symTxt}`;

    const meta = document.createElement('div');
    meta.className = 'hr-meta';
    meta.textContent = `आशा: ${r.ashaName || '-'} (${r.village || '-'}) • ${formatDate(r.recordedAt)}`;

    li.append(top, syms, meta);
    return li;
  }

  async function loadSummary() {
    try {
      const resp = await fetch('/api/dashboard/summary?days=7', {
        headers: { 'x-phc-pin': currentPin }
      });
      if (resp.status === 401) {
        logout();
        return;
      }
      if (!resp.ok) throw new Error(`Dashboard request failed (${resp.status})`);
      const data = await resp.json();
      el.dashboardError.hidden = true;

      el.kpiTotal.textContent = String(data.totalVisited || 0);
      el.kpiHigh.textContent = String(data.byRisk?.high || 0);
      el.kpiOverdue.textContent = String((data.overdueFollowups || []).length);
      el.kpiToday.textContent = String(data.todayFollowupsCount || 0);

      // High risk list
      el.highRiskList.replaceChildren();
      const hrList = data.highRiskList || [];
      el.highRiskEmpty.hidden = hrList.length > 0;
      for (const r of hrList) {
        el.highRiskList.appendChild(createHighRiskItem(r, false));
      }

      // Donut chart
      renderDonut(data.byRisk || {});

      // Top symptoms
      el.topSymptomsList.replaceChildren();
      const topSyms = data.topSymptoms || [];
      const maxSym = topSyms.length > 0 ? topSyms[0].count : 1;
      for (const s of topSyms.slice(0, 6)) {
        const wrap = document.createElement('div');
        wrap.className = 'sym-bar-row';
        const head = document.createElement('div');
        head.className = 'sym-bar-head';
        const lbl = document.createElement('span');
        lbl.textContent = symptomLabel(s.symptom);
        const cnt = document.createElement('span');
        cnt.textContent = String(s.count);
        head.append(lbl, cnt);
        const track = document.createElement('div');
        track.className = 'sym-bar-track';
        const fill = document.createElement('div');
        fill.className = 'sym-bar-fill';
        fill.style.width = `${Math.round((s.count / maxSym) * 100)}%`;
        track.appendChild(fill);
        wrap.append(head, track);
        el.topSymptomsList.appendChild(wrap);
      }

      // Overdue followups
      el.overdueTbody.replaceChildren();
      const overdue = data.overdueFollowups || [];
      el.overdueEmpty.hidden = overdue.length > 0;
      for (const f of overdue) {
        const tr = document.createElement('tr');
        const tdName = document.createElement('td');
        tdName.textContent = `${f.name} (${f.age ?? '?'})`;
        const tdBp = document.createElement('td');
        tdBp.textContent = f.systolic ? `${f.systolic}/${f.diastolic}` : '-';
        const tdDate = document.createElement('td');
        tdDate.textContent = formatDate(f.nextVisitDate);
        const tdAsha = document.createElement('td');
        tdAsha.textContent = `${f.ashaName || '-'} (${f.village || '-'})`;
        const tdAct = document.createElement('td');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-small';
        btn.textContent = '✔ पूरा';
        btn.addEventListener('click', async () => {
          try {
            const response = await fetch(`/api/records/${encodeURIComponent(f.id)}/followup`, {
              method: 'PATCH',
              headers: { 'content-type': 'application/json', 'x-phc-pin': currentPin },
              body: JSON.stringify({ followupDone: true })
            });
            if (!response.ok) throw new Error(`Follow-up update failed (${response.status})`);
            await loadSummary();
          } catch (err) {
            el.dashboardError.textContent = `फॉलो-अप अपडेट नहीं हुआ: ${err.message}`;
            el.dashboardError.hidden = false;
          }
        });
        tdAct.appendChild(btn);
        tr.append(tdName, tdBp, tdDate, tdAsha, tdAct);
        el.overdueTbody.appendChild(tr);
      }

      // Per-ASHA table
      el.ashaTbody.replaceChildren();
      for (const a of data.perAsha || []) {
        const tr = document.createElement('tr');
        [a.ashaName, a.village, a.total, a.high, a.medium, a.low].forEach((val) => {
          const td = document.createElement('td');
          td.textContent = String(val);
          tr.appendChild(td);
        });
        el.ashaTbody.appendChild(tr);
      }
    } catch (err) {
      el.dashboardError.textContent = `डैशबोर्ड डेटा नहीं मिल सका: ${err.message}`;
      el.dashboardError.hidden = false;
    }
  }

  function connectSSE() {
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    eventSource = new EventSource('/api/stream');
    eventSource.addEventListener('connected', () => {
      el.sseStatus.classList.remove('disconnected');
      el.sseStatusText.textContent = 'लाइव जुड़ा है (SSE)';
    });
    eventSource.addEventListener('high_risk', (evt) => {
      try {
        const rec = JSON.parse(evt.data);
        el.highRiskEmpty.hidden = true;
        el.highRiskList.prepend(createHighRiskItem(rec, true));
        el.liveAlertBanner.hidden = false;
        el.liveAlertText.textContent = `🚨 नया हाई-रिस्क अलर्ट: ${rec.name} (BP ${rec.systolic}/${rec.diastolic}) — ${rec.ashaName || ''} (${rec.village || ''})`;
        loadSummary();
      } catch (_err) {
        // ignore malformed event
      }
    });
    eventSource.onerror = () => {
      el.sseStatus.classList.add('disconnected');
      el.sseStatusText.textContent = 'पुनः जुड़ रहा है...';
    };
  }

  function showDashboard(pin) {
    currentPin = pin;
    try {
      sessionStorage.setItem(PIN_STORAGE_KEY, pin);
    } catch (_err) {
      // ignore
    }
    el.pinSection.hidden = true;
    el.dashboardSection.hidden = false;
    el.btnLogout.hidden = false;
    loadSummary();
    connectSSE();
  }

  function logout() {
    fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    currentPin = '';
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    try {
      sessionStorage.removeItem(PIN_STORAGE_KEY);
    } catch (_err) {
      // ignore
    }
    el.dashboardSection.hidden = true;
    el.btnLogout.hidden = true;
    el.pinSection.hidden = false;
  }

  el.pinForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pin = el.pinInput.value.trim();
    el.pinError.hidden = true;
    try {
      const resp = await fetch('/api/auth/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ pin })
      });
      if (!resp.ok) {
        el.pinError.textContent = resp.status === 401
          ? 'गलत PIN, फिर कोशिश करें'
          : `लॉगिन नहीं हो सका (HTTP ${resp.status})`;
        el.pinError.hidden = false;
        return;
      }
      showDashboard(pin);
    } catch (_err) {
      el.pinError.textContent = 'सर्वर से संपर्क नहीं हो सका। इंटरनेट जाँचें।';
      el.pinError.hidden = false;
    }
  });

  el.btnLogout.addEventListener('click', logout);
  el.btnDismissAlert.addEventListener('click', () => {
    el.liveAlertBanner.hidden = true;
  });

  try {
    const saved = sessionStorage.getItem(PIN_STORAGE_KEY);
    if (saved) {
      fetch('/api/auth/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ pin: saved })
      }).then((r) => {
        if (r.ok) showDashboard(saved);
      });
    }
  } catch (_err) {
    // ignore
  }
})(window);
