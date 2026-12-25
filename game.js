"use strict";
const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
const hash=(a,b)=>{const v=Math.sin(a*91.7+b*37.1)*43758.5453;return v-Math.floor(v)};
const WORLD=760,GRID=190,ROAD=42;
const canvas=$('#world'),ctx=canvas.getContext('2d');
const mini=$('#minimap'),mctx=mini.getContext('2d');
let W=innerWidth,H=innerHeight,last=performance.now(),elapsed=0,quality='balanced';
function resize(){W=canvas.width=innerWidth;H=canvas.height=innerHeight}addEventListener('resize',resize);resize();
const regions=[
 {city:'MUMBAI',state:'MAHARASHTRA',cities:['Mumbai','Pune','Nagpur']},
 {city:'DELHI',state:'DELHI NCR',cities:['Delhi','Noida','Gurugram']},
 {city:'KOLKATA',state:'WEST BENGAL',cities:['Kolkata','Howrah','Darjeeling']},
 {city:'CHENNAI',state:'TAMIL NADU',cities:['Chennai','Madurai','Coimbatore']},
 {city:'BENGALURU',state:'KARNATAKA',cities:['Bengaluru','Mysuru','Mangaluru']},
 {city:'HYDERABAD',state:'TELANGANA',cities:['Hyderabad','Secunderabad','Warangal']}
];let region=0;
const classes={
 'Tuk-Tuk Racer':{top:1.18,fuel:.1,hp:100,driving:8,charisma:4,cred:3},
 'Bazaar Hustler':{top:1,market:1.25,hp:100,driving:4,charisma:9,cred:6},
 'Ex-Security':{top:1,hp:125,damage:.65,driving:5,charisma:5,cred:8}
};
let player={x:380,y:380,angle:0,speed:0,steer:0,walk:false,cameraMode:0,cash:250,hp:100,maxHp:100,stamina:100,driving:5,charisma:5,cred:0,distance:0,missionDrive:0,vehicle:'Tuk-Tuk',className:'Tuk-Tuk Racer'};
const vehicle={x:380,y:380,angle:0,type:'Tuk-Tuk'};
let missionStage=0,missionDone=false,market={x:250,y:250};let startX=380,startY=380;
const reputation={chai:0,metro:0,police:0};
let wanted=0,wantedTimer=0,bribeCooldown=0;
const inventory={
  'Chai Thermos':{icon:'☕',qty:2,desc:'+25 HP',effect(){player.hp=Math.min(player.maxHp,player.hp+25);}},
  'Metro Pass':{icon:'▣',qty:1,desc:'Wanted -1 star',effect(){wanted=Math.max(0,wanted-1);}},
  'Street Snacks':{icon:'◉',qty:3,desc:'+30 stamina',effect(){player.stamina=Math.min(100,player.stamina+30);}},
  'Police Bribe':{icon:'₹',qty:1,desc:'Clear all wanted',effect(){wanted=0;reputation.police+=15;}}
};
const vehicleTypes=[
 {name:'Tuk-Tuk',top:350,line:'“Meter on, boss—Mumbai is awake!”'},
 {name:'Motorbike',top:440,line:'“Bhai, helmet tight. Roads are mine!”'},
 {name:'Hatchback',top:390,line:'“Doors locked. Lets roll!”'},
 {name:'Auto-Rickshaw',top:345,line:'“Chalo! AC nahi, but destiny hai!”'},
 {name:'Lamborghini',top:620,line:'“Zara ruko—Arjun has arrived.”'},
 {name:'Police SUV',top:410,line:'“Mumbai Police—clear the lane.”'},
 {name:'Ambulance',top:360,line:'“Sirens on. Someone needs help.”'},
 {name:'Bus',top:300,line:'“Please hold. Next stop, Marine Drive.”'}
];
let activeMission=null,turf={active:false,left:0,score:0};
let keys=new Set(),touch={gas:false,brake:false,boost:false,steer:0},peers=new Map(),channel=null;
let camera={x:380,y:380,zoom:1},audio=null,engineOsc=null,engineGain=null;
const traffic=[],walkers=[];
for(let i=0;i<24;i++){const vertical=i%2===0,road=((i*137)%WORLD),lane=((i*53)%34)-17;traffic.push({x:vertical?road+lane:0,y:vertical?0:road+lane,vertical,road:road,lane,dir:i%3?1:-1,speed:35+hash(i,3)*55})}
for(let i=0;i<28;i++)walkers.push({x:40+hash(i,1)*680,y:40+hash(i,2)*680,angle:hash(i,3)*Math.PI*2,speed:8+hash(i,4)*12,seed:i});
const translations={sk:{},en:{},cs:{},uk:{},pl:{}};
function text(){return {mission:missionDone?'HORSKÁ CESTA UKONČENÁ':'PRÁCA NA MARKETE',meet:'Choď k trhovému bodu.',driveTask:'Doprava 600 m do Marine Drive.',complete:'MISIA UKONČENÁ',continue:'Pokračuj cestou po meste.',story:'PRÍBEH ULICE',active:'AKTÍVNY',task:'Vyber zónu a splň misie.',radio:'MONSOON DRIVE',map:'Mapa',settings:'Nastavenia',work:'PRÁCA',horn:'KLAXON'}};
function say(msg){const el=$('#toast');if(!el)return;el.textContent=msg;el.classList.add('show');clearTimeout(say.timer);say.timer=setTimeout(()=>el.classList.remove('show'),2600)}
function updateLocation(){market={x:250+(region%3)*120,y:250+(region%2)*180};$('#districtName').textContent=regions[region].city;$('#cityName').textContent=regions[region].city+' · '+regions[region].state}
function setRegion(i){region=clamp(i,0,regions.length-1);updateLocation();buildCities();saveProgress();say('PRESUNUTÉ DO '+regions[region].city)}


  function closePanels(){document.querySelectorAll('.panel').forEach(p=>p.classList.remove('open'))}
  function openPanel(id){closePanels();$('#'+id).classList.add('open')}
  function updateMission(){const t=text(),dist=Math.hypot(player.x-market.x,player.y-market.y);if(missionDone){$('#missionTitle').textContent=t.complete;$('#missionText').textContent=t.continue;$('#missionDistance').textContent='✓';$('#missionProgress').style.width='100%';return}if(missionStage===0){$('#missionTitle').textContent=t.mission;$('#missionText').textContent=t.meet;$('#missionDistance').textContent=dist<90?'PRESS F':`${Math.max(0,Math.round(dist))} m`;$('#missionProgress').style.width=`${clamp(1-dist/500,0,1)*100}%`}else{$('#missionTitle').textContent='DELIVERY RUN';$('#missionText').textContent=t.driveTask;$('#missionDistance').textContent=`${Math.max(0,Math.ceil(600-player.missionDrive))} m`;$('#missionProgress').style.width=`${clamp(player.missionDrive/600,0,1)*100}%`}}
  function completeMission(){missionDone=true;player.cash+=500;player.hp=Math.min(100,player.hp+15);$('#missionComplete').classList.add('show');updateMission();updateHud();saveProgress()}
  function interact(){audioWake();if(!player.walk){player.speed=0;player.walk=true;player.x=vehicle.x-Math.cos(vehicle.angle)*28;player.y=vehicle.y-Math.sin(vehicle.angle)*28;player.angle=vehicle.angle;say('ON FOOT · FIND YOUR TUK-TUK WITH E');return}const nearCar=Math.hypot(player.x-vehicle.x,player.y-vehicle.y);if(nearCar<66){player.walk=false;player.x=vehicle.x;player.y=vehicle.y;player.angle=vehicle.angle;player.speed=0;say('TUK-TUK READY · DRIVE SAFE');return}if(missionStage===0&&Math.hypot(player.x-market.x,player.y-market.y)<92){workAtMarket();return}say(`TOO FAR AWAY · ${Math.round(Math.min(nearCar,Math.hypot(player.x-market.x,player.y-market.y)))} m`)}
  function workAtMarket(){if(player.walk&&missionStage===0&&Math.hypot(player.x-market.x,player.y-market.y)<92){missionStage=1;player.cash+=250;player.missionDrive=0;say('SHIFT COMPLETE · ₹250 EARNED');updateMission();updateHud();saveProgress()}else if(!player.walk)say('STEP OUT OF THE TUK-TUK TO WORK');else say('GET CLOSER TO THE MARKET')}
  function keyAction(key){if(key==='e')interact();if(key==='f')workAtMarket();if(key==='h'){if(wanted>0)bribePolice();else honk()}if(key==='c'){player.cameraMode=(player.cameraMode+1)%3;say(['CHASE CAMERA','WIDE CAMERA','CLOSE CAMERA'][player.cameraMode])}if(key==='m')openPanel('mapPanel');if(key==='escape')closePanels();if(key==='r')toggleRadio()}
  addEventListener('keydown',e=>{const k=e.key.toLowerCase();if(['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k))e.preventDefault();if(!keys.has(k))keyAction(k);keys.add(k)},{passive:false});addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));addEventListener('blur',()=>keys.clear());
  function driveInput(dt){const forward=keys.has('w')||keys.has('arrowup')||touch.gas,back=keys.has('s')||keys.has('arrowdown')||touch.brake,left=keys.has('a')||keys.has('arrowleft'),right=keys.has('d')||keys.has('arrowright'),hand=keys.has(' '),boost=keys.has('shift')||touch.boost;const steer=clamp((right?1:0)-(left?1:0)+touch.steer,-1,1);player.steer=mix(player.steer,steer,Math.min(1,dt*8));
    if(player.walk){const walking=(forward?1:0)-(back?1:0);player.angle+=steer*2.7*dt;const oldX=player.x,oldY=player.y;const pace=walking*125;player.x+=Math.cos(player.angle)*pace*dt;player.y+=Math.sin(player.angle)*pace*dt;player.x=clamp(player.x,25,WORLD-25);player.y=clamp(player.y,25,WORLD-25);player.speed=mix(player.speed,pace,dt*7);if(Math.abs(player.x-oldX)+Math.abs(player.y-oldY)>0.1)player.distance+=Math.hypot(player.x-oldX,player.y-oldY);return}
    const accel=boost?340:205,top=boost?455:350;player.speed+=Number(forward)*accel*dt;player.speed-=Number(back)*390*dt;if(hand)player.speed*=Math.max(0,1-2.8*dt);player.speed*=Math.max(0,1-(Math.abs(player.speed)<4?3.1:.48)*dt);player.speed=clamp(player.speed,-90,top);const roadX=Math.abs(((player.x+GRID/2)%GRID)-GRID/2)<ROAD/2,roadY=Math.abs(((player.y+GRID/2)%GRID)-GRID/2)<ROAD/2;if(!roadX&&!roadY)player.speed*=Math.max(.5,1-.62*dt);player.angle+=steer*2.25*clamp(Math.abs(player.speed)/85,.16,1)*Math.sign(player.speed||1)*dt;
    const oldX=vehicle.x,oldY=vehicle.y;vehicle.x=clamp(vehicle.x+Math.cos(player.angle)*player.speed*dt,35,WORLD-35);vehicle.y=clamp(vehicle.y+Math.sin(player.angle)*player.speed*dt,35,WORLD-35);vehicle.angle=player.angle;player.x=vehicle.x;player.y=vehicle.y;const moved=Math.hypot(vehicle.x-oldX,vehicle.y-oldY);player.distance+=moved;if(missionStage===1)player.missionDrive+=moved;
    for(const car of traffic){if(Math.hypot(vehicle.x-car.x,vehicle.y-car.y)<27&&Math.abs(player.speed)>50){player.speed*=-.28;player.hp=Math.max(0,player.hp-4);say('TRAFFIC BUMP · DRIVE CAREFULLY');if(player.hp===0){player.hp=100;player.cash=Math.max(0,player.cash-100);vehicle.x=startX;vehicle.y=startY;player.x=vehicle.x;player.y=vehicle.y;player.speed=0;say('TUK-TUK REPAIRED · ₹100')}break}}
    if(missionStage===1&&!missionDone&&player.missionDrive>=600)completeMission();
  }
  function update(dt){elapsed+=dt;updateTurf(dt);wantedTimer=Math.max(0,wantedTimer-dt);bribeCooldown=Math.max(0,bribeCooldown-dt);if(wanted>0&&wantedTimer===0){wanted=Math.max(0,wanted-1);wantedTimer=45;say(wanted?'POLICE HEAT DROPPED':'WANTED CLEARED')}if(!player.walk&&Math.abs(player.speed)>260&&Math.random()<dt*.035)setWanted(wanted+1);if(wanted>0&&bribeCooldown===0&&player.cash>=500&&Math.random()<dt*.005)say('Police checkpoint: press H to bribe 500 ₹');player.stamina=clamp(player.stamina+(player.walk?2:-1)*dt,0,100);driveInput(dt);for(const car of traffic){if(car.vertical){car.y+=car.dir*car.speed*dt;if(car.y<0)car.y=WORLD;if(car.y>WORLD)car.y=0;car.x=car.road+car.lane}else{car.x+=car.dir*car.speed*dt;if(car.x<0)car.x=WORLD;if(car.x>WORLD)car.x=0;car.y=car.road+car.lane}}for(const w of walkers){w.angle+=(hash(w.seed,Math.floor(elapsed/4))*2-1)*.45*dt;w.x+=Math.cos(w.angle)*w.speed*dt;w.y+=Math.sin(w.angle)*w.speed*dt;if(w.x<0||w.x>WORLD)w.angle=Math.PI-w.angle;if(w.y<0||w.y>WORLD)w.angle=-w.angle;if(Math.hypot(player.x-w.x,player.y-w.y)<24)w.angle=Math.atan2(w.y-player.y,w.x-player.x)}camera.x=mix(camera.x,player.x,Math.min(1,dt*4));camera.y=mix(camera.y,player.y,Math.min(1,dt*4));const targetZoom=[1,.82,1.18][player.cameraMode];camera.zoom=mix(camera.zoom,targetZoom,Math.min(1,dt*2));updateHud();updateMission();drawMinimap();updateActionButton()}
  function updateHud(){const kmh=player.walk?Math.round(Math.abs(player.speed)*.15):Math.round(Math.abs(player.speed)*.29);$('#speed').textContent=String(kmh).padStart(2,'0');$('#money').textContent=player.cash.toLocaleString('en-IN');$('#hp').textContent=String(player.hp);$('#playerCount').textContent=String(peers.size+1);updateRPGHud()}
  function updateActionButton(){const b=$('#actionButton');if(!b)return;if(!player.walk)b.innerHTML='E<br><small>VYSTÚPIŤ</small>';else if(Math.hypot(player.x-market.x,player.y-market.y)<92&&missionStage===0)b.innerHTML='F<br><small>'+text().work+'</small>';else b.innerHTML='E<br><small>NASTÚPIŤ</small>'}
  function drawMinimap(){const w=mini.width,h=mini.height,scale=w/760;mctx.clearRect(0,0,w,h);mctx.fillStyle='#26332b';mctx.fillRect(0,0,w,h);mctx.save();mctx.translate(w/2-player.x*scale,h/2-player.y*scale);mctx.scale(scale,scale);mctx.fillStyle='#7f8c70';const firstX=Math.floor((player.x-w/(2*scale))/GRID)-1,lastX=Math.ceil((player.x+w/(2*scale))/GRID)+1,firstY=Math.floor((player.y-h/(2*scale))/GRID)-1,lastY=Math.ceil((player.y+h/(2*scale))/GRID)+1;for(let x=firstX;x<=lastX;x++)for(let y=firstY;y<=lastY;y++)mctx.fillRect(x*GRID+ROAD/2,y*GRID+ROAD/2,GRID-ROAD,GRID-ROAD);mctx.fillStyle='#515d55';for(let x=firstX;x<=lastX;x++)mctx.fillRect(x*GRID-ROAD/2,firstY*GRID-ROAD/2,ROAD,(lastY-firstY+1)*GRID);for(let y=firstY;y<=lastY;y++)mctx.fillRect(firstX*GRID-ROAD/2,y*GRID-ROAD/2,(lastX-firstX+1)*GRID,ROAD);if(!missionDone){mctx.fillStyle='#ff9866';mctx.beginPath();mctx.arc(missionStage===0?market.x:market.x+600,market.y,13,0,Math.PI*2);mctx.fill()}mctx.restore();mctx.fillStyle='#d9fa65';mctx.beginPath();mctx.arc(w/2,h/2,5,0,Math.PI*2);mctx.fill();mctx.strokeStyle='#d9fa65';mctx.lineWidth=2;mctx.beginPath();mctx.moveTo(w/2,h/2);mctx.lineTo(w/2+Math.cos(player.angle)*13,h/2+Math.sin(player.angle)*13);mctx.stroke()}
  function frame(now){const dt=Math.min(.04,(now-last)/1000);last=now;update(dt);ctx.clearRect(0,0,W,H);drawWorld();requestAnimationFrame(frame)}requestAnimationFrame(frame);

  function audioWake(){
    if(!audio){audio=new (window.AudioContext||window.webkitAudioContext)();engineOsc=audio.createOscillator();engineGain=audio.createGain();engineOsc.type='sawtooth';engineOsc.frequency.value=55;engineGain.gain.value=.018;engineOsc.connect(engineGain).connect(audio.destination);engineOsc.start()}if(audio.state==='suspended')audio.resume();
  }
  function audioUpdate(){if(!engineOsc||!engineGain)return;engineGain.gain.setTargetAtTime((Number($('#volume')?.value||65)/100)*.055*(.25+Math.abs(player.speed)/350),audio.currentTime,.08);engineOsc.frequency.setTargetAtTime(48+Math.abs(player.speed)*.32,audio.currentTime,.08)}
  function honk(){audioWake();if(!audio)return;const o=audio.createOscillator(),g=audio.createGain();o.type='square';o.frequency.setValueAtTime(220,audio.currentTime);o.frequency.linearRampToValueAtTime(155,audio.currentTime+.22);g.gain.setValueAtTime(.055,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.28);o.connect(g).connect(audio.destination);o.start();o.stop(audio.currentTime+.3);say(text().horn+' · BEEP')}
  let radioOn=true;
  function toggleRadio(){radioOn=!radioOn;if(!radioOn)$('#radioLabel').textContent='RADIO OFF';else $('#radioLabel').textContent='BOMBAY GROOVE · FM 98.4';say(radioOn?'RADIO ON':'RADIO OFF')}

  function buildClasses(){const grid=$('#classGrid');if(!grid)return;grid.innerHTML='';Object.entries(classes).forEach(([name,c])=>{const b=document.createElement('button');b.className='class-option'+(player.className===name?' selected':'');b.innerHTML=`<b>${name}</b><small>HP ${c.hp} · Driving ${c.driving} · Charisma ${c.charisma} · Cred ${c.cred}</small>`;b.onclick=()=>selectClass(name);grid.appendChild(b)})}
  function selectClass(name){const c=classes[name];player.className=name;player.maxHp=c.hp;player.hp=c.hp;player.driving=c.driving;player.charisma=c.charisma;player.cred=c.cred;$('#className').textContent=name;buildClasses();updateHud();saveProgress();say(name+' selected')}
  function buildInventory(){const grid=$('#inventoryGrid');if(!grid)return;grid.innerHTML='';Object.entries(inventory).forEach(([name,item])=>{const b=document.createElement('button');b.className='inventory-item';b.innerHTML=`<i>${item.icon}</i><span><b>${name}</b><small>${item.desc}</small></span><em>${item.qty}</em>`;b.onclick=()=>useItem(name);grid.appendChild(b)})}
  function useItem(name){const item=inventory[name];if(item.qty<=0){say(name+' — out of stock');return}item.qty--;item.effect();buildInventory();updateHud();saveProgress();say(name+' used')}
  function updateRPGHud(){$('#stamina').textContent=Math.ceil(player.stamina);$('#drivingStat').textContent=player.driving;$('#charismaStat').textContent=player.charisma;$('#credStat').textContent=player.cred;$('#wantedStars').textContent='★'.repeat(wanted)+'☆'.repeat(5-wanted);$('#repChai').textContent=reputation.chai;$('#repMetro').textContent=reputation.metro;$('#repPolice').textContent=reputation.police}
  function setWanted(level){wanted=clamp(level,0,5);wantedTimer=wanted>0?45:0;updateRPGHud()}
  function bribePolice(){if(wanted===0){say('NO WANTED LEVEL');return}if(player.cash<500){say('NEED ₹500 TO BRIBE');return}if(bribeCooldown>0){say('POLICE ARE WATCHING');return}player.cash-=500;setWanted(Math.max(0,wanted-2));reputation.police-=5;bribeCooldown=20;say('Bribe paid · wanted reduced')}
  function startMission(name){activeMission={name,stage:0,progress:0};closePanels();if(name==='hot'){missionStage=1;player.missionDrive=0;say('Uncle Ravi: Collect 3 thermoses near the bazaar!')}else{say('Priya: Retrieve the Metro crate. Avoid police.')};updateMission();saveProgress()}
  function startTurf(){if(turf.active)return;closePanels();turf={active:true,left:90,score:0};say('BAZAAR TURF WAR · 90 seconds');reputation.chai+=5}
  function updateTurf(dt){if(!turf.active)return;turf.left-=dt;turf.score+=dt*Math.max(1,player.charisma*.08);if(turf.left<=0){turf.active=false;player.cash+=5000;reputation.chai+=25;say('TURF WON · ₹5,000 + Chai Cartel');$('#turfText').textContent='Completed · 5 000 ₹ reward claimed';updateHud();saveProgress()}else $('#turfText').textContent=`Contested · ${Math.ceil(turf.left)}s · score ${Math.floor(turf.score)}`}
  function saveProgress(){try{localStorage.setItem('india-drive-save',JSON.stringify({region,cash:player.cash,hp:player.hp,missionStage,missionDone,language:$('#language')?.value,quality,wanted,reputation,inventory,playerClass:player.className}))}catch(e){}}
  function loadProgress(){
    try {
      const s=JSON.parse(localStorage.getItem('india-drive-save'));
      if(!s)return;
      region=clamp(s.region||0,0,regions.length-1);
      player.cash=Number.isFinite(s.cash)?s.cash:250;
      player.hp=Number.isFinite(s.hp)?s.hp:100;
      missionStage=s.missionStage||0;
      missionDone=!!s.missionDone;
      if(s.language&&$('#language'))$('#language').value=s.language;
      if(s.quality&&$('#quality')){$('#quality').value=s.quality;quality=s.quality}
      wanted=clamp(s.wanted||0,0,5);
      Object.assign(reputation,s.reputation||{});
      if(s.inventory)Object.keys(inventory).forEach(k=>{if(s.inventory[k]?.qty!==undefined)inventory[k].qty=s.inventory[k].qty});
      if(s.playerClass&&classes[s.playerClass])selectClass(s.playerClass);
    } catch(e) {}
  }

  let convoyCode='INDIA-'+String(Math.floor(Math.random()*10000)).padStart(4,'0');
  function setupConvoy(){if(!('BroadcastChannel' in window)){say('BROWSER TAB SYNC UNAVAILABLE');return}channel=new BroadcastChannel('india-drive:'+convoyCode);channel.onmessage=e=>{const d=e.data;if(!d||d.id===convoyCode)return;if(d.type==='state')peers.set(d.id,{x:d.x,y:d.y,angle:d.angle,color:d.color,walk:d.walk,last:performance.now()});if(d.type==='leave')peers.delete(d.id)};broadcastState();setInterval(()=>{broadcastState();const now=performance.now();for(const [id,p] of peers)if(now-p.last>5000)peers.delete(id);updateHud()},250)}
  function broadcastState(){if(!channel)return;channel.postMessage({type:'state',id:convoyCode,x:player.x,y:player.y,angle:vehicle.angle,color:'#d9fa65',walk:player.walk})}

  function buildCities(){const grid=$('#cityGrid');if(!grid)return;grid.innerHTML='';regions.forEach((r,i)=>{const b=document.createElement('button');b.className='city-option'+(i===region?' selected':'');b.innerHTML=`<span><b>${r.city}</b><small>${r.state}</small></span><i>${r.cities.join(' · ')}</i>`;b.onclick=()=>setRegion(i);grid.appendChild(b)})}
  function applyLanguage(){const t=text();document.documentElement.lang=$('#language')?.value||'sk';$('.eyebrow').innerHTML=`<span>↗</span> ${t.story} <b>${t.active}</b>`;$('.mission-card p').id='missionText';$('#missionText').textContent=t.task;$('#missionTitle').textContent=t.mission;$('.radio b').textContent=t.radio+' · FM';$('#mapButton').setAttribute('aria-label',t.map);$('#settingsButton').setAttribute('aria-label',t.settings);updateMission();saveProgress()}

  loadProgress();updateLocation();buildCities();buildClasses();buildInventory();
  $('#speed').textContent='0';updateHud();updateMission();$('#convoyCode').textContent=convoyCode;
  setupConvoy();

  document.querySelectorAll('[data-close]').forEach(el=>el.addEventListener('click',closePanels));
  $('#mapButton')?.addEventListener('click',()=>openPanel('mapPanel'));
  $('#settingsButton')?.addEventListener('click',()=>openPanel('settingsPanel'));
  $('#convoyButton')?.addEventListener('click',()=>openPanel('convoyPanel'));
  $('#cameraButton')?.addEventListener('click',()=>keyAction('c'));$('#hornButton')?.addEventListener('click',honk);$('#radioRail')?.addEventListener('click',toggleRadio);$('#radioButton')?.addEventListener('click',toggleRadio);
  $('#profileButton')?.addEventListener('click',()=>openPanel('characterPanel'));$('#inventoryButton')?.addEventListener('click',()=>openPanel('inventoryPanel'));$('#missionsButton')?.addEventListener('click',()=>openPanel('missionsPanel'));$$('[data-mission]').forEach(b=>b.addEventListener('click',()=>startMission(b.dataset.mission)));$('#turfButton')?.addEventListener('click',startTurf);
  $('#language')?.addEventListener('change',applyLanguage);$('#quality')?.addEventListener('change',e=>{quality=e.target.value;saveProgress();say('GRAPHICS: '+quality.toUpperCase())});$('#volume')?.addEventListener('input',()=>{audioWake();audioUpdate();saveProgress()});
  $('#continueButton')?.addEventListener('click',()=>{$('#missionComplete').classList.remove('show');say('EXPLORE THE CITY')});
  $('#actionButton')?.addEventListener('pointerdown',e=>{e.preventDefault();if(player.walk&&missionStage===0&&Math.hypot(player.x-market.x,player.y-market.y)<92)workAtMarket();else interact()});
  document.querySelectorAll('[data-touch]').forEach(b=>b.addEventListener('pointerdown',e=>{e.preventDefault();touch[b.dataset.touch]=true;if(b.dataset.touch==='boost')audioWake()}));document.querySelectorAll('[data-touch]').forEach(b=>{const off=e=>{e.preventDefault();touch[b.dataset.touch]=false};b.addEventListener('pointerup',off);b.addEventListener('pointercancel',off);b.addEventListener('pointerleave',off)});
  const wheel=$('#wheel');if(wheel){let active=false,cx=0;wheel.addEventListener('pointerdown',e=>{active=true;cx=e.clientX;wheel.setPointerCapture(e.pointerId)});wheel.addEventListener('pointermove',e=>{if(active)touch.steer=clamp((e.clientX-cx)/34,-1,1)});const end=()=>{active=false;touch.steer=0};wheel.addEventListener('pointerup',end);wheel.addEventListener('pointercancel',end)}
  $('#copyCode')?.addEventListener('click',()=>navigator.clipboard?.writeText(convoyCode).then(()=>say('CONVOY CODE COPIED')).catch(()=>say(convoyCode)));
  $('#joinButton')?.addEventListener('click',()=>{const code=$('#joinCode').value.trim().toUpperCase();if(!/^INDIA-\d{4}$/.test(code)){say('ENTER INDIA-0000');return}convoyCode=code;if(channel){channel.close();channel=null}$('#convoyCode').textContent=convoyCode;setupConvoy();say('CONNECTED TO LOCAL CONVOY')});

  addEventListener('beforeunload',()=>{if(channel)channel.postMessage({type:'leave',id:convoyCode})});
  setInterval(audioUpdate,100);
