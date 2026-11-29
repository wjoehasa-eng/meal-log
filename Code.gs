/**
 * 식단·군것질 기록 — 비공개 구글 시트 백엔드 (Google Apps Script) v1.0.0
 * =========================================================================
 * 사진 한 장으로 하루 열량·식품 구성·군것질 습관을 누적하는 앱의 저장소입니다.
 *  · 모든 기록은 이 스프레드시트(비공개)에만 저장됩니다.
 *  · 피클(꿈동감동·모봉·희희파워)이 같은 시트에 줄을 더하고, 앱은 그 줄을 읽어 합산합니다.
 *  · 앱에서 직접 찍은 사진은 (설정에 Gemini 키를 넣은 경우) 앱 안에서 분석돼 이 시트로 들어옵니다.
 *
 * ■ 설치 (한 번만, 약 3분)
 *  1. 시트 「[비공개] 식단·군것질 기록」을 엽니다.
 *  2. 메뉴: 확장 프로그램 → Apps Script.
 *  3. ★ 먼저 왼쪽 위 프로젝트 이름을 「제목 없는 프로젝트」에서
 *     「[비공개] 식단·군것질 기록」으로 바꿉니다. (권한 승인 화면에서 이 이름으로 보입니다)
 *  4. 기본 Code.gs 내용을 모두 지우고 이 파일 내용을 그대로 붙여 넣고 저장(Ctrl+S).
 *  5. 편집기에서 함수 `setup` 을 한 번 실행 → 시간대·탭·기본 목표값을 준비합니다.
 *     (처음이면 권한 승인 창이 뜹니다. "고급 → (안전하지 않음)으로 이동 → 허용")
 *  6. 배포 → 새 배포 → 유형(⚙) = 웹 앱
 *       · 설명: 식단·군것질 기록 백엔드
 *       · 다음 사용자로 실행: 나
 *       · 액세스 권한: 모든 사용자   ← 앱(브라우저)에서 부르려면 반드시 이 값
 *     → 배포 → 웹 앱 URL(.../exec) 복사
 *  7. 앱 ⚙ 설정 → 「시트 연결」에 그 /exec 주소를 붙여 넣고 [연결].
 *     연결되면 주소창이 #s=... 로 바뀌고, 그 링크를 포털·북마크에 두면 다음부터 자동 연결됩니다.
 *
 *  ※ 코드를 고친 뒤에는 반드시 배포 → 배포 관리 → 수정(연필) → 버전: 새 버전 → 배포.
 *
 * ■ 시트 구성 (setup 이 자동으로 만듭니다)
 *  · 식단기록 : id | date | time | category | food_name | kcal | carbs_g | protein_g | fat_g | sugar_g | source | note | created_at
 *      date=YYYY-MM-DD / time=HH:MM / category=아침·점심·저녁·군것질·음료
 *      source=피클-꿈동감동·피클-모봉·피클-희희파워·웹앱-AI·웹앱-수동
 *      note=추정 근거·양 메모 / created_at=ISO 문자열
 *      id 는 비워 두면 이 스크립트가 자동으로 채워 줍니다(같은 id 는 덮어쓰기).
 *  · 설정     : key | value  (daily_kcal_goal, carbs_goal_g, protein_goal_g, fat_goal_g, sugar_goal_g, snack_kcal_limit)
 *      ※ Gemini API 키는 앱을 쓰는 기기(브라우저)에만 저장하며 이 시트에는 쓰지 않습니다.
 *  · 백업     : saved_at | chunk | json  (앱의 [시트에 백업] 이 전체 기록을 JSON으로 나눠 저장)
 *
 * ■ API (브라우저는 JSONP GET, 큰 저장은 text/plain POST 로 부릅니다)
 *  ?action=ping                      연결 확인 → {ok, version, now, sheet, timezone}
 *  ?action=load                      전체 읽기 → {ok, version, records:[...], settings:{...}}
 *  ?action=saveRecord  {record}      한 건 저장(없으면 추가, 있으면 덮어쓰기)
 *  ?action=saveRecords {records}     여러 건 저장(가져오기용, 최대 500건)
 *  ?action=deleteRecord {id}         한 건 삭제
 *  ?action=saveSettings {settings}   목표값 저장(허용된 key 만)
 *  ?action=backup      {json}        전체 JSON을 「백업」 탭에 저장(최근 10개 보관)
 *  ?callback=함수이름                 JSONP 로 감싸서 응답
 *
 * ■ 피클이 기록을 넣는 방법 (가장 간단)
 *  시트 「식단기록」 탭에 한 줄 추가하면 됩니다. id 는 비워도 되고, created_at 도 비워도 됩니다.
 *  또는 GET 으로: {exec}?action=saveRecord&d={"date":"2026-11-29","time":"15:10","category":"군것질",
 *                "food_name":"아메리카노","kcal":10,"carbs_g":2,"protein_g":0,"fat_g":0,"sugar_g":0,
 *                "source":"피클-모봉","note":"1잔(355ml) 추정"}
 *
 * ■ 안전장치
 *  · 쓰기는 LockService 로 한 번에 하나씩 처리합니다(여러 피클이 동시에 넣어도 줄이 섞이지 않습니다).
 *  · saveRecord 는 같은 id 를 덮어쓸 뿐, 다른 줄을 지우거나 통째로 바꾸지 않습니다.
 *  · saveSettings 는 허용 목록(WHITELIST) 밖의 key 를 무시합니다(gemini_api_key 등 민감값 보호).
 *
 * ■ 개인정보
 *  이 스크립트는 사용자 본인의 스프레드시트만 다룹니다.
 *  웹 앱 주소(.../exec)를 아는 사람은 이 시트의 기록을 읽고 쓸 수 있으니 주소는 비공개로 두세요.
 */

