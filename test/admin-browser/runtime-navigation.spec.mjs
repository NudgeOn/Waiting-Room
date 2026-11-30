// SPDX-License-Identifier: Apache-2.0
import path from 'node:path';
import {test,expect} from '@playwright/test';
import {newRoom} from '../../apps/admin/src/control-api.js';

test('runtime retry, draft and missing rooms, and drain confirmation', async ({page}) => {
  const origin = 'https://console.test';
  const room = {...newRoom(), id:'sale', name:'판매', hostname:'shop.example.test', active:true};
  const runtime = {revision:1, epoch:1, mode:'HOLD', limits:room.limits, eventState:'none'};
  const actions = [];
  const errors = [];
  let failDraft = true, published = false, eventReads = 0;
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => sessionStorage.setItem('wr.admin.csrf.v1','t'.repeat(43)));
  await page.route(origin+'/**', async route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === '/lab-info') return route.fulfill({json:{persistent:true, draftAuthoring:true}});
    if (pathname.startsWith('/assets/')) return route.fulfill({path:path.join('build/admin-ui',pathname)});
    if (!pathname.startsWith('/api/')) return route.fulfill({path:'build/admin-ui/index.html'});
    switch (pathname.slice('/api/admin/v1'.length)) {
      case '/auth/me': return route.fulfill({json:{userId:'operator', capabilities:[{action:'runtime.operate'}]}});
      case '/config/draft':
        if (failDraft) return route.fulfill({status:503, json:{}});
        return route.fulfill({headers:{'X-WR-Config-State':'draft-only'}, json:{revision:1, rooms:[room]}});
      case '/config/delivery': {
        const metrics = {roomId:room.id, mode:runtime.mode, revision:1, epoch:1, waiting:0, ready:0, leases:0};
        const nodes = ['gateway','coordinator'].map(id => ({
          id, fresh:true, observedAt:new Date().toISOString(), generation:1, rooms:[metrics],
        }));
        return route.fulfill({json:{state:'applied', revision:1, generation:1, nodes,
          config:{rooms:published?[room]:[]}, runtimes:published?[{roomId:room.id,runtime}]:[]}});
      }
      case '/rooms/sale/runtime':
        actions.push(route.request().postDataJSON().action);
        return route.fulfill({json:{}});
      case '/rooms/sale/events':
      case '/rooms/missing/events':
        eventReads++;
        return route.fulfill({json:{items:[]}});
      default: return route.fulfill({status:404,json:{}});
    }
  });
  await page.goto(origin+'/dashboard/runtime');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('heading',{name:'서비스에 적용',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'새 대기열 만들기'})).toHaveCount(0);
  failDraft = false;
  await page.getByRole('button',{name:'다시 불러오기'}).click();
  await expect(page.getByRole('heading',{name:'저장한 설정을 서비스에 적용'})).toBeVisible();
  await expect(page.getByText('현재 적용된 설정 확인 완료',{exact:true})).toBeVisible();
  await page.goto(origin+'/rooms/sale/schedule');
  await expect(page.getByRole('heading',{name:'아직 적용하지 않은 대기열입니다.'})).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.goto(origin+'/rooms/missing/operations');
  await expect(page.getByRole('heading',{name:'이 대기열을 찾을 수 없습니다.'})).toBeVisible();
  expect(eventReads).toBe(0);
  published = true;
  await page.goto(origin+'/auth/login');
  await expect(page).toHaveURL(origin+'/');
  const guide=page.getByRole('navigation',{name:'운영 시작 순서'});
  await guide.getByRole('link',{name:/3. 입장 시작/}).click();
  await expect(page).toHaveURL(origin+'/dashboard/admissions');
  await expect(page.getByRole('heading',{name:'입장 운영',exact:true})).toBeVisible();
  await expect(page.getByRole('heading',{name:'저장한 설정을 서비스에 적용'})).toHaveCount(0);
  await page.getByRole('button',{name:/판매/}).click();
  await expect(page).toHaveURL(origin+'/rooms/sale/operations');
  const drain = page.getByRole('button',{name:'남은 사람 입장 후 종료',exact:true});
  await expect(drain).toBeEnabled();
  await drain.click();
  const dialog=page.getByRole('dialog');
  await expect(dialog).toContainText('대기열 보호가 자동으로 꺼집니다');
  await dialog.getByRole('button',{name:'취소'}).click();
  expect(actions).toEqual([]);
  await drain.click();
  await dialog.getByRole('button',{name:'확인하고 종료'}).click();
  await expect.poll(()=>actions).toEqual(['safe-drain']);
  expect(errors).toEqual([]);
});
