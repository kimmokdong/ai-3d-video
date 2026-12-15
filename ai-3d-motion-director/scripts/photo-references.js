'use strict';
// 프로젝트에 남긴 사진 대조 기록의 누락만 검사한다. 링크 열기와 실사 판정은 하지 않는다.
const fs = require('node:fs/promises');
const path = require('node:path');
const text = s => typeof s === 'string' && !!s.trim();

function sourceOK(row) {
  if (!text(row.source)) return false;
  if (row.kind === 'local-photo') return !/^\w+:\/\//i.test(row.source.trim());
  if (!['photo','street-view'].includes(row.kind)) return false;
  let url;
  try { url = new URL(row.source); } catch { return false; }
  if (!['http:', 'https:'].includes(url.protocol)) return false;
  // 흔한 검색 결과·썸네일 주소만 걸러 낸다. 원본 여부는 실제 출처에서 확인한다.
  if (/(^|\.)google\.[a-z.]+$/.test(url.hostname) && /^\/(search|imgres|images|url)(\/|$)/.test(url.pathname)) return false;
  if (row.kind === 'street-view' && /(^|\.)google\.[a-z.]+$/.test(url.hostname)
      && /^\/maps(?:\/|$)/.test(url.pathname) && !(
        url.searchParams.get('map_action') === 'pano' ||
        /!(1e1|1s|2e0)!|,\d+(?:\.\d+)?a,/.test(url.pathname)
      )) return false;
  return !/(^|\.)encrypted-tbn\d*\.gstatic\.com$/.test(url.hostname);
}

function inspectReferences(data) {
  const warnings = [];
  const targets = Array.isArray(data?.targets) ? [...new Set(data.targets.filter(text).map(s=>s.trim()))] : [];
  const rows = Array.isArray(data?.photos) ? data.photos : [];
  const observed = new Set(), compared = new Set();
  if (!targets.length || targets.length !== data.targets.length) warnings.push('targets에 대조할 대상을 빠짐없이 중복 없이 적으세요.');
  if (!rows.length) warnings.push('photos에 직접 관찰한 사진 기록이 없습니다.');
  if (!['google-images','alternative','offline'].includes(data?.search)) warnings.push('사진 검색 경로(search)를 확인하세요.');
  if (!['street-view','alternative','not-applicable'].includes(data?.location)) warnings.push('실제 장소 확인 방법(location)을 적으세요.');
  if ((['alternative','offline'].includes(data?.search) || data?.location === 'alternative') && !text(data.limitations))
    warnings.push('대체 경로나 오프라인 조사 사유와 확인하지 못한 범위를 limitations에 적으세요.');
  let street = false, online = false;
  for (const [index,row] of rows.entries()) {
    const target = text(row?.target) ? row.target.trim() : '';
    const missing = [];
    if (!targets.includes(target)) missing.push('대상');
    if (!sourceOK(row ?? {})) missing.push('사진 출처·종류');
    if (row?.kind !== 'local-photo' && !text(row?.query)) missing.push('검색어·위치');
    if (row?.opened !== true) missing.push('직접 열람');
    if (!text(row?.observation)) missing.push('관찰');
    if (!missing.length) {
      observed.add(target);
      if (row.kind === 'street-view') street = true;
      if (row.kind === 'photo') online = true;
    }
    if (!text(row?.application)) missing.push('적용');
    if (!text(row?.comparison)) missing.push('렌더 재비교');
    if (!missing.length) compared.add(target);
    else warnings.push('사진 '+(index+1)+'행 누락 또는 확인 필요 — '+missing.join(', '));
  }
  if (data?.location === 'street-view' && !street) warnings.push('거리뷰를 직접 본 위치와 관찰 기록이 없습니다.');
  if (data?.search === 'google-images' && !online) warnings.push('Google 이미지에서 찾아 열어 본 사진 출처와 관찰 기록이 없습니다.');
  if (data?.search === 'offline' && (online || street))
    warnings.push('오프라인 조사와 웹 열람 기록이 함께 있습니다. 실제로 사용한 조사 경로를 확인하세요.');
  const uncovered = targets.filter(t=>!compared.has(t));
  if (uncovered.length) warnings.push('사진 관찰부터 렌더 재비교까지 기록이 부족한 대상 — '+uncovered.join(', '));
  return {targets:targets.length, observed:observed.size, compared:compared.size, uncovered, warnings};
}

async function readReferences(project) {
  let data;
  try {
    data = JSON.parse((await fs.readFile(path.join(project,'photo-references.json'),'utf8')).replace(/^\uFEFF/,''));
  } catch (e) {
    const message = e.code === 'ENOENT' ? '사진 대조 기록이 없습니다.' : '사진 대조 파일의 접근 권한과 JSON 형식을 확인하세요.';
    return {targets:0,observed:0,compared:0,uncovered:[],warnings:[message]};
  }
  return inspectReferences(data);
}

module.exports = { inspectReferences, readReferences };