/** 스프레드시트 ID. 시트에 붙인(컨테이너 바인딩) 스크립트라면 비워 두세요. */
var SHEET_ID = '';

var BACKEND_VERSION = '1.0.0';

var TABS = { records: '식단기록', settings: '설정', backup: '백업' };

var HEADERS = {
  records: ['id', 'date', 'time', 'category', 'food_name', 'kcal', 'carbs_g', 'protein_g', 'fat_g', 'sugar_g', 'source', 'note', 'created_at'],
  settings: ['key', 'value'],
  backup: ['saved_at', 'chunk', 'json']
};

var DEFAULT_SETTINGS = [
  ['daily_kcal_goal', '2500'],
  ['carbs_goal_g', '330'],
  ['protein_goal_g', '120'],
  ['fat_goal_g', '70'],
  ['sugar_goal_g', '50'],
  ['snack_kcal_limit', '300'],
  ['app_title', '식단 기록']
];

/** 설정 탭에 저장을 허용하는 key (민감값·임의 키 차단) */
var SETTINGS_WHITELIST = ['daily_kcal_goal', 'carbs_goal_g', 'protein_goal_g', 'fat_goal_g', 'sugar_goal_g', 'snack_kcal_limit', 'app_title'];

var MAX_RECORDS = 20000;
var MAX_BATCH = 500;
var BACKUP_CHUNK = 45000;   // 셀 하나에 들어가는 글자 수 한도(50,000)보다 작게
var BACKUP_KEEP = 10;

var CATS = ['아침', '점심', '저녁', '군것질', '음료'];
var SOURCES = ['피클-꿈동감동', '피클-모봉', '피클-희희파워', '웹앱-AI', '웹앱-수동'];

/* ------------------------------------------------------------------ 라우팅 */

function doGet(e) {
  var p = (e && e.parameter) || {};
  var cb = p.callback || '';
  var action = p.action || 'ping';
  var req = {};
  if (p.d) {
    try {
      req = JSON.parse(p.d);
    } catch (err) {
      return out_({ ok: false, error: '요청 내용(d)을 읽지 못했습니다.' }, cb);
    }
  }
  Object.keys(p).forEach(function (k) {
    if (k === 'd' || k === 'callback' || k === 'action') return;
    if (!(k in req)) req[k] = p[k];
  });
  return handle_(action, req, cb);
}

function doPost(e) {
  var body = {};
  try {
    if (e && e.postData && e.postData.contents) body = JSON.parse(e.postData.contents);
  } catch (err) {
    return out_({ ok: false, error: 'POST 본문을 읽지 못했습니다.' }, '');
  }
  return handle_(body.action || 'ping', body, body.callback || '');
}

