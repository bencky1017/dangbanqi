'use strict'
const $=id=>document.getElementById(id)
const icons={
 bot:'M12 3V7M10 3H14M4 9Q4 7 6 7H18Q20 7 20 9V18Q20 20 18 20H6Q4 20 4 18ZM2 12V15M22 12V15M9 12V14M15 12V14',
 history:'M3 4V10H9M3 10A9 9 0 1 1 4 17M12 7V12L16 14',
 settings:'M3 6H8M12 6H21M3 18H13M17 18H21M12 6A2 2 0 1 1 8 6A2 2 0 1 1 12 6M17 18A2 2 0 1 1 13 18A2 2 0 1 1 17 18',
 book:'M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20',
 flag:'M5 22V4C10 0 14 8 20 4V15C14 19 10 11 5 15',
 moon:'M21 14A9 9 0 0 1 10 3A9 9 0 1 0 21 14Z',
 sun:'M17 12A5 5 0 1 1 7 12A5 5 0 1 1 17 12M12 1V3M12 21V23M1 12H3M21 12H23M4 4L6 6M18 18L20 20M4 20L6 18M18 6L20 4',
 users:'M2 20V18Q2 14 8 14T14 18V20M12 7A4 4 0 1 1 4 7A4 4 0 1 1 12 7M16 4Q21 7 16 11M17 14Q22 15 22 20',
 wifi:'M2 8Q12 -1 22 8M5 12Q12 6 19 12M8 16Q12 12 16 16M12 20h.1',
 reset:'M4 4V10H10M4 10A8.5 8.5 0 1 1 5 17',
 info:'M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12M12 11V16M12 7V7.3',
 plus:'M12 4V20M4 12H20',
 link:'M10 14L14 10M8 11L5 14A4 4 0 0 0 11 20L14 17M10 7L13 4A4 4 0 0 1 19 10L16 13'
}
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[k]+'"/></svg>'
document.querySelectorAll('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon)))
function theme(dark){
 document.documentElement.classList.toggle('dark',dark)
 $('theme').innerHTML=icon(dark?'sun':'moon')
 localStorage.dangbanTheme=dark?'dark':'light'
}
theme(localStorage.dangbanTheme==='dark')
$('theme').onclick=()=>theme(localStorage.dangbanTheme!=='dark')
let timer
function toast(msg){
 $('toast').textContent=msg;$('toast').hidden=false
 clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,3600)
}
const dialog=document.querySelector('dialog')
function modal(title,body,label='知道了',fn=()=>{}){
 $('title').textContent=title;$('body').textContent=body;$('ok').textContent=label
 $('ok').onclick=()=>{dialog.close();fn()}
 dialog.showModal()
}
$('close').onclick=()=>dialog.close()
const guideButtons=document.querySelectorAll('[data-guide]')
function showGuide(mode){
 for(const btn of guideButtons){
  const selected=btn.dataset.guide===mode
  btn.setAttribute('aria-pressed',String(selected))
  $(btn.getAttribute('aria-controls')).hidden=!selected
 }
 $('guideScroll').scrollTop=0
}
guideButtons.forEach(btn=>btn.onclick=()=>showGuide(btn.dataset.guide))
$('help').onclick=()=>{
 showGuide(online?'online':s.ai?'computer':'local')
 $('guide').showModal()
}
const defaultQuota=()=>Number(localStorage.dangbanQuota)||10
const fresh=()=>({quota:defaultQuota(),moves:[],pos:[76,4],walls:[],winner:0,step:0,side:1,ready:3})
let s=fresh(),localState=s,online=false,mode='m',pick=null,busy=false
let computerState={...fresh(),ai:true},aiTimer
const levelHints={
 初级:'优先走自己的最短路线，有路可走时不放挡板。',
 中级:'比较双方路程，主动放挡板，防止你下一步获胜。',
 高级:'进一步推演你的走棋和挡板反击，选择更稳妥的路线。'
}
let difficulty=Object.hasOwn(levelHints,localStorage.dangbanLevel)?localStorage.dangbanLevel:'中级'
function setLevel(level){
 difficulty=level
 localStorage.dangbanLevel=level
 $('aiLevel').value=level
}
$('aiLevel').onchange=event=>setLevel(event.target.value)
$('levelSetting').onchange=event=>$('levelHint').textContent=levelHints[event.target.value]
const flip=()=>s.side===2
const player=side=>flip()?3-side:side
const orient=p=>flip()?80-p:p
const wallView=w=>flip()?w-w%64+63-w%64:w
const color=n=>n===1?'蓝方':'红方'
const current=()=>1+s.step%2
const playing=()=>!online||s.id&&s.ready===3
const allowed=()=>playing()&&!s.winner&&(!(online||s.ai)||current()===s.side)
function edges(w){
 const a=Math.floor(w%64/8)*9+w%8+(w%128>=64?81:0)
 return [a,a+(w%128>=64?9:1)]
}
// The geometry is fixed; only the blocked edges change during search.
const neighbors=Array.from({length:81},(_,a)=>[a-1,a+1,a-9,a+9]
 .filter(b=>b>=0&&b<81&&Math.abs(a%9-b%9)<=1)
 .map(b=>({cell:b,edge:Math.min(a,b)+(Math.abs(a-b)===1?81:0)})))
