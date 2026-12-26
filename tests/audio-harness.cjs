const fs=require('fs'),path=require('path'),http=require('http');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
exports.start=async({intro=false,launchArgs=[],tool='metronome',onboarding=false}={})=>{
 let server,url=process.env.TEST_URL;
 if(!url){server=http.createServer((req,res)=>{const root=path.resolve(__dirname,'..');let file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(file===root)file=path.join(root,'index.html');if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}if(new URL(req.url,'http://localhost').pathname==='/previous'){res.setHeader('Content-Type','text/html');res.end('<title>Previous</title>Previous');return;}fs.readFile(file,(e,b)=>{if(e){res.writeHead(404).end();return;}res.setHeader('Content-Type',file.endsWith('.html')?'text/html':file.endsWith('.wav')?'audio/wav':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':(/\.(mjs|js)$/.test(file))?'text/javascript':file.endsWith('.wasm')?'application/wasm':file.endsWith('.json')?'application/json':'application/octet-stream');if(file===path.join(root,'index.html')&&new URL(req.url,'http://localhost').searchParams.has('audio-lab-test')){
  const tab=fs.readFileSync(path.join(root,'audio-lab/ui/audio-lab.tab.html'),'utf8');
  const fragment=fs.readFileSync(path.join(root,'audio-lab/ui/audio-lab.fragment.html'),'utf8');
  let html=b.toString('utf8');
  const nav=html.indexOf('<nav id="workspaceNav"'),end=html.indexOf('</nav>',nav);
  if(nav<0||end<0||!html.includes('  <div class="index2-settings-backdrop"')){res.writeHead(500).end('Audio Lab test shell unavailable');return;}
  html=html.slice(0,end)+tab+html.slice(end);
  html=html.replace('  <div class="index2-settings-backdrop"',fragment+'  <div class="index2-settings-backdrop"');
  html=html.replace('</head>','<link rel="stylesheet" href="audio-lab/ui/audio-lab.css">\n</head>');
  html=html.replace('<script src="avant-garde-motion.js','<script type="module" src="audio-lab/ui/audio-lab.mjs"></script>\n<script src="avant-garde-motion.js');
  res.end(html);return;
 }res.end(b);});});await new Promise(r=>server.listen(0,'127.0.0.1',r));url='http://127.0.0.1:'+server.address().port;}
 const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),headless:true,args:[...launchArgs,'--autoplay-policy=no-user-gesture-required']});
 // Regression suites address the existing metronome explicitly. Tool-shell tests
 // pass tool:null to exercise the general entry and its real default welcome page.
 const targetTool=async surface=>{if(tool)await surface.addInitScript(tool=>{if(location.pathname.endsWith('/')||location.pathname.endsWith('/index.html')){const url=new URL(location.href);if(!url.searchParams.has('tool')){url.searchParams.set('tool',tool);history.replaceState(history.state,'',url);}}},tool);};
 // Keep the historical single-measure/empty-library regression fixture explicit.
 // The onboarding suite requests a genuinely fresh browser instead.
 const fixture=async surface=>{if(!onboarding)await surface.addInitScript(()=>{
  if(sessionStorage.getItem('renax-qa-existing-fixture'))return;
  sessionStorage.setItem('renax-qa-existing-fixture','1');
  if(localStorage.getItem('renax.workspacePresets.v1')===null)localStorage.setItem('renax.workspacePresets.v1',JSON.stringify({version:1,libraries:{metronome:[],polyrhythm:[],training:[],sequence:[]},selected:{}}));
  if(localStorage.getItem('renax.multimetro.v1')===null)localStorage.setItem('renax.multimetro.v1',JSON.stringify({version:1,tracks:[],presets:[],selectedPreset:'',bpm:120}));
  if(localStorage.getItem('renax-index2-store-v1:guest')===null&&localStorage.getItem('renax-drums-songs-v1')===null)localStorage.setItem('renax-drums-songs-v1',JSON.stringify({version:1,activeProfile:'qa-empty',profiles:[{id:'qa-empty',name:'Mon profil',songs:[]}]}));
 });};
 const newPage=browser.newPage.bind(browser);browser.newPage=async options=>{const page=await newPage({serviceWorkers:'block',...options});page.setDefaultTimeout(30000);await targetTool(page);await fixture(page);await page.addInitScript(enabled=>localStorage.setItem('renax.arrival.enabled.v1',String(enabled)),intro);return page;};
 const newContext=browser.newContext.bind(browser);browser.newContext=async options=>{const context=await newContext({serviceWorkers:'block',...options});await targetTool(context);await fixture(context);await context.addInitScript(enabled=>localStorage.setItem('renax.arrival.enabled.v1',String(enabled)),intro);return context;};
 return {browser,server,url};
};
exports.save=(name,data)=>{const dir=process.env.TEST_OUTPUT_DIR||path.join(__dirname,'results');fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,name),JSON.stringify(data,null,2)+'\n');};
exports.openTracks=async page=>{await page.getByRole('tab',{name:'Track',exact:true}).click();await exports.showMeasures(page);};
exports.openPlaylist=async page=>{await exports.openTracks(page);const view=await page.evaluate(()=>RENAX_SONGS.navigation.view);if(view==='detail')await page.locator('#songPane .song-back').click();if(view==='profile')await page.locator('#profilePane .song-back').click();if(await page.locator('#songsHome').isVisible())await page.locator('#songsHome').getByRole('button',{name:'Playlist',exact:true}).click();if(await page.locator('.playlist-overview').isVisible()){const index=await page.evaluate(()=>RENAX_SONGS.library.profiles.findIndex(p=>p.id===RENAX_SONGS.library.activeProfile));await page.locator('.playlist-choice').nth(index).click();}};
exports.newTrack=async page=>{await exports.openPlaylist(page);await page.locator('.track-create').click();};
exports.showMeasures=async page=>{const button=page.locator('#workspaceMobileViews [data-pane=seq]');if(await button.isVisible())await button.click();};
exports.openControls=async page=>{const summary=page.locator('#workspaceControls > summary');if(await summary.isVisible()&&!await page.locator('#workspaceControls').evaluate(e=>e.open))await summary.click();};