function handle_(action, req, cb) {
  var lock = null;
  var readOnly = (action === 'ping' || action === 'status');
  try {
    if (!readOnly) {
      lock = LockService.getScriptLock();
      lock.waitLock(25000);
    }
    setup_();
    switch (action) {
      case 'ping': return out_(ping_(), cb);
      case 'status': return out_(ping_(), cb);
      case 'load': return out_(load_(), cb);
      case 'saveRecord': return out_(saveRecord_(req), cb);
      case 'addRecord': return out_(saveRecord_(req), cb);
      case 'saveRecords': return out_(saveRecords_(req), cb);
      case 'deleteRecord': return out_(deleteRecord_(req), cb);
      case 'saveSettings': return out_(saveSettings_(req), cb);
      case 'backup': return out_(backup_(req), cb);
      default: return out_({ ok: false, error: '알 수 없는 요청: ' + action }, cb);
    }
  } catch (err) {
    return out_({ ok: false, error: String((err && err.message) || err) }, cb);
  } finally {
    if (lock) { try { lock.releaseLock(); } catch (e2) {} }
  }
}

/** callback이 있으면 JSONP(스크립트)로, 없으면 JSON으로 응답합니다. */
function out_(obj, cb) {
  var body = JSON.stringify(obj);
  if (cb && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(cb)) {
    return ContentService
      .createTextOutput(cb + '(' + body + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService
    .createTextOutput(body)
    .setMimeType(ContentService.MimeType.JSON);
}

/* ------------------------------------------------------------------ 시트 준비 */

function ss_() {
  if (SHEET_ID) return SpreadsheetApp.openById(SHEET_ID);
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (!active) throw new Error('스프레드시트를 찾지 못했습니다. SHEET_ID를 채워 주세요.');
  return active;
}

function sheet_(name, headers) {
  var ss = ss_();
  var sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setBackground('#f1f3f4');
    sh.setFrozenRows(1);
  } else {
    ensureColumns_(sh, headers);
    if (sh.getFrozenRows() === 0) sh.setFrozenRows(1);
  }
  return sh;
}

/** 기존 시트에 없던 열을 지금 열 끝에 덧붙입니다. 있던 열과 그 순서는 건드리지 않습니다. */
function ensureColumns_(sh, headers) {
  var last = Math.max(1, sh.getLastColumn());
  var row = sh.getRange(1, 1, 1, Math.max(last, headers.length)).getValues()[0];
  var have = {};
  for (var i = 0; i < row.length; i++) {
    var k = String(row[i] || '').trim();
    if (k) have[k] = true;
  }
  var missing = [];
  for (var j = 0; j < headers.length; j++) if (!have[headers[j]]) missing.push(headers[j]);
  if (!missing.length) return sh;
  sh.getRange(1, last + 1, 1, missing.length).setValues([missing]).setFontWeight('bold').setBackground('#f1f3f4');
  return sh;
}

/** 1행 머리말을 읽어 '열 이름 → 0부터 시작하는 열 번호' 지도를 만듭니다. 없는 열은 -1. */
function headerMap_(sh, headers) {
  var width = Math.max(1, sh.getLastColumn(), headers.length);
  var row = sh.getRange(1, 1, 1, width).getValues()[0];
  var map = {};
  for (var i = 0; i < row.length; i++) {
    var k = String(row[i] || '').trim();
    if (k) map[k] = i;
  }
  for (var j = 0; j < headers.length; j++) if (!(headers[j] in map)) map[headers[j]] = -1;
  return map;
}

function cell_(r, map, name) {
  var i = map[name];
  return (i >= 0 && i < r.length) ? r[i] : '';
}

function setup_() {
  var ss = ss_();
  try {
    if (String(ss.getSpreadsheetTimeZone() || '') !== 'Asia/Seoul') ss.setSpreadsheetTimeZone('Asia/Seoul');
  } catch (e) {}
  sheet_(TABS.records, HEADERS.records);
  var ssh = sheet_(TABS.settings, HEADERS.settings);
  if (ssh.getLastRow() < 2) {
    ssh.getRange(2, 1, DEFAULT_SETTINGS.length, 2).setValues(DEFAULT_SETTINGS);
  } else {
    // 빠진 기본 key 만 채웁니다(사용자가 고친 값은 그대로).
    var have = {};
    var rows = ssh.getRange(2, 1, ssh.getLastRow() - 1, 1).getValues();
    rows.forEach(function (r) { var k = String(r[0] || '').trim(); if (k) have[k] = true; });
    var add = DEFAULT_SETTINGS.filter(function (p) { return !have[p[0]]; });
    if (add.length) ssh.getRange(ssh.getLastRow() + 1, 1, add.length, 2).setValues(add);
  }
  sheet_(TABS.backup, HEADERS.backup);
}

/** 편집기에서 직접 실행해 시트를 준비할 때 사용합니다. */
function setup() {
  setup_();
  return ping_();
}

function ping_() {
  var ss = ss_();
  return {
    ok: true,
    version: BACKEND_VERSION,
    now: new Date().toISOString(),
    sheet: ss.getName(),
    timezone: ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone()
  };
}

/* ------------------------------------------------------------------ 읽기 */

function load_() {
  var ss = ss_();
  var sh = sheet_(TABS.records, HEADERS.records);
  repairIds_(sh);
  return {
    ok: true,
    version: BACKEND_VERSION,
    now: new Date().toISOString(),
    records: readRecords_(sh),
    settings: readSettings_(ss)
  };
}

/** id 가 비어 있는 줄(손으로 추가한 줄)에 id 를 채워 넣습니다. 그래야 앱이 같은 줄을 계속 같은 기록으로 봅니다. */
function repairIds_(sh) {
  var map = headerMap_(sh, HEADERS.records);
  var idCol = map['id'];
  if (idCol < 0 || sh.getLastRow() < 2) return;
  var n = sh.getLastRow() - 1;
  var ids = sh.getRange(2, idCol + 1, n, 1).getValues();
  var changed = false;
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0] || '').trim()) continue;
    ids[i][0] = newId_();
    changed = true;
  }
  if (changed) sh.getRange(2, idCol + 1, n, 1).setValues(ids);
}