function next(a,blocked){
 return neighbors[a].filter(n=>!blocked.has(n.edge)).map(n=>n.cell)
}
function destinations(from,other,blocked){
 const adjacent=next(from,blocked)
 const moves=adjacent.filter(p=>p!==other)
 if(!adjacent.includes(other))return {moves,jumps:[]}
 const beyond=2*other-from
 const exits=next(other,blocked)
 if(exits.includes(beyond))return {moves,jumps:[beyond],hint:'可直跳越过对方，也可正常移动'}
 // Crossing the board edge alone does not trigger a diagonal jump.
 if(beyond<0||beyond>80||Math.abs(beyond%9-other%9)>1)return {moves,jumps:[]}
 return {moves,jumps:exits.filter(p=>p!==from),hint:'直跳被挡，可斜跳到对方侧面'}
}
// Breadth-first distances from a goal row. Ignore pawns for wall legality.
function distances(goal,blocked){
 const d=new Int16Array(81).fill(-1),queue=[]
 for(let i=goal*9;i<goal*9+9;i++){d[i]=0;queue.push(i)}
 for(const a of queue){
  for(const {cell:b,edge} of neighbors[a]){
   if(d[b]!==-1||blocked.has(edge))continue
   d[b]=d[a]+1
   queue.push(b)
  }
 }
 return d
}
function path(start,goal,blocked){
 return distances(goal,blocked)[start]>=0
}
function optionsFor(from,other,blocked){
 const {moves,jumps}=destinations(from,other,blocked)
 return moves.concat(jumps)
}
// Advanced: score a candidate against the strongest legal blue reply.
function worstReply(candidate,blue,wallMaps){
 const {pos,barriers,redDist,blueDist}=candidate
 let worst=Infinity
 function consider(b,blocked,redMap,blueMap,cost){
  if(b<9){worst=-1000;return}
  const moves=optionsFor(pos,b,blocked)
  const steps=moves.length?1+Math.min(...moves.map(p=>redMap[p])):redMap[pos]+1
  const score=steps===1?100:blueMap[b]-steps+cost
  worst=Math.min(worst,score)
 }
 for(const b of optionsFor(blue,pos,barriers))consider(b,barriers,redDist,blueDist,0)
 if(worst===-1000)return worst
 if(remaining(1)){
  for(let w=0;w<128;w++){
   const pair=edges(w)
   if(pair.some(edge=>barriers.has(edge)))continue
   // All candidate pawn moves leave the same board for a blue wall.
   const cached=candidate.action==='move'&&wallMaps[w]
   const test=cached?cached.test:new Set([...barriers,...pair])
   const redMap=cached?cached.redMap:distances(8,test)
   if(redMap[pos]<0)continue
   const blueMap=cached?cached.blueMap:distances(0,test)
   if(candidate.action==='move')wallMaps[w]={test,redMap,blueMap}
   if(blueMap[blue]>=0)consider(blue,test,redMap,blueMap,0.3)
  }
 }
 return worst===Infinity?candidate.score:worst
}
function computerChoice(){
 const [blue,red]=s.pos,blocked=new Set(s.walls.flatMap(edges))
 const choices=optionsFor(red,blue,blocked)
 const win=choices.find(p=>p>=72)
 if(win!==undefined)return ['move',win]
 const home=distances(8,blocked),away=distances(0,blocked)
 if(difficulty==='初级'&&choices.length){
  const shortest=Math.min(...choices.map(p=>home[p]))
  const direct=choices.filter(p=>home[p]===shortest)
  return ['move',direct[Math.floor(Math.random()*direct.length)]]
 }
 const candidates=[]
 // Account for the opponent's immediate reply, including jumps over us.
 function evaluate(action,value,pos,barriers,redDist,blueDist){
  const replies=optionsFor(blue,pos,barriers)
  const blueSteps=replies.length?1+Math.min(...replies.map(b=>blueDist[b])):blueDist[blue]+1
  let score=blueSteps-redDist[pos]
  if(blueSteps===1)score-=100
  if(action==='wall')score-=0.3
  else if(pos===s.moves.at(-3))score-=0.5
  score+=Math.random()*0.1
  candidates.push({action,value,pos,barriers,redDist,blueDist,score})
 }
 for(const p of choices)evaluate('move',p,p,blocked,home,away)
 if(remaining(2)){
  for(let w=0;w<128;w++){
   const pair=edges(w)
   if(pair.some(edge=>blocked.has(edge)))continue
   const test=new Set([...blocked,...pair])
   const blueDist=distances(0,test)
   if(blueDist[blue]<0)continue
   const redDist=distances(8,test)
   if(redDist[red]<0)continue
   evaluate('wall',w,red,test,redDist,blueDist)
  }
 }
 candidates.sort((a,b)=>b.score-a.score)
 let choice=candidates[0]
 if(difficulty==='高级'){
  // Keep all pawn moves and the six most promising walls.
  const shortlist=candidates.filter(c=>c.action==='move')
   .concat(candidates.filter(c=>c.action==='wall').slice(0,6))
  const wallMaps=[]
  let best=-Infinity
  for(const candidate of shortlist){
   const score=worstReply(candidate,blue,wallMaps)+0.25*candidate.score
   if(score>best){best=score;choice=candidate}
  }
 }
 return choice?[choice.action,choice.value]:null
}
function computerTurn(){
 if(!s.ai||s.winner||current()!==2)return
 if(document.querySelector('dialog[open]')){
  aiTimer=setTimeout(computerTurn,250)
  return
 }
 const choice=computerChoice()
 if(choice)applyLocal(...choice)
 else $('turn').textContent='AI 无路可走'
}
function wallError(w,blocked){
 if(edges(w).some(e=>blocked.has(e)))return '挡板不能重叠'
 const test=new Set([...blocked,...edges(w)])
 if(!path(s.pos[0],0,test)||!path(s.pos[1],8,test))return '必须给双方留下回家的路'
}
function element(cls,x,y,tag='div'){
 const el=document.createElement(tag)
 el.className=cls;el.style.left=x/88*100+'%';el.style.top=y/88*100+'%'
 $('board').append(el);return el
}
const cells=Array.from({length:81},(_,i)=>{
 const el=element('cell'+(i<9?' blueHome':i>=72?' redHome':''),i%9*10,Math.floor(i/9)*10,'button')
 el.ariaLabel='第'+(Math.floor(i/9)+1)+'行第'+(i%9+1)+'列'
 el.onclick=()=>act('move',orient(i))
 return el
})
const balls=[element('ball',44,84),element('ball red',44,4)]
function joint(cls,i,tag){return element(cls,i%8*10+9,Math.floor(i%64/8)*10+9,tag)}
for(let i=0;i<64;i++)joint('point',i)
const modes=document.querySelectorAll('[data-mode]')
modes.forEach(el=>el.onclick=()=>{mode=el.dataset.mode;pick=null;render()})
function remaining(side){
 return Math.max(0,s.quota-s.walls.filter(w=>1+Math.floor(w/128)===side).length)
}
function render(){
 const turn=player(current()),winner=s.winner&&player(s.winner)
 $('local').classList.toggle('selected',!online&&!s.ai)
 $('computer').classList.toggle('selected',!!s.ai)
 $('aiLevel').hidden=!s.ai
 $('aiLevel').value=difficulty
 $('online').classList.toggle('selected',online)
 $('lobby').hidden=!online||!!s.id
 $('room').hidden=$('roomActions').hidden=!s.id
 $('game').hidden=!playing()
 $('waiting').hidden=!!playing()
 if(s.id){
  $('number').textContent='房间号 '+s.code
  $('dissolve').hidden=flip()
  $('ready').classList.toggle('cancel',!!(s.ready&s.side))
  $('players').textContent='我方'+(s.ready&s.side?'已准备':'未准备')+'　·　'+(!s.joined?'等待好友加入':s.ready&(3-s.side)?'对方已准备':'对方未准备')
  $('ready').textContent=s.ready&s.side?'取消准备':'准备'
 }
 $('turn').textContent=winner?resultTitle(winner):s.ai?(turn===1?'你的回合':'AI 思考中…'):online?(turn===1?'你的回合':'对方回合'):color(turn)+'回合'
 $('token').classList.toggle('red',(winner||turn)===2)
 $('round').textContent='第 '+(Math.floor((s.step-(winner?1:0))/2)+1)+' 回合'
 $('restart').hidden=online&&!winner
 $('restart').innerHTML=icon('reset')+(online?'再来一局':'重新开始')
 if(winner){
  $('restart').textContent=online&&(s.rematch&s.side)?'取消再战 · 等待对方':online&&s.rematch?'接受再战':'再来一局'
  $('again').textContent=$('restart').textContent
 }
 $('tip').innerHTML=icon('info')+(winner?'已抵达老家，对局结束':!allowed()?'等待对方操作':mode==='m'?'点击棋盘上的彩色圆点移动小球':pick===null?'点击缝隙交点预览挡板':'再次点击确认放置，点别处调整')
 document.querySelector('.actions').classList.toggle('red',turn===2)
 if(s.ai&&!winner&&turn===1&&mode==='m'){
  const last=s.moves.at(-1)
  $('tip').innerHTML=icon('info')+(last===undefined?'你执蓝先手，AI 执红':last>=81?'AI 已放置'+(last<145?'横向':'竖向')+'挡板':'AI 已移动，轮到你了')
 }
 modes.forEach(el=>{
  el.disabled=!allowed()||(el.dataset.mode!=='m'&&!remaining(current()));el.classList.toggle('selected',el.dataset.mode===mode)
  el.setAttribute('aria-pressed',el.dataset.mode===mode)
 })
 const blocked=new Set(s.walls.flatMap(edges))
 const {moves,jumps,hint}=destinations(s.pos[current()-1],s.pos[2-current()],blocked)
 if(allowed()&&mode==='m'&&jumps.length)$('tip').innerHTML=icon('info')+hint
 cells.forEach((el,i)=>{
  const jump=jumps.includes(orient(i))
  el.disabled=!allowed()||mode!=='m'||!(jump||moves.includes(orient(i)))
  el.classList.toggle('jump',jump&&!el.disabled)
  el.classList.toggle('red',turn===2)
 })
 balls.forEach((el,i)=>{
  const p=orient(s.pos[player(i+1)-1])
  el.style.left=(p%9*10+4)/88*100+'%';el.style.top=(Math.floor(p/9)*10+4)/88*100+'%'
  el.classList.toggle('active',!!playing()&&(winner||turn)===i+1)
  $(i?'redCount':'blueCount').textContent='剩余 '+remaining(player(i+1))+' / '+s.quota+' 块'
 })
 document.getElementById('board').querySelectorAll('.wall,.target').forEach(el=>el.remove())
 s.walls.forEach(w=>joint('wall '+(w%128>=64?'v':'h')+(player(w>=128?2:1)===2?' red':''),wallView(w)))
 if(mode!=='m'&&allowed()&&remaining(current()))for(let i=0;i<64;i++){
  const w=wallView(i+(mode==='h'?0:64))
  const el=joint('target '+mode+(turn===2?' red':'')+(pick===w?' pick':''),i,'button')
  el.ariaLabel='交点 '+(Math.floor(i/8)+1)+'，'+(i%8+1)
  el.onclick=()=>{
   const err=wallError(w,blocked)
   if(err)return toast(err)
   if(pick===w)return act('wall',w)
   pick=w;render()
  }
 }
}
function reset(){
 clearTimeout(aiTimer)
 mode='m';pick=null;render()
 if(!s.winner){
  if(s.ai&&current()===2)aiTimer=setTimeout(computerTurn,550)
  if($('victory').open)$('victory').close()
  celebrated=null
 }else if(celebrated!==(s.id||s)){
  celebrated=s.id||s
  if(!s.id&&s.finished)return
  if(!s.id)s.finished=true
  if(!s.id)saveLocal()
  celebrate()
 }
}
function act(action,val){
 if(!allowed()||busy)return
 if(action==='wall'&&!remaining(current()))return toast('挡板已用完')
 if(online)return send(action,val)
 applyLocal(action,val)
}
function applyLocal(action,val){
 s.moves.push(action==='wall'?81+val:val)
 if(action==='move'){
  s.pos[current()-1]=val
  if(Math.floor(val/9)===(current()-1)*8)s.winner=current()
 }else s.walls.push(val+(current()-1)*128)
 s.step++;reset()
}
function again(){
 if(online)return send('ready')
 if(s.ai)s=computerState={...fresh(),ai:true}
 else s=localState=fresh()
 reset()
}
$('restart').onclick=()=>s.winner?again():modal('重新开始？','当前棋局将被重置。','重新开始',again)

