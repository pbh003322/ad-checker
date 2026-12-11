/*
 * [분석 도구 연결 위치] Google 애널리틱스 4(GA4) 무료 계정의 '측정 ID'를 아래 따옴표 안에 넣으면 켜진다.
 * 비어 있으면 아무것도 하지 않는다(외부로 나가는 요청 없음).
 * index.html의 보안 설정은 이미 애널리틱스 주소를 허용해 두었으므로, ID만 넣으면 된다.
 *
 * 분석 도구로 보내는 것은 이벤트 이름(예: check_run, intent_pdf_4900)뿐이다.
 * 사용자가 붙여 넣은 문구는 보내지 않는다.
 */
(function () {
  'use strict';

  var GA_MEASUREMENT_ID = 'G-0F9TPXL02V';

  if (!GA_MEASUREMENT_ID) return;

  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', GA_MEASUREMENT_ID);

  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GA_MEASUREMENT_ID);
  document.head.appendChild(s);

  // 분석 도구를 켠 경우에만 하단에 쿠키 사용 안내를 보여 준다.
  document.addEventListener('DOMContentLoaded', function () {
    var n = document.getElementById('gaNotice');
    if (n) n.hidden = false;
  });
})();
