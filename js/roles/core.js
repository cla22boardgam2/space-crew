/* 직업(역할) 시스템 공통 부분
 *
 * 새 직업 추가 방법:
 *   1) js/roles/ 에 새 파일을 만들고 registerRole({...}) 을 부른다 (아래 항목 참고)
 *   2) index.html, host.html 에 <script src="js/roles/새파일.js"> 한 줄을 추가한다 (core.js 뒤, engine.js 앞)
 *
 * registerRole 항목
 *   id, name, icon, team('crew'|'impostor'|'neutral'), desc(설명)
 *   type      : 'active'(버튼으로 사용) | 'passive'(저절로 발동)
 *   target    : 'player'(가까운 사람) | 'body'(가까운 시체) | 'meeting'(회의 중 1명 고르기) | 'none'
 *   cooldown  : 다시 쓰기까지 걸리는 초, firstCooldown: 게임 시작·회의 뒤 첫 대기 초 (없으면 cooldown)
 *   uses      : 게임당 사용 횟수 (null 이면 제한 없음)
 *   harmful   : 중립 중 '해로운' 직업이면 true (보안요원이 잡으면 성공)
 *   btn, label: 능력 버튼의 아이콘과 글자
 *   use(api, me, action)        : 방장 엔진에서 능력을 처리. 성공하면 true
 *   onDeath(api, me, killer, opts) : 내가 탈락했을 때 (패시브). opts.bomb 이면 폭탄으로 탈락
 *   onEject(api, me)            : 내가 투표로 추방됐을 때. true 를 돌려주면 게임이 끝난 것
 *   그 밖의 표시: voteWeight(투표 수), vents(환풍구), quickFix(바로 수리), noKill(탈락시키기 못 씀), sabHalf,
 *     speed·vision·lightsVision(화면에서 이동 속도·시야 배율), bounty(현상금 목표), coWin(살아 있으면 함께 승리),
 *     alarm(근처 탈락 알림), ventLog(회의 때 환풍구 사용자 수)
 */
'use strict';

const ROLE_DEFS = {};
const TEAM_LABEL = { crew: '🧑‍🚀 크루원', impostor: '🔪 배신자', neutral: '🎭 중립' };
const ROLE_ORDER = [];

function registerRole(def) {
  ROLE_DEFS[def.id] = Object.assign({
    type: 'active', target: 'none', cooldown: 0, firstCooldown: null, uses: null,
    harmful: false, btn: '✨', label: '능력',
  }, def);
  ROLE_ORDER.push(def.id);
}
function roleDef(id) { return ROLE_DEFS[id] || null; }
function rolesOfTeam(team) { return ROLE_ORDER.map(id => ROLE_DEFS[id]).filter(r => r.team === team); }
// 수집가 목표: 전체 인원의 20%, 소수점은 올림, 최소 2개
function collectorGoal(n) { return Math.max(2, Math.ceil(n * 0.2)); }

// 대기실의 직업 설정 화면 (방장·선생님 공용). settings.jobs 에 꺼진 직업이 { id: false } 로 들어간다
function renderJobSettings(box, settings, onChange) {
  const off = settings.jobs || {};
  const sig = JSON.stringify(off) + '|' + settings.neutrals;
  if (box.dataset.sig === sig) return;
  box.dataset.sig = sig;
  box.innerHTML = '';
  const det = document.createElement('details');
  det.className = 'jobs-box';
  if (box.dataset.open) det.open = true;
  det.addEventListener('toggle', () => { box.dataset.open = det.open ? '1' : ''; });
  const onCount = ROLE_ORDER.filter(id => off[id] !== false).length;
  const sum = document.createElement('summary');
  sum.textContent = '🎭 직업 설정 (켜진 직업 ' + onCount + '개 / 중립 ' + settings.neutrals + '명)';
  det.appendChild(sum);
  const nl = document.createElement('label');
  nl.className = 'setrow';
  nl.innerHTML = '중립 인원 (6명 이상일 때) <select><option value="0">0명</option><option value="1">1명</option><option value="2">2명</option><option value="3">3명</option></select>';
  const sel = nl.querySelector('select');
  sel.value = String(settings.neutrals);
  sel.onchange = () => onChange({ neutrals: Number(sel.value) });
  det.appendChild(nl);
  ['crew', 'impostor', 'neutral'].forEach(team => {
    const h = document.createElement('div');
    h.className = 'jobs-team';
    h.textContent = TEAM_LABEL[team];
    det.appendChild(h);
    const g = document.createElement('div');
    g.className = 'jobs-grid';
    rolesOfTeam(team).forEach(r => {
      const l = document.createElement('label');
      l.title = r.desc;
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = off[r.id] !== false;
      cb.onchange = () => {
        const next = Object.assign({}, off);
        if (cb.checked) delete next[r.id]; else next[r.id] = false;
        onChange({ jobs: next });
      };
      l.appendChild(cb);
      l.appendChild(document.createTextNode(r.icon + ' ' + r.name));
      g.appendChild(l);
    });
    det.appendChild(g);
  });
  const hint = document.createElement('p');
  hint.className = 'hint';
  hint.innerHTML = '모든 학생이 직업을 하나씩 받아요. 켜진 직업이 사람보다 적으면 같은 직업이 겹칠 수 있어요. <a href="roles.html" target="_blank" style="color:var(--accent)">📖 직업 설명서</a>';
  det.appendChild(hint);
  box.appendChild(det);
}
