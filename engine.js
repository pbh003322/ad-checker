/*
 * 점검 엔진: 문구와 카테고리를 받아 표현 사전(rules.js)과 맞춰 본다.
 * 네트워크를 쓰지 않는다. 브라우저와 node 양쪽에서 동작한다.
 */
(function (root) {
  'use strict';

  // 카테고리별 덮어쓰기(overrides)를 반영한 규칙 하나를 돌려준다.
  function resolveRule(rule, category) {
    var o = (rule.overrides && rule.overrides[category]) || {};
    return {
      id: rule.id,
      label: rule.label,
      matchType: rule.matchType,
      severity: o.severity || rule.severity,
      reason: o.reason || rule.reason,
      sources: o.sources || rule.sources,
      alternatives: o.alternatives || rule.alternatives
    };
  }

  // 정규식은 실행할 때마다 새로 만들어 lastIndex 가 남지 않게 한다.
  function freshRegex(pattern) {
    var flags = pattern.flags.indexOf('g') === -1 ? pattern.flags + 'g' : pattern.flags;
    return new RegExp(pattern.source, flags);
  }

  function findHits(text, pattern) {
    var re = freshRegex(pattern);
    var hits = [];
    var m;
    while ((m = re.exec(text)) !== null) {
      if (m[0].length === 0) { re.lastIndex++; continue; }
      var start = m.index;
      var word = m[0];
      if (m.groups && m.groups.hit) {
        start = m.index + m[0].lastIndexOf(m.groups.hit);
        word = m.groups.hit;
      }
      hits.push({ start: start, end: start + word.length, text: word });
    }
    return hits;
  }

  /**
   * check(text, category, data) -> { findings, highlights, notices }
   *  findings  : 걸린 규칙별 묶음 [{ rule, hits:[{start,end,text}] }] (원문 등장 순)
   *  highlights: 겹치지 않게 고른 하이라이트 구간 [{start,end,ruleId,severity}]
   */
  function check(text, category, data) {
    var findings = [];
    var all = [];
    data.RULES.forEach(function (rule) {
      if (rule.categories.indexOf(category) === -1) return;
      var hits = findHits(text, rule.pattern);
      if (!hits.length) return;
      var r = resolveRule(rule, category);
      findings.push({ rule: r, hits: hits, first: hits[0].start });
      hits.forEach(function (h) {
        all.push({ start: h.start, end: h.end, ruleId: r.id, severity: r.severity });
      });
    });

    findings.sort(function (a, b) {
      if (a.rule.severity !== b.rule.severity) return a.rule.severity === 'high' ? -1 : 1;
      return a.first - b.first;
    });

    // 겹치는 구간은 먼저 시작하고 더 긴 것을 남긴다. 같은 구간이면 high 우선.
    all.sort(function (a, b) {
      if (a.start !== b.start) return a.start - b.start;
      if (a.end !== b.end) return b.end - a.end;
      return a.severity === 'high' ? -1 : 1;
    });
    var highlights = [];
    var lastEnd = -1;
    all.forEach(function (h) {
      if (h.start >= lastEnd) { highlights.push(h); lastEnd = h.end; }
    });

    return {
      findings: findings,
      highlights: highlights,
      notices: (data.NOTICES && data.NOTICES[category]) || []
    };
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // 원문을 안전하게 이스케이프하면서 하이라이트 <mark> 를 끼운다.
  function highlightHtml(text, highlights) {
    var out = '';
    var pos = 0;
    highlights.forEach(function (h) {
      out += escapeHtml(text.slice(pos, h.start));
      out += '<mark class="hl hl-' + h.severity + '" data-rule="' + h.ruleId + '">' +
        escapeHtml(text.slice(h.start, h.end)) + '</mark>';
      pos = h.end;
    });
    out += escapeHtml(text.slice(pos));
    return out;
  }

  var api = { check: check, highlightHtml: highlightHtml, escapeHtml: escapeHtml, resolveRule: resolveRule };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.AdCheckEngine = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
