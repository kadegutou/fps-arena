"use strict";
//////////////////////////////////////////////////////////////
// ===== 玩家 =====
//////////////////////////////////////////////////////////////

const player={
height:1.8,
targetHeight:1.8,
hp:100,
speed:11,
baseSpeed:11,
sprintSpeed:18,
slideSpeed:25,
yaw:0,
pitch:0,
ads:false,
sprinting:false,
sliding:false,
slideTimer:0,
slideStunTimer:0,
slideDir:new THREE.Vector3(),
stamina:3,
maxStamina:3,
invincible:false,
vel:new THREE.Vector3(),
canJump:true,
upgrades:{damage:0,mag:0,speed:0,reload:0}
};

camera.position.set(0,player.height,0);
//////////////////////////////////////////////////////////////
// ===== 升级系统 =====
//////////////////////////////////////////////////////////////

const upgradeDefs=[
{key:'damage',name:'火力升级',desc:'武器伤害 +10%',cost:200,max:5},
{key:'mag',name:'扩容弹匣',desc:'弹匣容量 +5',cost:150,max:5},
{key:'speed',name:'轻装上阵',desc:'玩家移速 +8%',cost:150,max:3},
{key:'reload',name:'快速换弹',desc:'换弹时间 -15%',cost:150,max:3}
];

function applyUpgrades(){
    for(let wi=0;wi<weapons.length;wi++){
        const w=weapons[wi];
        w.damage=Math.round(w.baseDamage*(1+0.1*player.upgrades.damage));
        if(wi!==3) w.mag=w.baseMag+5*player.upgrades.mag;
    }
    player.baseSpeed=11*(1+0.08*player.upgrades.speed);
}
//////////////////////////////////////////////////////////////
// ===== Pointer Lock =====
//////////////////////////////////////////////////////////////

function lock(){

    getAudio();

    if(audioCtx && audioCtx.state === 'suspended'){
        audioCtx.resume();
    }

    renderer.domElement.requestPointerLock();
}

document.getElementById('startBtn').onclick=lock;
document.getElementById('resumeBtn').onclick=lock;

document.addEventListener('pointerlockchange',()=>{

if(document.pointerLockElement===renderer.domElement){
paused=false;
startMenu.classList.add('hidden');
pauseMenu.classList.add('hidden');
shopMenu.classList.add('hidden');
}else{
if(started&&!gameOver){
    if(shopMenu.classList.contains('hidden')){
        paused=true;
        pauseMenu.classList.remove('hidden');
    }
}
}
});

// crosshair settings
const chSettings=document.getElementById('crosshairSettings');
const chPresets=document.getElementById('chPresets');
const chColorPicker=document.getElementById('chColorPicker');
const chOpacitySlider=document.getElementById('chOpacitySlider');
const chOpacityVal=document.getElementById('chOpacityVal');
const chOutlineCheck=document.getElementById('chOutlineCheck');

const presetColors=['#ffffff','#00ffcc','#33ff77','#ffff00','#ff66cc','#ff8800','#ff4444','#88ccff'];
presetColors.forEach(function(c){
    const div=document.createElement('div');
    div.style.cssText='width:32px;height:32px;border-radius:4px;background:'+c+';cursor:pointer;border:2px solid #333;';
    div.onclick=function(){
        crosshairConfig.color=c;
        chColorPicker.value=c;
        applyCrosshairStyle();
    };
    chPresets.appendChild(div);
});

chColorPicker.addEventListener('input',function(e){
    crosshairConfig.color=e.target.value;
    applyCrosshairStyle();
});

chOpacitySlider.addEventListener('input',function(e){
    crosshairConfig.opacity=parseFloat(e.target.value);
    chOpacityVal.textContent=Math.round(crosshairConfig.opacity*100)+'%';
    applyCrosshairStyle();
});

chOutlineCheck.addEventListener('change',function(e){
    crosshairConfig.outlineColor=e.target.checked?'#000000':'transparent';
    applyCrosshairStyle();
});

document.getElementById('chSaveBtn').onclick=function(){
    saveCrosshairConfig();
};

