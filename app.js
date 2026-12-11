/*
 * 화면 동작. 입력 문구는 이 파일 밖으로 나가지 않는다(네트워크 요청 코드 없음).
 */
(function () {
  'use strict';

  /* ===== 운영자가 바꾸는 설정 ===== */
  var CONFIG = {
    FREE_PER_DAY: 3,
    // Google Forms 알림 신청 양식 주소를 따옴표 안에 붙여 넣으세요. 예: 'https://forms.gle/xxxxxxxx'
    NOTIFY_FORM_URL: 'https://docs.google.com/forms/d/e/1FAIpQLSdAh-RCluWyuk20Z9bVZV6stsOULBaMQ38Q3ZAZ0RPDwynesQ/viewform'
  };

  var DATA = window.AD_RULES;
  var ENGINE = window.AdCheckEngine;

  var USAGE_KEY = 'adchk.usage.v1';
  var EVENTS_KEY = 'adchk.events.v1';

  var INTENT_PLANS = {
    intent_pdf_4900: '이미지(상세페이지 캡처) 점검 + 근거 리포트 PDF · 건당 4,900원',
    intent_monthly_19900: '월 이용권(월 30건) · 월 19,900원',
    intent_creator_9900: '숏폼 협찬 대본 점검 · 월 9,900원',
    intent_radar_9900: '식품·건기식 규제 변경 알림 · 월 9,900원'
  };

  /* 광고 그룹마다 도착 주소 끝에 ?for=creator 또는 ?for=regulation 을 붙이면
   * 그 방문자에게만 상단 안내를 보여 주고, 어느 광고로 왔는지 이벤트로 남긴다. */
  var AUDIENCES = {
    creator: '협찬 영상 대본도 아래 칸에 붙여 넣어 지금 바로 점검해 볼 수 있습니다. \'광고\' 표기 확인까지 하는 크리에이터용 점검은 아래 [곧 나올 기능]에서 출시 알림을 신청하세요.',
    regulation: '식품·건기식 규제 변경 알림은 준비 중입니다. 아래 [곧 나올 기능]에서 출시 알림을 신청하실 수 있고, 지금은 상세페이지 문구 점검을 무료로 써 보실 수 있습니다.'
  };
  function landingAudience() {
    var m = /[?&]for=([a-z]+)/.exec(location.search);
    return (m && AUDIENCES[m[1]]) ? m[1] : '';
  }

  /* ===== 저장소(브라우저 안에만 저장, 실패해도 화면은 동작) ===== */
  function readJson(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function writeJson(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
  }

  /* ===== 이벤트 기록: 모든 클릭 집계는 이 함수 하나로 모은다 =====
   * 이벤트 이름만 기록한다. 입력 문구는 절대 넘기지 않는다.
   */
  function trackEvent(name) {
    try { console.log('[trackEvent]', name); } catch (e) { /* 무시 */ }

    var counts = readJson(EVENTS_KEY, {});
    counts[name] = (counts[name] || 0) + 1;
    writeJson(EVENTS_KEY, counts);

    // [분석 도구 연결 위치] analytics.js 에 측정 ID를 넣으면 아래 줄이 이벤트 이름을 GA4로 보낸다.
    // 다른 분석 도구를 쓰려면 이 자리에 그 도구의 이벤트 함수 한 줄을 넣는다.
    if (typeof window.gtag === 'function') { window.gtag('event', name); }
  }
  window.trackEvent = trackEvent;

  /* ===== 하루 무료 횟수 ===== */
  function today() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }
  function usedToday() {
    var u = readJson(USAGE_KEY, null);
    return (u && u.d === today()) ? (u.n || 0) : 0;
  }
  function addUse() {
    writeJson(USAGE_KEY, { d: today(), n: usedToday() + 1 });
  }
  function remaining() {
    return Math.max(0, CONFIG.FREE_PER_DAY - usedToday());
  }

  /* ===== 화면 요소 ===== */
  var $ = function (id) { return document.getElementById(id); };
  var input = $('input');
  var runBtn = $('runBtn');
  var quota = $('quota');
  var charCount = $('charCount');
  var inputMsg = $('inputMsg');
  var results = $('results');
  var limitBox = $('limitBox');
  var paid = $('paid');
  var dialog = $('fakeDoor');

  function currentCategory() {
    var el = document.querySelector('input[name="category"]:checked');
    return el ? el.value : 'cosmetic';
  }
  function setCategory(cat) {
    var el = document.querySelector('input[name="category"][value="' + cat + '"]');
    if (el) el.checked = true;
  }

  function updateQuota() {
    quota.textContent = '오늘 남은 무료 점검 ' + remaining() + ' / ' + CONFIG.FREE_PER_DAY + '회';
  }
  function updateCharCount() {
    charCount.textContent = input.value.length.toLocaleString('ko-KR') + '자';
  }
  function showMsg(text) {
    inputMsg.textContent = text;
    inputMsg.hidden = !text;
  }

  function isUnchangedExample(text) {
    var ex = DATA.EXAMPLES;
    return Object.keys(ex).some(function (k) { return ex[k] === text; });
  }

  /* ===== 근거 표시 ===== */
  function sourceHtml(s) {
    var src = DATA.SOURCES[s.ref];
    if (!src) return '';
    var esc = ENGINE.escapeHtml;
    return '<li><a href="' + esc(src.url) + '" target="_blank" rel="noopener">' + esc(src.doc) + '</a> ' +
      esc(s.item) + ' <span class="muted">(' + esc(src.version) + ')</span></li>';
  }

  function renderResults(text, category) {
    var esc = ENGINE.escapeHtml;
    var r = ENGINE.check(text, category, DATA);
    var high = r.findings.filter(function (f) { return f.rule.severity === 'high'; }).length;
    var chk = r.findings.length - high;

    var catName = DATA.CATEGORIES[category];
    if (r.findings.length === 0) {
      $('summary').textContent = '[' + catName + '] 등록된 표현 사전에서 일치하는 표현을 찾지 못했습니다. 사전에 없는 표현이나 문맥까지 살핀 결과는 아니므로 아래 안내와 근거 문서를 함께 확인하세요.';
    } else {
      $('summary').textContent = '[' + catName + '] 주의가 필요한 표현 ' + high + '종, 조건을 갖춰야 쓸 수 있는 표현 ' + chk + '종을 찾았습니다.';
    }

    $('highlighted').innerHTML = ENGINE.highlightHtml(text, r.highlights);

    $('notices').innerHTML = r.notices.map(function (n) {
      return '<div class="notice"><p>' + esc(n.text) + '</p><ul class="src">' +
        n.sources.map(sourceHtml).join('') + '</ul></div>';
    }).join('');

    $('findings').innerHTML = r.findings.map(function (f) {
      var rule = f.rule;
      var words = [];
      f.hits.forEach(function (h) { if (words.indexOf(h.text) === -1) words.push(h.text); });
      var badge = rule.severity === 'high'
        ? '<span class="badge badge-high">주의가 필요한 표현</span>'
        : '<span class="badge badge-check">조건 확인 필요</span>';
      return '<li class="finding sev-' + rule.severity + '" id="f-' + rule.id + '">' +
        '<div class="f-head">' + badge + '<h3>' + esc(rule.label) + '</h3></div>' +
        '<p class="f-words">찾은 표현: ' + words.map(function (w) { return '<mark class="hl hl-' + rule.severity + '">' + esc(w) + '</mark>'; }).join(' ') + '</p>' +
        '<dl>' +
        '<dt>주의 사유</dt><dd>' + esc(rule.reason) + '</dd>' +
        '<dt>참고 근거</dt><dd><ul class="src">' + rule.sources.map(sourceHtml).join('') + '</ul>' +
        '<span class="muted small">' + (rule.matchType === '공식 예시'
          ? '근거 문서에 예시로 나온 표현입니다.'
          : '근거 문서가 정한 유형에 해당할 수 있는 대표 낱말을 이 도구가 고른 것입니다.') + '</span></dd>' +
        '<dt>대안 예시</dt><dd><ul class="alt">' + rule.alternatives.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul>' +
        '<span class="muted small">대안 예시도 제품의 실제 근거 자료와 맞는지 확인한 뒤 쓰세요.</span></dd>' +
        '</dl></li>';
    }).join('');

    results.hidden = false;
    paid.hidden = false;
    return r;
  }

  /* ===== 점검 실행 ===== */
  function run() {
    var text = input.value.trim();
    var category = currentCategory();
    showMsg('');
    if (!text) { showMsg('점검할 문구를 붙여 넣어 주세요.'); input.focus(); return; }

    var isExample = isUnchangedExample(text);
    if (!isExample && remaining() <= 0) {
      limitBox.hidden = false;
      results.hidden = true;
      paid.hidden = false;
      trackEvent('limit_reached');
      limitBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    if (!isExample) addUse();
    limitBox.hidden = true;
    var r = renderResults(text, category);
    trackEvent(isExample ? 'check_example_' + category : 'check_run_' + category);
    if (!isExample) trackEvent('check_run');
    if (r.findings.length === 0) trackEvent('check_no_finding');
    updateQuota();
    results.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ===== 유료 의향(fake door) ===== */
  function openFakeDoor(intent) {
    trackEvent(intent);
    $('fdPlan').textContent = INTENT_PLANS[intent] || '';
    var link = $('notifyLink');
    if (CONFIG.NOTIFY_FORM_URL) {
      link.href = CONFIG.NOTIFY_FORM_URL;
      link.hidden = false;
      $('notifyPending').hidden = true;
    } else {
      link.hidden = true;
      $('notifyPending').hidden = false;
    }
    link.setAttribute('data-intent', intent);
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }
  function closeFakeDoor() {
    if (typeof dialog.close === 'function') dialog.close(); else dialog.removeAttribute('open');
  }

  /* ===== 운영자 확인용 기록(주소 끝에 #stats) ===== */
  function renderStats() {
    var box = $('stats');
    if (location.hash !== '#stats') { box.hidden = true; return; }
    var counts = readJson(EVENTS_KEY, {});
    var rows = Object.keys(counts).sort().map(function (k) {
      return '<tr><th>' + ENGINE.escapeHtml(k) + '</th><td>' + counts[k] + '</td></tr>';
    }).join('');
    $('statsTable').innerHTML = rows || '<tr><td>기록 없음</td></tr>';
    box.hidden = false;
  }

  /* ===== 연결 ===== */
  function init() {
    $('checkedOn').textContent = DATA.CHECKED_ON;
    $('ruleCount').textContent = String(DATA.RULES.length);

    input.addEventListener('input', updateCharCount);
    runBtn.addEventListener('click', run);
    input.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') run();
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-example]'), function (btn) {
      btn.addEventListener('click', function () {
        var cat = btn.getAttribute('data-example');
        setCategory(cat);
        input.value = DATA.EXAMPLES[cat];
        updateCharCount();
        showMsg('예시 문구를 넣었습니다. [점검하기]를 눌러 보세요. 예시 그대로 점검하면 무료 횟수에서 빠지지 않습니다.');
        trackEvent('example_loaded_' + cat);
      });
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-intent]'), function (btn) {
      if (btn.id === 'notifyLink') return;
      btn.addEventListener('click', function () { openFakeDoor(btn.getAttribute('data-intent')); });
    });
    $('notifyLink').addEventListener('click', function () {
      trackEvent('notify_form_open');
    });
    $('fdClose').addEventListener('click', closeFakeDoor);

    window.addEventListener('hashchange', renderStats);

    updateQuota();
    updateCharCount();
    renderStats();
    trackEvent('page_view');

    var aud = landingAudience();
    if (aud) {
      $('audienceBanner').textContent = AUDIENCES[aud];
      $('audienceBanner').hidden = false;
      trackEvent('landing_' + aud);
    }
  }

  init();
})();
