// SPDX-License-Identifier: Apache-2.0
import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {wizardHandler} from '../../scripts/local-wizard.mjs';
const token='t'.repeat(43),origin='http://127.0.0.1:18771';
for(const existing of [false,true])test(`local installer ${existing?'existing password preserved':'generate and download PG password'}`,async({page,browserName})=>{
  let state={phase:'idle'},submitted;
  const currentPassword='fixture-current-password';
  const server=http.createServer(wizardHandler({ui:path.resolve('build/admin-ui'),token,existing:()=>existing||Boolean(submitted),readPassword:()=>submitted?.password??currentPassword,status:()=>state,start:input=>{submitted=input;state={phase:'ready',message:'관리자 등록 준비 완료',setupURL:'https://127.0.0.1:19444/setup#installToken='+token};}}));
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(18771,'127.0.0.1',resolve);});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(['error','warning'].includes(m.type())&&!/404/.test(m.text()))errors.push(m.text());});
  try{
    await page.goto(origin+'/install#token='+token);
    await expect(page.getByRole('heading',{name:'Waiting Room 설치'})).toBeVisible();
    await expect(page).toHaveTitle('Waiting Room 설치 · NudgeOn Waiting Room');
    await expect(page).toHaveURL(origin+'/install');
    const download=page.waitForEvent('download');let password;
    if(existing){await page.getByRole('button',{name:'현재 PG 비밀번호 다운로드',exact:true}).click();password=currentPassword;}
    else{
      await page.getByRole('button',{name:'비밀번호 자동 생성',exact:true}).click();password=await page.getByLabel('PG 비밀번호',{exact:true}).inputValue();expect(password).toMatch(/^[a-f0-9]{64}$/);await expect(page.getByLabel('PG 비밀번호 확인',{exact:true})).toHaveValue(password);await expect(page.getByLabel('PG 비밀번호',{exact:true})).toHaveAttribute('type','password');
      await page.getByRole('button',{name:'PG 비밀번호 다운로드',exact:true}).click();
    }
    const file=await download;expect(file.suggestedFilename()).toBe('waiting-room-postgresql-password.txt');expect(fs.readFileSync(await file.path(),'utf8')).toContain('Password: '+password+'\n');
    expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);
    expect(await page.evaluate(()=>Object.keys(localStorage))).toEqual([]);expect(await page.evaluate(()=>Object.keys(sessionStorage))).toEqual([]);
    if(browserName==='chromium'){
      const dir='/tmp/wr-install-wizard';fs.mkdirSync(dir,{recursive:true});await page.screenshot({path:path.join(dir,existing?'existing-desktop.png':'pg-desktop.png'),fullPage:true});
      await page.setViewportSize({width:360,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:path.join(dir,existing?'existing-mobile.png':'pg-mobile.png'),fullPage:true});
    }
    if(!existing){await page.getByLabel('PG 비밀번호 확인',{exact:true}).fill('a-wrong-confirmation');await page.getByRole('button',{name:'설치 시작',exact:true}).click();await expect(page.getByRole('alert')).toHaveText('PG 비밀번호가 일치하지 않습니다.');expect(submitted).toBeUndefined();await page.getByLabel('PG 비밀번호 확인',{exact:true}).fill(password);}
    await page.getByRole('button',{name:existing?'기존 설치에서 계속':'설치 시작',exact:true}).click();await expect(page.getByRole('link',{name:'관리자 계정 만들기 · OTP 설정'})).toHaveAttribute('href',state.setupURL);
    expect(submitted).toEqual(existing?{totpEnabled:false}:{password,totpEnabled:false});expect(errors).toEqual([]);
  }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
