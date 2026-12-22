import {chromium} from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
const types={".html":"text/html",".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".css":"text/css",".m4a":"audio/mp4",".mp3":"audio/mpeg",".jpg":"image/jpeg"};
const root=path.resolve("dist");
const srv=http.createServer((req,res)=>{
 const file=path.resolve(root,"."+decodeURIComponent(new URL(req.url,"http://localhost").pathname));
 const target=file===root?path.join(root,"index.html"):file;
 if(!target.startsWith(root+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile()){res.writeHead(404);res.end();return;}
 res.setHeader("Content-Type",types[path.extname(target)]||"application/octet-stream");fs.createReadStream(target).pipe(res);
});
await new Promise(r=>srv.listen(18773,"127.0.0.1",r));
let browser;
try{
 browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),headless:true,args:["--no-sandbox"]});
 for(const viewport of [{width:1366,height:900},{width:390,height:844}]){
  const page=await browser.newPage({viewport});const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto("http://127.0.0.1:18773",{waitUntil:"networkidle"});
  await page.getByText("Grille dâ€™accords",{exact:true}).waitFor({timeout:15000});
  await page.getByRole("button",{name:"Expert",exact:true}).click();
  await page.getByRole("button",{name:"SimplifiÃ©",exact:true}).click();
  await page.getByRole("button",{name:"Rapport",exact:true}).click();
  await page.getByText("Validation V9.2",{exact:true}).waitFor();
  const overflow=await page.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
  console.log(JSON.stringify({viewport,overflow,errors}));
  if(errors.length || overflow.scroll>overflow.width)throw Error("Échec du contrôle d’interface");
  await page.close();
 }
}finally{await browser?.close();srv.close();}