document.getElementById('chBackBtn').onclick=function(){
    chSettings.classList.add('hidden');
    pauseMenu.classList.remove('hidden');
};

document.getElementById('settingsBtn').onclick=function(){
    pauseMenu.classList.add('hidden');
    chSettings.classList.remove('hidden');
};

//////////////////////////////////////////////////////////////
// ===== 输入 =====
//////////////////////////////////////////////////////////////

const keys={};
let mouseDown=false;

document.addEventListener('keydown',e=>{

keys[e.code]=true;

if(e.code==='Space'&&player.canJump){
player.vel.y=10;
player.canJump=false;
}

if(e.code==='ShiftLeft' || e.code==='ShiftRight'){

    if(
        player.stamina > 0 &&
        !player.sliding &&
        player.slideStunTimer <= 0
    ){
        player.sprinting = true;
        player.ads = false;
    }
}

if(e.code==='ControlLeft' || e.code==='ControlRight'){

    if(player.sprinting && !player.sliding){

        startSlide();
    }
}

if(e.code==='Digit1') switchWeapon(0);
if(e.code==='Digit2') switchWeapon(1);
if(e.code==='Digit3') switchWeapon(2);

if(e.code==='KeyR') reload();

if(e.code==='Digit4') switchWeapon(3);

if(e.code==='KeyB'){
    if(!gameOver && started){
        openShop();
    }
}

if(e.code==='Escape'){
    if(!shopMenu.classList.contains('hidden')){
        closeShop();
    }
}
});

document.addEventListener('keyup',e=>{
    if(e.code==='ShiftLeft' || e.code==='ShiftRight'){

    player.sprinting = false;
}
keys[e.code]=false;
});
//////////////////////////////////////////////////////////////
// ===== 鼠标视角 =====
//////////////////////////////////////////////////////////////

document.addEventListener('mousemove',e=>{

if(document.pointerLockElement!==renderer.domElement)return;

player.yaw-=e.movementX*0.002;
player.pitch-=e.movementY*0.002;

player.pitch=Math.max(-Math.PI/2,
Math.min(Math.PI/2,player.pitch));
});
//////////////////////////////////////////////////////////////
// ===== 碰撞 =====
//////////////////////////////////////////////////////////////

function collide(pos){

if(boss){

    const d =
    boss.mesh.position.distanceTo(pos);

    if(d<3.5){

        return true;
    }
}

for(const w of walls){

const dx=Math.abs(pos.x-w.position.x);
const dz=Math.abs(pos.z-w.position.z);

if(
dx<(w.geometry.parameters.width/2)+0.5 &&
dz<(w.geometry.parameters.depth/2)+0.5
){
return true;
}
}

return false;
}
function playSlideSound(){

    const buffer = audioCtx.createBuffer(1,4096,44100);
    const data = buffer.getChannelData(0);

    for(let i=0;i<data.length;i++){
        data[i]=(Math.random()*2-1)*0.25;
    }

    const src = audioCtx.createBufferSource();
    const filter = audioCtx.createBiquadFilter();
    const gain = audioCtx.createGain();

    filter.type='highpass';
    filter.frequency.value=800;

    gain.gain.setValueAtTime(0.1,audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(
        0.001,
        audioCtx.currentTime+0.3
    );

    src.buffer=buffer;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);

    src.start();
    src.stop(audioCtx.currentTime+0.3);
}