function readRecords_(sh) {
  var out = [];
  if (!sh || sh.getLastRow() < 2) return out;
  var map = headerMap_(sh, HEADERS.records);
  var width = Math.max(1, sh.getLastColumn());
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, width).getValues();
  rows.forEach(function (r) {
    var id = String(cell_(r, map, 'id') || '').trim();
    if (!id) return;
    var food = String(cell_(r, map, 'food_name') || '').trim();
    if (!food) return;   // 음식 이름이 없는 줄은 빈 줄로 봅니다
    out.push({
      id: id,
      date: dateText_(cell_(r, map, 'date')),
      time: timeText_(cell_(r, map, 'time')),
      category: String(cell_(r, map, 'category') || '').trim(),
      food_name: food,
      kcal: num_(cell_(r, map, 'kcal')),
      carbs_g: num_(cell_(r, map, 'carbs_g')),
      protein_g: num_(cell_(r, map, 'protein_g')),
      fat_g: num_(cell_(r, map, 'fat_g')),
      sugar_g: num_(cell_(r, map, 'sugar_g')),
      source: String(cell_(r, map, 'source') || '').trim(),
      note: String(cell_(r, map, 'note') || '').trim(),
      created_at: isoText_(cell_(r, map, 'created_at'))
    });
  });
  return out;
}

function readSettings_(ss) {
  var sh = ss.getSheetByName(TABS.settings);
  var out = {};
  if (!sh || sh.getLastRow() < 2) return out;
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues();
  rows.forEach(function (r) {
    var k = String(r[0] || '').trim();
    if (k) out[k] = String(r[1] == null ? '' : r[1]);
  });
  return out;
}

/* ------------------------------------------------------------------ 저장/삭제 */

function saveRecord_(req) {
  var rec = req.record || req;
  if (!rec || typeof rec !== 'object') return { ok: false, error: '기록이 없습니다.' };
  var food = String(rec.food_name || '').trim();
  if (!food) return { ok: false, error: '음식 이름(food_name)이 없습니다.' };
  var sh = sheet_(TABS.records, HEADERS.records);
  var map = headerMap_(sh, HEADERS.records);
  var width = recordWidth_(map);

  var id = String(rec.id || '').trim();
  var row = 0;
  if (id) {
    row = findRow_(sh, id, map);
  } else {
    id = newId_();
  }

  var values = recordRow_(rec, map, width, id);
  if (row > 0) {
    sh.getRange(row, 1, 1, width).setValues([values]);
  } else {
    if (sh.getLastRow() >= MAX_RECORDS + 1) return { ok: false, error: '기록이 너무 많습니다(최대 ' + MAX_RECORDS + '건).' };
    sh.getRange(sh.getLastRow() + 1, 1, 1, width).setValues([values]);
  }
  return { ok: true, id: id };
}

