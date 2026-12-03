/*
 * ===== Firebase 설정 =====
 * 설치안내.md 의 순서대로 Firebase 프로젝트를 만든 뒤,
 * 아래 null 을 Firebase 콘솔에서 복사한 설정 객체로 바꿔 넣으세요.
 *
 * 예시)
 * window.FIREBASE_CONFIG = {
 *   apiKey: "AIza....",
 *   authDomain: "space-crew-xxxx.firebaseapp.com",
 *   databaseURL: "https://space-crew-xxxx-default-rtdb.asia-southeast1.firebasedatabase.app",
 *   projectId: "space-crew-xxxx",
 *   appId: "1:1234:web:abcd"
 * };
 *
 * null 로 두면 '로컬 테스트 모드'로 동작합니다.
 * (같은 컴퓨터, 같은 브라우저의 여러 탭끼리만 연결됩니다. 수업 전 혼자 시험해 볼 때 사용)
 */
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyCFVb0so9zPrQU1cWrAHHMHamd3-YzEb1g",
  authDomain: "space-crew-c8049.firebaseapp.com",
  databaseURL: "https://space-crew-c8049-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "space-crew-c8049",
  storageBucket: "space-crew-c8049.firebasestorage.app",
  messagingSenderId: "834772361571",
  appId: "1:834772361571:web:4063046a57a0a3d81e3356"
};

/* ===== 반별 서버 =====
 * 다른 선생님은 자기 Firebase 데이터베이스를 만든 뒤, 게임 주소 끝에 ?db=데이터베이스주소 를 붙여 쓴다.
 *   예) https://cla22boardgam2.github.io/space-crew/?db=myclass-default-rtdb.asia-southeast1.firebasedatabase.app
 * 한 번 이 주소로 열면 그 태블릿은 다음부터 주소 없이 열어도 같은 서버를 쓴다(기억).
 * ?db=default 로 열면 기억을 지우고 기본 서버로 돌아간다. 서버 주소 만들기는 setup.html 에서 안내.
 */
(function () {
  function normDb(v) {
    v = String(v || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    return /^[a-z0-9][a-z0-9-]*(\.[a-z0-9-]+)*\.(firebasedatabase\.app|firebaseio\.com)$/.test(v) ? v : null;
  }
  window.normDbHost = normDb;
  var q = null, saved = null;
  try { q = new URLSearchParams(location.search).get('db'); } catch (e) { }
  try { saved = localStorage.getItem('sc_db'); } catch (e) { }
  if (q === 'default') { saved = null; try { localStorage.removeItem('sc_db'); } catch (e) { } }
  else if (q && normDb(q)) { saved = normDb(q); try { localStorage.setItem('sc_db', saved); } catch (e) { } }
  if (saved && normDb(saved)) {
    window.CLASS_DB = normDb(saved);
    window.FIREBASE_CONFIG = { databaseURL: 'https://' + window.CLASS_DB };
  }
})();