function startSlide(){

    player.sliding = true;
    player.ads = false;
    player.sprinting = false;
    player.invincible = true;

    player.slideTimer = 0.35;
    player.slideStunTimer = 0;

    player.targetHeight = 0.9;

    camera.getWorldDirection(player.slideDir);
    player.slideDir.y = 0;
    player.slideDir.normalize();

    playSlideSound();

    recoilX += 0.05;
}
function updatePlayer(dt){

// 原来的：
//FPS移动
//重力
//ADS
//recoil
//脚步
//全部放这里
////////////////////////////////////////////////////////////
// FPS 移动
////////////////////////////////////////////////////////////

if(weapons[currentWeapon].ammo <= 0){
    player.sprinting = false;
}

const forward = tempForward;

camera.getWorldDirection(forward);

forward.y = 0;
forward.normalize();

const right = tempRight;

right.set(
    -forward.z,
    0,
    forward.x
);

const move = tempMove;

move.set(0,0,0);

if(keys['KeyW']) move.add(forward);
if(keys['KeyS']) move.sub(forward);
if(keys['KeyA']) move.sub(right);
if(keys['KeyD']) move.add(right);

const moving = move.lengthSq() > 0;

if(player.stamina <= 0){
    player.sprinting = false;
}

if(!moving){
    player.sprinting = false;
}

if(player.sprinting && moving && !player.sliding){

    player.stamina -= dt;

    if(player.stamina <= 0){
        player.stamina = 0;
        player.sprinting = false;
    }

}else if(!player.sliding){

    player.stamina += dt * 0.75;

    if(player.stamina > player.maxStamina){
        player.stamina = player.maxStamina;
    }
}

player.speed = player.sprinting
? player.sprintSpeed
: player.baseSpeed;

if(moving && !player.sliding && player.slideStunTimer <= 0){

    if(Math.abs(player.vel.y) < 0.01){

        footstepTimer -= dt;

        if(footstepTimer <= 0){

            footstepTimer = 0.35;

            const buffer = audioCtx.createBuffer(
                1,
                2048,
                44100
            );

            const data = buffer.getChannelData(0);

            for(let i=0;i<data.length;i++){
                data[i] = (Math.random()*2-1)*0.2;
            }

            const src = audioCtx.createBufferSource();
            const filter = audioCtx.createBiquadFilter();
            const gain = audioCtx.createGain();

            filter.type = 'lowpass';
            filter.frequency.value = 300;

            gain.gain.value = 0.08;

            src.buffer = buffer;

            src.connect(filter);
            filter.connect(gain);
            gain.connect(audioCtx.destination);

            src.start();
            src.stop(audioCtx.currentTime + 0.06);
        }
    }

    move.normalize();

    crosshairTarget = Math.max(crosshairTarget, weapons[currentWeapon].chBase + (player.sprinting?12:6));

    const next = tempNext;

    next.copy(camera.position);

    next.x += move.x * player.speed * dt;
    next.z += move.z * player.speed * dt;

    if(!collide(next)){

        camera.position.x = next.x;
        camera.position.z = next.z;
    }

}else{

    crosshairTarget = Math.max(crosshairTarget, weapons[currentWeapon].chBase);
}

if(player.sliding){

    player.slideTimer -= dt;

    const slideNext = tempNext;

    slideNext.copy(camera.position);

    slideNext.x += player.slideDir.x * player.slideSpeed * dt;
    slideNext.z += player.slideDir.z * player.slideSpeed * dt;

    if(!collide(slideNext)){
        camera.position.x = slideNext.x;
        camera.position.z = slideNext.z;
    }

    player.pitch += Math.sin(performance.now()*0.04)*0.002;

    if(player.slideTimer <= 0){

        player.sliding = false;
        player.invincible = false;
        player.slideStunTimer = 0.3;
        player.targetHeight = 1.8;
    }
}

if(player.slideStunTimer > 0){

    player.slideStunTimer -= dt;

    crosshairTarget = Math.max(crosshairTarget, weapons[currentWeapon].chBase + 30);

    if(player.slideStunTimer < 0){
        player.slideStunTimer = 0;
    }
}

player.height +=
(player.targetHeight-player.height)*12*dt;

////////////////////////////////////////////////////////////
// 重力
////////////////////////////////////////////////////////////

player.vel.y-=22*dt;
if(camera.position.y>player.height+0.05){
    wasAirborne=true;
}
camera.position.y+=player.vel.y*dt;

if(camera.position.y<=player.height){

camera.position.y=player.height;
player.vel.y=0;
player.canJump=true;

if(wasAirborne){

    wasAirborne=false;

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type='sine';
    osc.frequency.value=120;

    gain.gain.value=0.15;

    gain.gain.exponentialRampToValueAtTime(
        0.001,
        audioCtx.currentTime+0.1
    );

    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start();
    osc.stop(audioCtx.currentTime+0.1);

    recoilX += 0.02;
}
}

}
