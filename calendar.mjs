import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

// Keep the animation and the playable version on the same public contribution grid.

function createBoard(weeks) {
  const months = ['Yan','Fev','Mar','Apr','May','Iyun','Iyul','Avg','Sen','Okt','Noy','Dek'];
  const columns = weeks.length;
  const labels = [];
  const food = [];
  let total = 0;
  for (const [x, week] of weeks.entries()) {
    for (const day of week.contributionDays) {
      const month = months[Number(day.date.slice(5,7))-1];
      if (day.date.endsWith('-01') || !labels.length) {
        if (labels.length && x - labels.at(-1).x < 3) labels.pop();
        labels.push({x,month});
      }
      if (day.contributionCount > 0) {
        food.push({x, y:day.weekday, count:day.contributionCount});
        total += day.contributionCount;
      }
    }
  }
  const date = weeks.at(-1).contributionDays.at(-1).date;
  return {columns, labels, food, total, date, lastDay:weeks.at(-1).contributionDays.at(-1).weekday};
}

function snakeRoute(board) {
  // Sweep occupied columns, always entering at the end closest to the previous turn.
  const path = [[-2,3]];
  function travel(x,y) {
    let [a,b] = path.at(-1);
    while (a !== x || b !== y) {
      if (a !== x) a += Math.sign(x-a);
      else b += Math.sign(y-b);
      path.push([a,b]);
    }
  }
  const occupied = [...new Set(board.food.map(cell=>cell.x))];
  for (const col of occupied) {
    const ys = board.food.filter(cell=>cell.x===col).map(cell=>cell.y);
    const [prev,row] = path.at(-1);
    const low = Math.min(...ys), high = Math.max(...ys);
    const ascending = Math.abs(row-low) <= Math.abs(row-high);
    const start = ascending ? low : high;
    const end = ascending ? high : low;
    // Reserve the gap for vertical motion and avoid doubling back in a column.
    const gap = col-prev;
    if (gap > 1) {
      const turn = prev + Math.ceil((gap-1)/2);
      travel(turn,start);
    } else if (row>low && row<high) {
      const previousRows = path.filter(p=>p[0]===prev).map(p=>p[1]);
      const enter = previousRows.some(y=>y<row) ? high : low;
      travel(prev,enter);
      travel(col,enter===high? low : high);
      continue;
    }
    travel(col,end);
  }
  travel(board.columns+13,path.at(-1)[1]);
  return path;
}

