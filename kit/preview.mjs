/* 이즈뷰 물류다 3097 | Node.js 24. 시작·종료는 이 사본에서 연 서버에만 적용한다. */
import {createServer} from 'node:http'
import {createHash,createHmac,randomBytes} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
import {join,resolve,dirname} from 'node:path'
import {homedir} from 'node:os'
import {spawn} from 'node:child_process'
import {setTimeout as delay} from 'node:timers/promises'
import {existsSync,readFileSync,realpathSync,mkdirSync,writeFileSync,openSync,closeSync,createReadStream} from 'node:fs'
const file=fileURLToPath(import.meta.url)
const kit=dirname(file),root=realpathSync(dirname(kit))
const readJSON=f=>JSON.parse(readFileSync(f,'utf8'))
const config=readJSON(join(kit,'project.json')),win=process.platform==='win32'
const host='127.0.0.1',port=3097,url='http://localhost:3097'
if(config.port!==port || config.url!==url)throw Error('kit/project.json 경로와 포트 설정을 확인하세요.')
const base='http://'+host+':'+port
const rootKey=createHash('sha256').update(win?root.toLowerCase():root).digest('hex').slice(0,24)
const cache=join(process.env.LOCALAPPDATA||homedir(),'.izbeau-preview',rootKey)
mkdirSync(cache,{recursive:true,mode:0o700})
const keyfile=join(cache,'control.key'),logfile=join(cache,'preview.log')
try{writeFileSync(keyfile,randomBytes(32),{mode:0o600,flag:'wx'})}catch(e){if(e.code!=='EEXIST')throw e}
const key=readFileSync(keyfile)
if(key.length!==32)throw Error('미리보기 제어 키를 읽지 못했습니다.')
const sign=value=>createHmac('sha256',key).update(value).digest('hex')
const nonce=()=>randomBytes(20).toString('hex')
const pathPrefix='/__izbeau_preview__/'
function openBrowser(){
 console.log('이즈뷰 물류다  '+url)
 if(win && !process.env.IZ_NO_OPEN)
  spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true,detached:true,stdio:'ignore'}).on('error',()=>console.log('브라우저에서 위 주소를 열어 주세요.')).unref()
}
async function probe(){
 const challenge=nonce()
 try{
  const res=await fetch(base+pathPrefix+'status/'+challenge,{redirect:'error',signal:AbortSignal.timeout(1500)})
  if(res.headers.get('x-iz-proof')!==sign('status/'+challenge)){await res.body?.cancel();return {mode:'other'}}
  return await res.json()
 }catch(e){return {mode:e.cause?.code==='ECONNREFUSED'?'off':'other'}}
}
async function stop(){
 const s=await probe()
 if(s.mode==='off'){console.log('이미 종료된 상태입니다.');return}
 if(s.mode==='other')throw Error('3097 포트의 프로그램을 이 프로젝트로 확인할 수 없어 그대로 두었습니다.')
 const answer=await fetch(base+pathPrefix+'stop',{method:'POST',redirect:'error',headers:{'x-iz-control':sign('stop/'+s.session)},signal:AbortSignal.timeout(3500)})
 if(!answer.ok)throw Error('종료 요청을 확인하지 못했습니다.')
 for(let i=0;i<50;i++){
  await delay(120)
  if((await probe()).mode==='off'){console.log('이즈뷰 물류다 미리보기를 종료했습니다.');return}
 }
 throw Error('종료 여부를 로그에서 확인해 주세요. '+logfile)
}
async function start(){
 const info=await probe()
 if(info.mode==='other')throw Error('3097 포트를 다른 프로그램이 사용 중입니다. 기존 프로그램을 유지합니다.')
 if(info.mode==='off'){
  const log=openSync(logfile,'a')
  const proc=spawn(process.execPath,[file,'serve'],{cwd:root,detached:true,windowsHide:true,stdio:['ignore',log,log]})
  closeSync(log)
  proc.unref()
 }
 for(let i=0;i<300;i++){
  await delay(300);const state=await probe()
  if(state.mode==='other')throw Error('3097 포트 사용자를 확인할 수 없습니다. 기존 프로그램을 유지합니다.')
  if(['design','app'].includes(state.mode)){
   console.log(state.mode==='design'?'개발 전 화면 시안 16종':'로컬 개발 앱')
   openBrowser();return
  }
  if(i>9 && state.mode==='off')break
 }
 throw Error('시작하지 못했거나 준비 중입니다. 로그를 확인하세요. '+logfile)
}
async function serve(){
 const dir=resolve(root,config.appDir),pkg=join(dir,'package.json')
 const session=nonce()
 let mode='loading',handler,app,closing=false
 const stopHere=()=>{
  if(closing)return
  closing=true
  const timer=setTimeout(()=>process.exit(0),4000)
  server.close(async()=>{try{await app?.close?.()}finally{clearTimeout(timer);process.exit(0)}})
  server.closeAllConnections()
 }
 const server=createServer(async(req,res)=>{
  try{
   const path=(req.url||'/').split('?')[0]
   if(path.startsWith(pathPrefix)){
    res.setHeader('cache-control','no-store')
    const task=path.slice(pathPrefix.length)
    if(req.method==='GET'&&/^status\/[a-f0-9]{40}$/.test(task)){
     res.setHeader('x-iz-proof',sign(task))
     res.setHeader('content-type','application/json')
     return res.end(JSON.stringify({mode,session}))
    }
    if(req.method==='POST'&&task==='stop'&&req.headers['x-iz-control']===sign('stop/'+session)){
     res.setHeader('connection','close')
     return res.end('OK',()=>setImmediate(stopHere))
    }
    res.writeHead(403);return res.end()
   }
   if(!handler){res.writeHead(503);return res.end('Starting...')}
   await handler(req,res)
  }catch(e){console.error(e.message);if(!res.headersSent)res.writeHead(500);res.end()}
 })
 await new Promise((ok,fail)=>{server.once('error',fail);server.listen({port,host,exclusive:true},ok)})
 process.on('SIGTERM',stopHere);process.on('SIGINT',stopHere)
 if(existsSync(pkg)){
  console.log('Next.js 개발 서버를 준비합니다.',dir)
  process.chdir(dir);process.env.PORT='3097';process.env.NODE_ENV='development'
  process.env.IZ_PREVIEW='1'
  const next=createRequire(pkg)('next')
  app=next({dev:true,dir,hostname:host,port,httpServer:server})
  await app.prepare()
  handler=app.getRequestHandler()
  mode='app'
 }else{
  const files=new Map([
    ['/', ['preview/index.html','text/html; charset=utf-8']],
    ['/font.woff',['public/brand/fonts/NotoSansCJKkr-Regular.woff','font/woff']],
    ['/favicon.ico',['public/brand/identity/favicon.ico','image/x-icon']],
    ['/views.json',['preview/views.json','application/json']]
  ])
  for(const r of readJSON(join(kit,'design/screens.json'))) files.set('/screen/'+r.page,[r.png,'image/png'])
  handler=(req,res)=>{
   const entry=files.get(req.url.split('?')[0])
   if(!entry||!['GET','HEAD'].includes(req.method)){res.writeHead(404);return res.end()}
   res.writeHead(200,{'content-type':entry[1],'cache-control':'no-store','x-content-type-options':'nosniff'})
   createReadStream(join(kit,entry[0])).on('error',()=>res.destroy()).pipe(res)
  }
  mode='design'
 }
 console.log(new Date().toISOString(),mode,url)
}
try{
 switch(process.argv[2]){
  case 'start':await start();break
  case 'stop':await stop();break
  case 'serve':await serve();break
  default:throw Error('node kit/preview.mjs start 또는 stop')
 }
}catch(e){console.error(e.message);process.exit(1)}