const endpoint='https://kdhlsnutrvlcxpnptjfp.supabase.co'
const apikey='sb_publishable_ymwqM7EwdVuXKwNRdF8MRA_Ncxaffe_'
function uuid(){
 const a=crypto.getRandomValues(new Uint8Array(16))
 a[6]=a[6]&15|64;a[8]=a[8]&63|128
 return Array.from(a,(v,i)=>([4,6,8,10].includes(i)?'-':'')+v.toString(16).padStart(2,'0')).join('')
}
const secret=localStorage.dangbanPlayer||uuid()
localStorage.dangbanPlayer=secret
let stop=()=>{},fetching=false
function roomURL(no,base=location.href){
 const url=new URL(base)
 if(no)url.searchParams.set('room',no)
 else url.searchParams.delete('room')
 return url.href
}
let roomListVersion=0
async function refreshRooms(){
 if(!online||s.id)return
 const version=++roomListVersion
 try{
  const rows=await rpc('rooms')
  if(!window.document||version!==roomListVersion||s.id||!online)return
  $('roomNote').textContent=rows.length?'返回大厅会保留席位，点击房间继续。':'暂无房间，创建或加入后会显示在这里。'
  $('rooms').replaceChildren(...rows.map(row=>{
   const btn=document.createElement('button')
   const code=document.createElement('strong'),role=document.createElement('span'),status=document.createElement('em')
   code.textContent=row.code
   role.textContent=row.side===1?'房主':'房客'
   status.textContent=row.winner?'已结束 · 查看棋盘':!row.joined?'等待好友':row.ready!==3?
    (row.ready&row.side?'等待对方准备':'等待你准备'):
    (row.step%2+1===row.side?'你的回合':'对方回合')+' · '+row.step+' 步'
   btn.append(code,role,status)
   btn.onclick=()=>send('get',null,row.code,row.id)
   return btn
  }))
 }catch{
  if(window.document&&version===roomListVersion)$('roomNote').textContent='房间列表加载失败，请刷新重试。'
 }
}
$('refreshRooms').onclick=refreshRooms
setInterval(()=>{if(!document.hidden&&online&&!s.id&&!busy)refreshRooms()},10000)
function switchMode(net,computer=false){
 roomListVersion++
 if(s.id&&$('history').open){
  if($('viewer').open)$('viewer').close()
  if(dialog.open)dialog.close()
  $('history').close()
 }
 stop();online=net;s=net?fresh():computer?computerState:localState
 try{history.replaceState(null,'',roomURL())}catch{}
 reset()
 if(net){
  $('code').value=''
  $('rooms').replaceChildren()
  $('roomNote').textContent='正在加载房间…'
  refreshRooms()
 }
}
async function rpc(act,val=null,no=s.code){
 const res=await fetch(endpoint+'/rest/v1/rpc/game_dangban_play',{
  method:'POST',headers:{apikey,'Content-Type':'application/json'},
  body:JSON.stringify({act,secret,room_no:no||null,version_no:s.rev||null,val}),
  signal:AbortSignal.timeout(12000)
 })
 const data=await res.json()
 if(!res.ok)throw Error(data.code==='PGRST202'?'联机尚未初始化，请在 Supabase 运行 setup.sql':data.message||'连接失败')
 return data
}
function apply(data){
 if(data.id!==s.id||data.rev<=s.rev)return
 if(!s.joined&&data.joined)toast('好友已加入房间')
 if(s.side===2&&data.side===1)toast('好友已退出，你已成为房主')
 else if(s.joined&&!data.joined)toast('好友已退出房间')
 s=data;reset()
 if($('history').open)showRecords()
}
async function sync(){
 if(!s.id||fetching)return
 const id=s.id
 fetching=true
 try{
  const data=await rpc('get')
  if(s.id===id){
   if(data.id!==id)return switchMode(true)
   $('number').textContent='房间号 '+s.code
   apply(data)
  }
 }catch(e){
  if(s.id===id&&/房间不存在|身份失效/.test(e.message)){switchMode(true);toast(e.message)}
  else if(s.id===id)$('number').textContent='房间 '+s.code+' · 重连中'
 }finally{
  fetching=false
 }
}
function listen(){
 const id=s.id
 let channel,client,connected=false,closed=false
 function subscribe(){
  if(closed||!window.supabase)return
  client=window.supabase.createClient(endpoint,apikey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
  channel=client.channel('dangban-'+id).on('postgres_changes',{
   event:'UPDATE',schema:'public',table:'game_dangban_events',filter:'id=eq.'+id
  },()=>sync()).subscribe(status=>{connected=status==='SUBSCRIBED';if(connected)sync()})
 }
 if(window.supabase)subscribe()
 else{
  const script=document.createElement('script')
  script.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.4/dist/umd/supabase.js'
  script.onload=subscribe;document.head.append(script)
 }
 let timer
 function poll(){
  timer=setTimeout(async()=>{
   if(!closed)await sync()
   if(!closed)poll()
  },connected?6000:1200)
 }
 poll()
 stop=()=>{closed=true;clearTimeout(timer);if(channel)client.removeChannel(channel)}
}
async function send(act,val=null,no=s.code,expectedId=null){
 if(busy)return
 busy=true;$('create').disabled=true
 try{
  const data=await rpc(act,val,no)
  if(!data)return switchMode(true)
  if(act==='create'||act==='join'||act==='get'){
   if(expectedId&&data.id!==expectedId)throw Error('该房间已解散')
   stop()
   const push=!s.id&&!history.state?.roomId
   s=data;online=true
   try{
    if(push){
     history.replaceState(null,'',roomURL())
     history.pushState({roomId:s.id},'',roomURL(s.code))
    }
    else history.replaceState({roomId:s.id},'',roomURL(s.code))
   }catch{}
   reset();listen()
  }else apply(data)
 }catch(e){
  toast(e.name==='TypeError'||e.name==='TimeoutError'?'连接失败，请检查网络后重试':e.message)
  if(s.id)sync()
  else if(online)refreshRooms()
 }finally{busy=false;$('create').disabled=false}
}
$('local').onclick=()=>{
 if((!online&&!s.ai)||busy)return
 switchMode(false)
}
$('computer').onclick=()=>{if(!busy&&!s.ai)switchMode(false,true)}
$('backLobby').onclick=()=>{if(!busy)switchMode(true)}
window.addEventListener('popstate',event=>{
 const no=Number(new URLSearchParams(location.search).get('room'))
 if(!no&&s.id)switchMode(true)
 else if(no&&event.state?.roomId&&!s.id)send('get',null,no,event.state.roomId)
})
$('online').onclick=()=>{if(!online)switchMode(true)}
$('create').onclick=()=>send('create',defaultQuota())
$('code').oninput=e=>e.target.value=e.target.value.replace(/\D/g,'')
document.querySelector('form').onsubmit=e=>{e.preventDefault();send('join',null,Number($('code').value))}
$('ready').onclick=()=>send('ready')
function confirmDeparture(close){
 const id=s.id
 const label=close?'解散房间':'退出房间'
 const note=close?'双方的回放和中途进度都会永久清空。':
  '退出将放弃席位并结束当前对局。最后一人退出时，房间和所有回放都会删除。想保留席位请选择“返回大厅”。'
 modal(label+' '+s.code+'？',note,label,()=>{
  if(id===s.id)send(close?'close':'leave')
 })
}
$('leave').onclick=()=>confirmDeparture(false)
$('dissolve').onclick=()=>confirmDeparture(true)
$('invite').onclick=async()=>{
 const link=roomURL(s.code,localStorage.dangbanGameUrl||location.href)
 const url=new URL(link)
 const local=/^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname)||url.protocol==='file:'
 try{
  await navigator.clipboard.writeText(link)
  toast(local?'已复制本机链接。跨设备邀请请在设置中填写游戏网址。':'邀请链接已复制，好友打开即可加入')
 }catch{prompt('请复制完整邀请链接',link)}
}
window.addEventListener('online',sync)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)s.id?sync():refreshRooms()})
let celebrated=null
document.querySelectorAll('[data-dismiss]').forEach(btn=>btn.onclick=()=>btn.closest('dialog').close())
const quota=$('quota')
const gameUrl=$('gameUrl')
gameUrl.oninput=()=>gameUrl.setCustomValidity('')
$('settings').onclick=()=>{
 $('levelSetting').value=difficulty
 $('levelHint').textContent=levelHints[difficulty]
 const locked=s.id&&(flip()||playing())
 gameUrl.value=localStorage.dangbanGameUrl||''
 gameUrl.setCustomValidity('')
 quota.value=s.quota
 quota.disabled=$('plus').disabled=$('minus').disabled=!!locked
 $('scope').textContent=locked?'联机挡板数由房主在开局前设置。':s.id?'更改后双方需重新准备。':s.step?'本局保持不变，从下一局开始生效。':'双方数量相同，默认 10 块，可设置 1 至 72 块。'
 $('options').showModal()
}
$('plus').onclick=()=>quota.stepUp()
$('minus').onclick=()=>quota.stepDown()
$('save').onclick=async()=>{
 if(!quota.reportValidity()||busy)return
 const base=gameUrl.value.trim()
 if(base){
  try{
   const url=new URL(base)
   if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error()
  }catch{
   gameUrl.setCustomValidity('请填写完整的 HTTP 或 HTTPS 游戏页面网址')
   gameUrl.reportValidity()
   return
  }
 }
 const changed=base!==(localStorage.dangbanGameUrl||'')
 const newLevel=$('levelSetting').value
 const levelChanged=newLevel!==difficulty
 if(levelChanged)setLevel(newLevel)
 localStorage.dangbanGameUrl=base
 const val=Number(quota.value)
 $('options').close()
 if(levelChanged&&(quota.disabled||s.quota===val))return toast('设置已保存，AI 难度为'+difficulty)
 if(quota.disabled||changed&&s.quota===val)return toast('邀请链接设置已保存')
 if(s.id&&s.quota!==val){
  await send('settings',val)
  if(s.quota!==val)return
 }
 localStorage.dangbanQuota=val
 if(!localState.step)localState.quota=val
 if(!computerState.step)computerState.quota=val
 if(!s.id&&!s.step)s.quota=val
 render()
 toast(!online&&s.step?'已保存，下局生效':'每人 '+val+' 块挡板')
}
$('again').onclick=()=>{$('victory').close();again()}
$('exit').onclick=()=>{
 $('victory').close()
 if(online)$('leave').click()
 else if(s.ai){computerState={...fresh(),ai:true};switchMode(false)}
 else{localState=fresh();switchMode(true)}
}
function resultTitle(win){
 if(!online&&!s.ai)return color(win)+'获胜'
 return win===1?'本局胜利':'本局失败'
}
function celebrate(){
 const win=player(s.winner)
 const lost=(online||s.ai)&&win===2
 $('victory').classList.toggle('lost',lost)
 $('congrats').textContent=lost?'本局失败':online||s.ai?'恭喜你获胜！':'恭喜'+resultTitle(win)+'！'
 $('summary').textContent='共 '+s.step+' 步 · '+(s.ai?(lost?'AI':'你'):online?(lost?'对方':'你'):color(win))+'率先抵达老家'
 $('exit').textContent=online?'退出房间':'退出对局'
 $('victory').showModal()
 if(lost||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return
 const canvas=$('ribbons'),ctx=canvas.getContext('2d')
 const width=canvas.width=innerWidth,height=canvas.height=innerHeight
 const colors=['#ff635c','#588aff','#ffce35','#a581ff','#37e3ad','#ff8fce']
 const bits=Array.from({length:160},(_,i)=>{
  const left=i%2===0
  return {x:left?0:width,y:height*.82,vx:(left?1:-1)*width*(.15+Math.random()*.8),
   vy:-height*(1.1+Math.random()*1.25),spin:Math.random()*9+4,delay:Math.random()*.48,c:colors[i%6]}
 })
 const start=performance.now()
 function frame(now){
  ctx.clearRect(0,0,width,height)
  if(!$('victory').open||now-start>4300)return
  for(const b of bits){
   const t=(now-start)/1000-b.delay
   if(t<0)continue
   ctx.save()
   ctx.translate(b.x+b.vx*(1-Math.exp(-1.35*t))*.9+14*Math.sin(b.spin*t),b.y+b.vy*t+height*.92*t*t)
   ctx.rotate(t*b.spin);ctx.fillStyle=b.c;ctx.fillRect(-4,-8,8*Math.cos(b.spin*t),16)
   ctx.restore()
  }
  requestAnimationFrame(frame)
 }
 requestAnimationFrame(frame)
}

function saved(){
 try{return JSON.parse(localStorage.dangbanRecords||'[]')}catch{return []}
}
function saveLocal(){
 const record={id:uuid(),ai:!!s.ai,side:s.side,quota:s.quota,winner:s.winner,moves:s.moves,finished:new Date().toISOString(),net:false}
 try{
  localStorage.dangbanRecords=JSON.stringify([record,...saved()].slice(0,50))
  return true
 }catch{toast('本机空间不足，回放保存失败');return false}
}
$('snapshot').onclick=async()=>{
 $('snapshot').disabled=true
 try{
  if(s.id)await rpc('snapshot')
  else if(!saveLocal())throw Error('本机空间不足')
  await showRecords()
 }catch(e){$('recordMessage').textContent=e.message||'保存失败，请重试'}
 finally{$('snapshot').disabled=false}
}
function deleteRecord(row){
 const label=row.code?'房间 '+row.code:row.ai?'人机':row.net?'旧版联机':'同屏'
 modal('删除这条回放？',label+' · '+row.moves.length+' 步。删除后无法恢复。'+(row.code?'不影响对方的记录。':''),'删除',async()=>{
  try{
   if(row.record_no)await rpc('delete_replay',row.record_no)
   else{
    const rows=saved()
    const index=rows.findIndex(item=>row.id?item.id===row.id:JSON.stringify(item)===JSON.stringify(row))
    if(index>=0)rows.splice(index,1)
    localStorage.dangbanRecords=JSON.stringify(rows)
   }
   await showRecords()
  }catch{$('recordMessage').textContent='删除失败，请重试'}
 })
}
$('records').onclick=()=>{$('history').showModal();showRecords()}
let listing=0
$('history').onclose=()=>{listing++;$('list').replaceChildren()}
async function showRecords(){
 const seq=++listing
 $('historyTitle').textContent=s.id?'房间 '+s.code+' · 回放':'回放记录'
 $('recordMessage').textContent=''
 $('snapshot').textContent=s.id?'保存当前进度到房间':'保存当前进度到本机'
 $('snapshot').hidden=!s.step||!!s.winner||s.step!==s.moves.length
 const list=$('list')
 function draw(rows,note){
  list.replaceChildren()
  for(const row of rows){
   const btn=document.createElement('button')
   const result=row.winner?color(row.side===2?3-row.winner:row.winner)+'胜':'未完局'
   const stamp=document.createElement('small')
   stamp.textContent=new Date(row.finished).toLocaleString('zh-CN',{hour12:false})+' · 每人 '+row.quota+' 块'
   btn.textContent=(row.code?'房间 '+row.code:row.ai?'人机':row.net?'旧版联机':'同屏')+' · '+result+' · '+row.moves.length+' 步'
   btn.append(stamp)
   btn.onclick=()=>openFilm(row)
   const item=document.createElement('article'),remove=document.createElement('button')
   remove.className='remove';remove.textContent='删除'
   remove.onclick=()=>deleteRecord(row)
   item.append(btn,remove);list.append(item)
  }
  if(note||!rows.length){
   const p=document.createElement('p')
   p.textContent=note||'暂无回放。对局结束后将自动保存。'
   list.append(p)
  }
 }
 const local=s.id?[]:saved()
 draw(local,'正在获取联机记录…')
 try{
  const remote=await rpc('history')
  if(seq===listing)draw([...local,...remote.filter(r=>!s.id||r.room_id===s.id)].sort((a,b)=>Date.parse(b.finished)-Date.parse(a.finished)))
 }catch{if(seq===listing)draw(local,'联机记录暂时无法加载')}
}
let playback
function pause(){
 clearInterval(playback);playback=null
 $('play').textContent='自动播放'
}
$('viewer').onclose=pause
function openFilm(row){
 pause()
 const film=$('film'),seek=$('seek'),moves=row.moves
 film.replaceChildren(...cells.map(el=>{
  const copy=el.cloneNode(false);copy.disabled=true;return copy
 }))
 const pieces=balls.map(el=>{
  const copy=el.cloneNode(false);copy.classList.remove('active');film.append(copy);return copy
 })
 seek.max=moves.length
 function show(n){
  seek.value=n
  const pos=[76,4],used=[0,0]
  film.querySelectorAll('.wall').forEach(el=>el.remove())
  let caption='开局'
  for(let i=0;i<n;i++){
   const side=i%2,view=row.side===2?1-side:side
   const val=moves[i]
   caption=color(view+1)
   if(val<81){
    const delta=Math.abs(pos[side]-val)
    caption+=delta===1||delta===9?'移动':delta===2||delta===18?'直跳':'斜跳'
    pos[side]=val
   }else{
    used[view]++
    const w=val-81,idx=row.side===2?63-w%64:w%64
    const el=document.createElement('div')
    el.className='wall '+(w<64?'h':'v')+(view?' red':'')
    el.style.left=(idx%8*10+9)/88*100+'%'
    el.style.top=(Math.floor(idx/8)*10+9)/88*100+'%'
    film.append(el);caption+=w<64?'横放挡板':'竖放挡板'
   }
  }
  pieces.forEach((el,i)=>{
   const p=row.side===2?80-pos[1-i]:pos[i]
   el.style.left=(p%9*10+4)/88*100+'%'
   el.style.top=(Math.floor(p/9)*10+4)/88*100+'%'
  })
  if(n===moves.length){
   pause()
   if(row.winner)caption=color(row.side===2?3-row.winner:row.winner)+'获胜'
  }
  $('caption').textContent=caption+' · 剩余 蓝 '+(row.quota-used[0])+' / 红 '+(row.quota-used[1])
  $('progress').textContent=n+' / '+moves.length+' 步'
  $('prev').disabled=n===0;$('next').disabled=n===moves.length
 }
 seek.oninput=()=>{pause();show(+seek.value)}
 $('prev').onclick=()=>{pause();show(+seek.value-1)}
 $('next').onclick=()=>{pause();show(+seek.value+1)}
 $('play').onclick=()=>{
  if(playback)return pause()
  if(+seek.value===moves.length)show(0)
  $('play').textContent='暂停'
  playback=setInterval(()=>show(+seek.value+1),850)
 }
 show(0);$('viewer').showModal()
}
const requested=new URLSearchParams(location.search).get('room')
if(/^\d{4}$/.test(requested||'')){
 online=true;$('code').value=requested
 send('join',null,Number(requested))
}
render()