function drawSnake(board) {
  const path = snakeRoute(board);
  const step = 920 / board.columns;
  const px = x => +(40+(x+.5)*step).toFixed(2);
  const py = y => 111 + y*18;
  const route = path.map(([x,y],i)=>(i?'L':'M')+px(x)+' '+py(y)).join(' ');
  const seconds = Number(((path.length-1)*.148).toFixed(3));
  const length = seconds + 1.85;
  const palette = ['#92ffcf','#71f4d9','#6cebff','#60d9ff','#73bcff','#829aff','#9884ff','#af80fc','#c387f5','#d88bfc','#eea4ff'];
  const body = palette.map((fill,i)=>`<g class="runner" style="animation-delay:${(i*.148).toFixed(3)}s"><rect x="-8.1" y="-8.1" width="16.2" height="16.2" rx="5" fill="${fill}"/></g>`).reverse().join('\n');
  const pickups = board.food.map(cell=>{
    const tick = path.findIndex(([x,y])=>cell.x===x && cell.y===y);
    if (tick<0) throw Error('Missed active day');
    return {...cell,tick};
  }).sort((a,b)=>a.tick-b.tick);
  const animations = pickups.map(({tick})=>{
    const arrival = (tick*.148/length*100).toFixed(3);
    return `@keyframes bite${tick}{0%,${arrival}%{opacity:1}${Number(arrival)+.25}%,93%{opacity:0}99%,100%{opacity:1}}`;
  }).join('\n  ');
  const meals = pickups.map(({x,y,count,tick})=>`<g transform="translate(${px(x)} ${py(y)})" style="--eat:${(tick*.148).toFixed(3)}s"><rect class="food" style="animation-name:bite${tick}" x="-7" y="-7" width="14" height="14" rx="4" fill="${count>5?'#c0ff92':count>2?'#60efa6':count>1?'#30dbaa':'#1eb793'}"/><circle class="ring" r="11" fill="none" stroke="#caff99" stroke-width="1.8"/></g>`).join('\n');
  const cells = Array.from({length:board.columns},(_,i)=>`<use href="#${i===board.columns-1?'end':'week'}" x="${px(i)}"/>`).join('');
  const oneWeek = Array.from({length:7},(_,i)=>`<rect x="-7" y="${py(i)-7}" width="14" height="14" rx="4"/>`);
  const labels = board.labels.map(p=>`<text x="${px(p.x)-6}" y="85">${p.month}</text>`).join('');
  const moving = (seconds/length*100).toFixed(3);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="302" viewBox="0 0 1000 302" font-family="-apple-system,Segoe UI,Arial,sans-serif">
<title>Sherjonov • GitHub faolligi • ${board.total} ta hissa</title>
<defs>
  <linearGradient id="night" x2="1" y2="1"><stop stop-color="#121730"/><stop offset=".54" stop-color="#1b2650"/><stop offset="1" stop-color="#342357"/></linearGradient>
  <linearGradient id="line"><stop stop-color="#65ffbe"/><stop offset=".52" stop-color="#71c4ff"/><stop offset="1" stop-color="#e4a6ff"/></linearGradient>
  <clipPath id="bezel"><rect width="1000" height="302" rx="24"/></clipPath>
  <clipPath id="field"><rect x="31" y="95" width="938" height="139" rx="9"/></clipPath>
  <g id="week">${oneWeek.join('')}</g><g id="end">${oneWeek.slice(0,board.lastDay+1).join('')}</g>
</defs>
<style>
  .runner{offset-path:path('${route}');offset-rotate:auto;animation:run ${length}s linear infinite}
  .food{animation-duration:${length}s;animation-timing-function:linear;animation-iteration-count:infinite}
  .ring{opacity:0;animation:ping ${length}s linear var(--eat) infinite}
  @keyframes run{0%{offset-distance:0%}${moving}%,100%{offset-distance:100%}}
  ${animations}
  @keyframes ping{0%{opacity:1;transform:scale(.4)}2.8%,100%{opacity:0;transform:scale(1.6)}}
  @media(prefers-reduced-motion:reduce){*{animation:none!important}.runner{display:none}}
</style>
<g clip-path="url(#bezel)">
<rect width="1000" height="302" fill="url(#night)"/><rect width="1000" height="52" fill="#fff" opacity=".055"/>
<circle cx="32" cy="26" r="7" fill="#ff6259"/><circle cx="55" cy="26" r="7" fill="#ffbd46"/><circle cx="78" cy="26" r="7" fill="#29cb52"/>
<text x="500" y="34" font-size="22" font-weight="600" fill="#fff" text-anchor="middle">GitHub faolligi</text>
<g font-size="16" fill="#c2d0f5">${labels}</g>
<g fill="#879cdd" fill-opacity=".2">${cells}</g>
${meals}
<g clip-path="url(#field)">${body}
<g class="runner"><rect x="-9" y="-9" width="19" height="18" fill="#acffaf" rx="6"/><circle cx="4" cy="-4" r="2.3" fill="#0c213f"/><circle cx="4" cy="4" r="2.3" fill="#0c213f"/><path d="M10 0h5l3-2m-3 2 3 2" stroke="#ff8199" stroke-width="1.8" fill="none" stroke-linecap="round"/></g>
</g>
<path d="M40 247H960" stroke="url(#line)" opacity=".6"/>
<g font-size="18" fill="#e2ebff"><text x="40" y="279">${board.total} ta hissa   ·   ${board.food.length} faol kun</text><text x="960" y="279" text-anchor="end">${board.date.split('-').reverse().join('.')}</text></g>
</g></svg>`;
}

function playCalendar(board) {
  const canvas = document.querySelector('canvas');
  const pen = canvas.getContext('2d');
  const label = document.querySelector('#count');
  const status = document.querySelector('#status');
  const toggle = document.querySelector('#go');
  const arrows = {ArrowRight:[1,0],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowUp:[0,-1]};
  let mode, snake, direction, turn, timer, food, score;
  const cell = 26;
  canvas.width = board.columns*cell;
  canvas.height = 7*cell;
  const matches = (a,b)=>a.x===b.x && a.y===b.y;
  function drawTile(point,color,margin) {
    pen.fillStyle=color;
    pen.beginPath();
    pen.roundRect(point.x*cell+margin,point.y*cell+margin,cell-2*margin,cell-2*margin,6);
    pen.fill();
  }
  function paint() {
    pen.clearRect(0,0,canvas.width,canvas.height);
    for(let x=0;x<board.columns;x++) {
      for(let y=0;y<7;y++) drawTile({x,y},'#2b3859',2);
    }
    for (const apple of food) drawTile(apple,apple.count>3?'#ffea92':'#6cf4b0',3);
    snake.forEach((part,index)=>drawTile(part,'hsl('+(193+Math.min(96,index*8))+' 95% 74%)',1));
    pen.save();
    pen.translate((snake[0].x+.5)*cell,(snake[0].y+.5)*cell);
    pen.rotate(Math.atan2(direction[1],direction[0]));
    pen.fillStyle='#101d32';
    for (const y of [-5,5]) {
      pen.beginPath();
      pen.arc(5,y,3,0,Math.PI*2);
      pen.fill();
    }
    pen.restore();
    label.textContent=score+' / '+board.food.length;
  }
  function setMode(next) {
    clearInterval(timer);
    mode=next;
    const messages={ready:'Yashil va sariq kataklarni yig‘ing.',play:'Chetdan o‘tsangiz, qarshi tomondan chiqasiz.',pause:'Tanaffus',won:'Barcha faol kunlarni yig‘dingiz!',lost:'Ilon o‘ziga tegdi. Yana urinib ko‘ring.'};
    status.textContent=messages[next];
    toggle.textContent=next==='play'?'Pauza':next==='pause'?'Davom etish':next==='ready'?'Boshlash':'Qayta o‘ynash';
    if(next==='play')timer=setInterval(step,170);
  }
  function reset() {
    food=board.food.slice();
    const starts=[];
    for(let y=0;y<7;y++){
      for(let x=3;x<board.columns-1;x++){
        if(!food.some(p=>p.y===y && p.x<=x && p.x>x-4)) starts.push({x,y});
      }
    }
    const first=starts[0] || {x:3,y:3};
    snake=[0,1,2,3].map(i=>({x:first.x-i,y:first.y}));
    food=food.filter(apple=>!snake.some(p=>matches(p,apple)));
    score=board.food.length-food.length;
    turn=direction=[1,0];
    setMode('ready');
    paint();
  }
  function step() {
    direction=turn;
    const next={x:(snake[0].x+direction[0]+board.columns)%board.columns,y:(snake[0].y+direction[1]+7)%7};
    const found=food.findIndex(p=>matches(p,next));
    const body=found<0?snake.slice(0,-1):snake;
    if(body.some(p=>matches(p,next))) return setMode('lost');
    if(found>=0){food.splice(found,1);score++;}
    else snake.pop();
    snake.unshift(next);
    paint();
    if(!food.length) setMode('won');
  }
  function switchPlay(){
    if(mode==='won'||mode==='lost') reset();
    setMode(mode==='play'?'pause':'play');
  }
  function steer(key) {
    const [dx,dy]=arrows[key];
    if(direction[0]!==-dx || direction[1]!==-dy)turn=[dx,dy];
    if(mode==='ready'||mode==='pause')setMode('play');
  }
  toggle.onclick=switchPlay;
  document.querySelector('#reset').onclick=reset;
  for(const button of document.querySelectorAll('[data-key]')) button.onclick=()=>steer(button.dataset.key);
  document.addEventListener('keydown',event=>{
    if(event.code==='Space') {event.preventDefault();if(!event.repeat)switchPlay();}
    if(arrows[event.key]){event.preventDefault();steer(event.key);}
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden && mode==='play')setMode('pause')});
  reset();
}

function offlineGame(board) {
  return `<!doctype html>
<html lang="uz"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sherjonov • Ilon o‘yini</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100svh;display:grid;place-items:center;color:#edf5ff;background:radial-gradient(ellipse at 30% 10%,#414397,transparent 69%),linear-gradient(142deg,#1a2344,#271844);font:16px system-ui,sans-serif}main{width:min(1180px,96%);background:#111930ee;border:1px solid #697cbd66;border-radius:24px;box-shadow:0 28px 70px #09112366;overflow:hidden}header,section,nav,footer{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap}header{padding:14px 22px;background:#ffffff0e}i{margin-right:36px;width:12px;height:12px;background:#ff665e;box-shadow:18px 0 #ffc458,36px 0 #49d392;border-radius:50%}header strong{font-size:16px}section,footer{padding:15px 22px}canvas{width:100%;display:block;padding:0 12px}h1{font-size:clamp(19px,3.5vw,32px);margin:0}b{color:#8dffcc;font-size:22px}small{color:#c4cff6;font-size:14px}button{color:white;background:#364675;border:none;border-radius:14px;padding:12px 18px;font:600 16px system-ui;cursor:pointer;touch-action:manipulation}button:hover{filter:brightness(1.17)}#go{background:#87f4cc;color:#112044}nav{gap:6px}nav button{font-size:22px;min-width:47px;padding:8px}p{margin:0}aside{padding:0 22px 20px;color:#bacbed;line-height:1.5}@media(max-width:700px){section,footer{padding:12px}nav{margin:auto}footer{justify-content:center}header small{display:none}aside{padding:8px 12px 15px;font-size:13px}canvas{padding:0 4px}}
</style></head>
<body><main><header><i></i><strong>Sherjonov Abdauziz</strong><small>${board.date}</small></header>
<section><h1>GitHub · Ilon o‘yini</h1><b id="count"></b></section>
<canvas aria-label="Yillik GitHub faolligi asosidagi o‘yin maydoni"></canvas>
<section><p id="status" aria-live="polite"></p><small>${board.total} ta hissa · ${board.food.length} faol kun</small></section>
<footer><nav><button id="go">Boshlash</button><button id="reset">Qaytadan</button></nav><nav><button data-key="ArrowLeft" aria-label="Chapga">←</button><button data-key="ArrowUp" aria-label="Yuqoriga">↑</button><button data-key="ArrowDown" aria-label="Pastga">↓</button><button data-key="ArrowRight" aria-label="O‘ngga">→</button></nav></footer>
<aside>Yo‘nalishni klaviatura yoki ekrandagi strelkalar bilan tanlang. Pauza uchun bo‘sh joy tugmasini bosing. Har bir rangli katak bir faol kunga teng.</aside>
</main><script>(${playCalendar.toString()})(${JSON.stringify(board)});</script></body></html>`;
}

const weeks = JSON.parse(readFileSync(0, 'utf8'));
assert.ok(Array.isArray(weeks) && weeks.length >= 52 && weeks.length <= 54, 'Expected a full year');
for (const week of weeks) {
  for (const day of week.contributionDays) {
    assert.match(day.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(Number.isInteger(day.contributionCount) && day.contributionCount >= 0);
    assert.ok(Number.isInteger(day.weekday) && day.weekday >= 0 && day.weekday <= 6);
  }
}
const board = createBoard(weeks);
const route = snakeRoute(board);
assert.equal(new Set(route.map(pair=>pair.join(','))).size,route.length);
const animation = drawSnake(board);
const game = offlineGame(board);
assert.ok(!animation.includes('NaN') && !animation.includes('undefined'));
assert.equal((animation.match(/class="food"/g) || []).length, board.food.length);
assert.ok(game.includes('data-key="ArrowUp"') && game.includes('id="reset"'));
mkdirSync('dist', { recursive:true });
writeFileSync('dist/activity.svg', animation);
writeFileSync('dist/snake.html', game);
console.log(board.date, board.total, 'contributions across', board.food.length, 'days');
