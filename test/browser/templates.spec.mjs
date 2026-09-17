// SPDX-License-Identifier: Apache-2.0
import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import fs from 'node:fs';
const statusPath='/_wr/v1/rooms/abcdefghijklmnopqrst/status';
for(const [id,port] of [['calm',18082],['ticket',18086],['card',18088]])test(`${id}: live template, position, estimate, localization and responsive states`,async({page,browserName})=>{
  const errors=[];let capturing=false;
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(!['error','warning'].includes(m.type()))return;if(capturing&&browserName==='webkit'&&m.text()==="Refused to apply a stylesheet because its hash, its nonce, or 'unsafe-inline' does not appear in the style-src directive of the Content Security Policy.")return;if(/Failed to load resource: the server responded with a status of 503/.test(m.text()))return;errors.push(m.text());});
  await page.goto(`http://127.0.0.1:${port}/shop/templates`);await expect(page.locator('body')).toHaveAttribute('data-template',id);await expect(page.locator('body')).toHaveAttribute('data-state','queued');await expect(page.locator('#position-value')).toHaveText(/약 [\d,]+번째/);
  let unavailable=false;
  await page.route('**'+statusPath,route=>route.fulfill({status:unavailable?503:202,contentType:'application/json',body:JSON.stringify(unavailable?{state:'unavailable'}:{state:'queued',usersAhead:12310,estimatedWaitSeconds:{min:180,max:300},admissionPaused:false,pollAfterMs:3000})}));
  await expect(page.locator('#position-value')).toHaveText('약 12,311번째');await expect(page.locator('#estimate')).toContainText('3~5분');
  expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);
  const dir='/tmp/wr-waiting-templates';fs.mkdirSync(dir,{recursive:true});
  for(const width of [1440,390,320]){
    await page.setViewportSize({width,height:960});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await expect(page.locator('#position-value')).toBeVisible();
    if(browserName==='chromium'&&width!==320){expect(errors).toEqual([]);capturing=true;await page.screenshot({path:`${dir}/${id}-${width}.png`,fullPage:true,caret:'initial'});capturing=false;}
  }
  await page.getByRole('combobox').selectOption('en');await expect(page.locator('#position-value')).toHaveText('About #12,311');await expect(page.locator('#estimate')).toContainText('3–5 min');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  unavailable=true;await expect(page.locator('body')).toHaveAttribute('data-state','unavailable',{timeout:10000});await expect(page.locator('#queue-position')).toBeHidden();await expect(page.getByRole('button',{name:'Check again',exact:true})).toBeVisible();expect(errors).toEqual([]);
});
