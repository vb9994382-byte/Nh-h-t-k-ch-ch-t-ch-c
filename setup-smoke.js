const { chromium } = require('playwright'); const fs=require('fs');
const OUT=process.env.OUT||'/tmp/claude-0/-home-claude/2d9e4e2d-2edf-555c-b2c1-56698a40e024/scratchpad';
(async()=>{
const b=await chromium.launch(); let fail=0;
const ok=(c,m)=>{if(!c){fail++;console.log('FAIL',m);}else console.log('ok',m);};
for(const [W,H] of [[844,390],[1280,720]]){
 for(const N of [3,6,10]){
  const pg=await b.newPage({viewport:{width:W,height:H},deviceScaleFactor:1});
  const errs=[];pg.on('pageerror',e=>errs.push(e.message));
  await pg.goto('http://localhost:8104/index.html'); await pg.waitForSelector('.su-menu');
  const tag=`${W}_${N}`;
  if(N===3) await pg.screenshot({path:`${OUT}/menu_${W}.png`});
  await pg.click('.su-mbtn >> nth=1'); await pg.waitForSelector('.meta-grid'); ok(true,'settings opens'); await pg.click('.meta-back'); await pg.waitForSelector('.su-menu-btns',{timeout:5000}); await pg.waitForTimeout(800);
  await pg.click('.su-mbtn >> nth=0'); await pg.waitForSelector('.su-factions');
  await pg.waitForTimeout(1200);
  // total stepper to N
  for(let i=3;i<N;i++) await pg.click('.su-tstep .su-sq >> nth=1');
  if(N===6){ await pg.click('.su-col:nth-child(2) .su-sq >> nth=0'); await pg.click('.su-col:nth-child(2) .su-sq >> nth=0');
    ok(await pg.isDisabled('.su-go'),'continue disabled w/o spy'); ok((await pg.textContent('.su-side .su-err')).length>3,'count error shown');
    await pg.screenshot({path:`${OUT}/factions_bad_${W}.png`});
    await pg.click('.su-tstep .su-sq >> nth=1'); await pg.click('.su-tstep .su-sq >> nth=1'); }
  await pg.screenshot({path:`${OUT}/factions_${tag}.png`});
  ok(!(await pg.isDisabled('.su-go')),'continue enabled '+tag);
  await pg.click('.su-go'); await pg.waitForSelector('.su-names');
  const inputs=pg.locator('.su-field input'); ok(await inputs.count()===N,'fields '+N);
  ok(await pg.isDisabled('.su-go'),'begin disabled empty');
  for(let i=0;i<N;i++) await inputs.nth(i).fill('Người '+String.fromCharCode(65+i));
  if(N===6){ await inputs.nth(1).fill('người a'); await pg.waitForTimeout(100); ok(await pg.isDisabled('.su-go'),'dup blocked'); ok((await pg.textContent('.su-form .su-err')).length>2,'dup msg');
    await inputs.nth(1).fill('x'.repeat(20)); ok(await pg.isDisabled('.su-go'),'too long blocked'); await inputs.nth(1).fill('Người B'); }
  await pg.screenshot({path:`${OUT}/names_${tag}.png`});
  ok(!(await pg.isDisabled('.su-go')),'begin enabled');
  await pg.click('.su-go'); await pg.waitForSelector('.su-handoff'); await pg.waitForTimeout(300);
  let sawNone=0;
  for(let i=0;i<N;i++){
    ok((await pg.textContent('.ho-name')).includes('Người '+String.fromCharCode(65+i)),'name '+i);
    await pg.screenshot({path:`${OUT}/ho_ready_${W}_${N}_${i}.png`});
    await pg.click('.ho-btn'); await pg.waitForSelector('.ho-word'); await pg.waitForFunction(()=>!document.querySelector('.ho-btn').classList.contains('hidden'));
    const w=await pg.textContent('.ho-word'); const none=await pg.locator('.ho-word--none').count();
    if(none){sawNone++;ok(w==='Không có từ nào được giao','outcast neutral');}
    if(i===0) await pg.screenshot({path:`${OUT}/ho_word_${W}.png`});
    if(i===1 && N===6){ // visibility hide
      await pg.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));});
      ok(!(await pg.evaluate(w=>document.body.innerText.includes(w),w)) ,'hidden clears word'); ok(await pg.textContent('.ho-card').then(t=>t.includes('Sẵn sàng')),'back to ready');
      await pg.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});});
      await pg.click('.ho-btn'); await pg.waitForFunction(()=>!document.querySelector('.ho-btn').classList.contains('hidden'));
    }
    const hint=await pg.textContent('.ho-hint'); ok(hint.includes('OK'),'hint');
    await pg.dblclick('.ho-btn'); 
    await pg.waitForTimeout(700);
    if(!none) ok(!(await pg.evaluate(w=>document.body.innerText.includes(w)||document.body.textContent.includes(w),w)),'word gone '+w);
    ok(!/Gián điệp|Chính diện|Kẻ bị/.test(await pg.evaluate(()=>document.querySelector('.su-handoff')?.textContent||'')),'no faction names');
  }
  await pg.waitForFunction(()=>SKCC.App.current()==='discussion',null,{timeout:5000}).then(()=>ok(true,'to discussion'),()=>ok(false,'to discussion'));
  ok(sawNone===(N>=7?1:0),'outcast count '+sawNone);
  ok(errs.length===0,'no page errors '+errs.join('|'));
  await pg.close();
 }
}
// exhausted dialog
const pg=await b.newPage({viewport:{width:844,height:390}});
await pg.goto('http://localhost:8104/index.html');await pg.waitForSelector('.su-menu');
await pg.evaluate(()=>{SKCC.Game.newGame=(o)=>({ok:false,error:'WORDS_EXHAUSTED',details:{difficulty:'medium'}});});
await pg.click('.su-mbtn >> nth=0');await pg.waitForSelector('.su-factions');await pg.waitForTimeout(1200);await pg.click('.su-go');
const ins=pg.locator('.su-field input');for(let i=0;i<3;i++)await ins.nth(i).fill('P'+i);
await pg.click('.su-go');await pg.waitForSelector('.su-dialog');await pg.screenshot({path:OUT+'/dialog.png'});
await pg.click('.su-dbox .btn >> nth=1');ok(await pg.locator('.su-dialog').count()===0,'cancel closes');
await b.close();console.log(fail?'FAILURES '+fail:'ALL OK');})();