function recordRow_(rec, map, width, id) {
  var values = new Array(width);
  for (var i = 0; i < width; i++) values[i] = '';
  function put(name, v) { var i = map[name]; if (i >= 0 && i < width) values[i] = v; }
  put('id', String(id || ''));
  put('date', String(rec.date || todayStr_()).slice(0, 10));
  put('time', String(rec.time || '').slice(0, 5));
  put('category', String(rec.category || '군것질'));
  put('food_name', String(rec.food_name || '').slice(0, 120));
  put('kcal', num_(rec.kcal));
  put('carbs_g', num_(rec.carbs_g));
  put('protein_g', num_(rec.protein_g));
  put('fat_g', num_(rec.fat_g));
  put('sugar_g', num_(rec.sugar_g));
  put('source', String(rec.source || '웹앱-수동'));
  put('note', String(rec.note || '').slice(0, 400));
  put('created_at', String(rec.created_at || new Date().toISOString()));
  return values;
}

function recordWidth_(map) {
  var w = 1;
  for (var i = 0; i < HEADERS.records.length; i++) {
    var idx = map[HEADERS.records[i]];
    if (idx >= 0) w = Math.max(w, idx + 1);
  }
  return w;
}

function findRow_(sh, id, map) {
  if (map['id'] < 0 || sh.getLastRow() < 2) return 0;
  var n = sh.getLastRow() - 1;
  var ids = sh.getRange(2, map['id'] + 1, n, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0] || '').trim() === String(id)) return i + 2;
  }
  return 0;
}

function saveRecords_(req) {
  var list = req.records;
  if (!Array.isArray(list)) return { ok: false, error: 'records 배열이 없습니다.' };
  if (list.length > MAX_BATCH) return { ok: false, error: '한 번에 ' + MAX_BATCH + '건까지만 저장할 수 있습니다.' };
  var sh = sheet_(TABS.records, HEADERS.records);
  var map = headerMap_(sh, HEADERS.records);
  var width = recordWidth_(map);
  var added = 0, updated = 0, skipped = 0;
  var index = {};
  if (map['id'] >= 0 && sh.getLastRow() >= 2) {
    var ids = sh.getRange(2, map['id'] + 1, sh.getLastRow() - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      var k = String(ids[i][0] || '').trim();
      if (k) index[k] = i;
    }
  }
  var rows = [];
  list.forEach(function (rec) {
    if (!rec || !String(rec.food_name || '').trim()) { skipped++; return; }
    var id = String(rec.id || '').trim() || newId_();
    var values = recordRow_(rec, map, width, id);
    var at = index[id];
    if (typeof at === 'number') {
      sh.getRange(at + 2, 1, 1, width).setValues([values]);
      updated++;
    } else {
      rows.push(values);
      added++;
    }
  });
  if (rows.length) {
    if (sh.getLastRow() + rows.length > MAX_RECORDS + 1) return { ok: false, error: '기록이 너무 많습니다(최대 ' + MAX_RECORDS + '건).' };
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, width).setValues(rows);
  }
  return { ok: true, added: added, updated: updated, skipped: skipped };
}

function deleteRecord_(req) {
  var id = String(req.id || (req.record && req.record.id) || '').trim();
  if (!id) return { ok: false, error: '삭제할 기록 id가 없습니다.' };
  var sh = sheet_(TABS.records, HEADERS.records);
  var map = headerMap_(sh, HEADERS.records);
  var row = findRow_(sh, id, map);
  if (row > 0) sh.deleteRow(row);
  return { ok: true, id: id, deleted: row > 0 };
}

function saveSettings_(req) {
  var s = req.settings || req;
  if (!s || typeof s !== 'object') return { ok: false, error: '설정 값이 없습니다.' };
  var sh = sheet_(TABS.settings, HEADERS.settings);
  var map = headerMap_(sh, HEADERS.settings);
  var keyCol = map['key'], valCol = map['value'];
  if (keyCol < 0 || valCol < 0) return { ok: false, error: '설정 탭의 key/value 열을 찾지 못했습니다.' };
  var last = Math.max(2, sh.getLastRow());
  var rows = sh.getRange(1, 1, last, Math.max(keyCol, valCol) + 1).getValues();
  var at = {};
  for (var i = 1; i < rows.length; i++) {
    var k = String(rows[i][keyCol] || '').trim();
    if (k) at[k] = i + 1;
  }
  var saved = [], ignored = [];
  var append = [];
  Object.keys(s).forEach(function (k) {
    if (SETTINGS_WHITELIST.indexOf(k) < 0) { ignored.push(k); return; }
    var v = String(s[k] == null ? '' : s[k]).slice(0, 200);
    if (at[k]) {
      sh.getRange(at[k], valCol + 1, 1, 1).setValues([[v]]);
    } else {
      append.push([k, v]);
    }
    saved.push(k);
  });
  if (append.length) {
    var base = sh.getLastRow() + 1;
    append.forEach(function (p, idx) {
      sh.getRange(base + idx, keyCol + 1).setValue(p[0]);
      sh.getRange(base + idx, valCol + 1).setValue(p[1]);
    });
  }
  return { ok: true, saved: saved, ignored: ignored };
}

