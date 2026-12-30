import {chromium} from '../../.work_vocab/node_modules/playwright/index.mjs'
import assert from 'node:assert/strict'
const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true})
const page=await b.newPage({viewport:{width:1440,height:960}})
let errors=[]
page.on('console',msg=>{if(msg.type()==='error'&&!msg.text().includes('favicon'))console.log(msg.text())})
page.on('pageerror',e=>errors.push(String(e)))
page.setDefaultTimeout(6000)
const shot=async n=>{await page.waitForTimeout(300);await page.screenshot({path:'tests/'+n+'.png'})}
const click=t=>page.getByText(t,{exact:true}).first().click()
const act=(k,v='')=>page.locator('[data-do="'+k+'"]'+(v?'[data-v="'+v+'"]':'')).first().click()
const nav=async k=>{await page.locator('nav a[href="#'+k+'"]').click();await page.waitForTimeout(350)}
try{
 await page.goto('http://127.0.0.1:8792')
 await page.waitForSelector('.hero')
 await shot('home')
 if(!process.argv.includes('short')){
 await nav('words');await shot('word');await act('selfRate');await page.locator('.v-option').filter({hasNotText:'人民'}).first().click()
 await page.waitForTimeout(400)
 await nav('words');await act('wordMode','wrong')
 await page.waitForSelector('[data-do=wordMode][data-v=wrong].sel, [data-do=wordMode][data-v=wrong].active, [data-do=wordMode][data-v=wrong][aria-current=true]')
 await page.waitForSelector('#dictionary')
 assert.match(await page.locator('#dictionary').innerText(),/people/)
 await nav('test');await act('startQuiz');for(let i=0;i<80;i++)await act('quizAnswer','-1')
 await page.waitForSelector('.score')
 await nav('grammar');await shot('grammar');await nav('target');await act('practice','改错')
 await page.waitForSelector('[data-id="1"]');await page.fill('[data-id="1"]','C has');await act('submit');await page.waitForSelector('.score')
 await nav('read');await act('practice','阅读理解');await page.waitForSelector('.choices')
 await nav('write');await act('writeTab','translate');await page.waitForSelector('summary')
 await nav('exam');await act('newPaper');await page.waitForSelector('#counter')
 await act('import');await page.fill('#paste','1 A\n2 B\n61 C has');await act('parse')
 await page.waitForSelector('#q1 .sel');await shot('paper');await page.reload();await page.waitForSelector('#q1 .sel')
 assert.equal(await page.inputValue('[data-id="61"]'),'C has')
 await act('submit');await act('confirmPaper');await page.waitForTimeout(3800)
 await nav('history');await act('detail');await page.waitForSelector('#box .score');await actClose()
 await nav('plan');await shot('plan')
 }
 console.log('browser checks passed',errors);assert.equal(errors.length,0)
}catch(e){console.log(errors);await shot('failure');throw e}
finally{await b.close()}
async function actClose(){await page.locator('#close').click()}

