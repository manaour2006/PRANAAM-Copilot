import assert from "node:assert/strict";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core");
import { fileURLToPath } from "node:url";
import { createServer } from "./host.mjs";
const server = createServer(":memory:");
await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
let browser;
try {
  browser = await chromium.launch({channel:"msedge", headless:true, args:[
    "--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream",
    "--use-file-for-fake-audio-capture="+fileURLToPath(new URL("./voice-fixtures/fixture-0.wav",import.meta.url))+"%noloop"
  ]});
  const page=await browser.newPage();
  const actions=[];
  page.on("request",req=>{if(/\/(message|confirm)$/.test(req.url())) actions.push(req.postDataJSON());});
  await page.goto("http://127.0.0.1:"+server.address().port);
  await page.getByRole("button",{name:"Copilot",exact:true}).click();
  await page.getByRole("button",{name:"Mic",exact:true}).click();
  await page.getByText("Recording. Speak naturally, then click Stop.").waitFor();
  await page.waitForTimeout(3200);
  const response=page.waitForResponse(r=>r.url().endsWith("/transcribe"),{timeout:125000});
  await page.getByRole("button",{name:"Stop",exact:true}).click();
  const result=await (await response).json();
  assert.ok(result.success, JSON.stringify(result));
  const save=page.getByRole("button",{name:"Save change"});
  console.log("Recognized synthetic command",result); await save.waitFor();
  assert.equal(actions.length,1);
  assert.equal(actions[0].message,result.text);
  assert.equal(actions[0].channel,"voice");
  assert.equal(await page.locator("#cb-business").textContent(),"Sunrise Textiles");
  await page.getByText("Sunrise Fabrics",{exact:true}).waitFor();
  await save.click();
  await page.waitForFunction(()=>document.querySelector("#cb-business").textContent==="Sunrise Fabrics");
  console.log("Edge virtual microphone passed", browser.version(),result);
} finally {
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