/* ------------------------------------------------------------------ 백업 */

function backup_(req) {
  var json = String(req.json || '');
  if (!json) return { ok: false, error: '백업 내용(json)이 없습니다.' };
  if (json.length > 4000000) return { ok: false, error: '백업 내용이 너무 큽니다.' };
  var sh = sheet_(TABS.backup, HEADERS.backup);
  var savedAt = req.saved_at || new Date().toISOString();
  var chunks = [];
  for (var i = 0; i < json.length; i += BACKUP_CHUNK) chunks.push(json.slice(i, i + BACKUP_CHUNK));
  if (!chunks.length) chunks.push('');
  var rows = chunks.map(function (c, idx) { return [savedAt, idx + 1, c]; });
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, 3).setValues(rows);
  trimBackups_(sh);
  return { ok: true, saved_at: savedAt, chunks: chunks.length, chars: json.length };
}

/** 최근 BACKUP_KEEP 개 백업만 남기고 오래된 백업 줄을 지웁니다. */
function trimBackups_(sh) {
  if (sh.getLastRow() < 2) return;
  var n = sh.getLastRow() - 1;
  var vals = sh.getRange(2, 1, n, 1).getValues();
  var order = [], seen = {};
  for (var i = 0; i < vals.length; i++) {
    var k = String(vals[i][0] || '');
    if (!seen[k]) { seen[k] = []; order.push(k); }
    seen[k].push(i + 2);
  }
  var dropKeys = order.slice(0, Math.max(0, order.length - BACKUP_KEEP));
  var dropRows = [];
  dropKeys.forEach(function (k) { dropRows = dropRows.concat(seen[k]); });
  dropRows.sort(function (a, b) { return b - a; }).forEach(function (r) { sh.deleteRow(r); });
}

/* ------------------------------------------------------------------ 작은 도구 */

function newId_() {
  return 'ml_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
}

function num_(v) {
  if (v === null || v === undefined || v === '') return 0;
  var s = String(v).replace(/[^0-9.\-]/g, '');
  var n = Number(s);
  return isFinite(n) ? n : 0;
}

function toText_(v) {
  if (v === null || v === undefined) return '';
  if (Object.prototype.toString.call(v) === '[object Date]') {
    return Utilities.formatDate(v, Session.getScriptTimeZone() || 'Asia/Seoul', 'yyyy-MM-dd HH:mm');
  }
  return String(v).trim();
}

function tz_() {
  return Session.getScriptTimeZone() || 'Asia/Seoul';
}

/** 날짜 칸 → 'YYYY-MM-DD'. 시트가 날짜 값으로 바꿔 둔 경우도 있어 날짜 타입을 따로 살립니다. */
function dateText_(v) {
  if (v === null || v === undefined || v === '') return '';
  if (Object.prototype.toString.call(v) === '[object Date]') return Utilities.formatDate(v, tz_(), 'yyyy-MM-dd');
  var s = String(v).trim();
  var m = s.match(/(\d{4})[-.\/](\d{1,2})[-.\/](\d{1,2})/);
  if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  return s.slice(0, 10);
}

/** 시각 칸 → 'HH:MM'. '15:10' 이 시트에서 시간 값(1899-12-31 15:10)으로 바뀌어도 시각만 꺼냅니다. */
function timeText_(v) {
  if (v === null || v === undefined || v === '') return '';
  if (Object.prototype.toString.call(v) === '[object Date]') return Utilities.formatDate(v, tz_(), 'HH:mm');
  var s = String(v).trim();
  var m = s.match(/(\d{1,2})[:시](\d{2})/);
  if (m) return ('0' + m[1]).slice(-2) + ':' + m[2];
  if (/^\d{1,2}$/.test(s)) return ('0' + s).slice(-2) + ':00';
  return s.slice(0, 5);
}

function isoText_(v) {
  if (v === null || v === undefined || v === '') return '';
  if (Object.prototype.toString.call(v) === '[object Date]') return new Date(v.getTime()).toISOString();
  return String(v).trim();
}

function todayStr_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Seoul', 'yyyy-MM-dd');
}
