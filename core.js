"use strict";
//////////////////////////////////////////////////////////////
// ===== 基础初始化 =====
//////////////////////////////////////////////////////////////

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x9aa0aa,50,180);

// procedural skybox
const skyGeo=new THREE.SphereGeometry(200,64,64);
const skyMat=new THREE.ShaderMaterial({
    uniforms:{
        uTopColor:{value:new THREE.Color(0x8a9bb0)},
        uHorizonColor:{value:new THREE.Color(0xd4c5b5)},
        uBottomColor:{value:new THREE.Color(0xb8b0a8)},
        uOffset:{value:0.1},
        uExponent:{value:0.8}
    },
    vertexShader:`varying vec3 vWorldPosition;void main(){vec4 wp=modelMatrix*vec4(position,1.0);vWorldPosition=wp.xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`uniform vec3 uTopColor;uniform vec3 uHorizonColor;uniform vec3 uBottomColor;uniform float uOffset;uniform float uExponent;varying vec3 vWorldPosition;void main(){float h=normalize(vWorldPosition).y;float t=max(0.0,min(1.0,(h+uOffset)/(1.0+uOffset*2.0)));t=pow(t,uExponent);vec3 col=mix(uBottomColor,uHorizonColor,t);col=mix(col,uTopColor,smoothstep(0.5,0.8,t));gl_FragColor=vec4(col,1.0);}`,
    side:THREE.BackSide,depthWrite:false
});
const skyDome=new THREE.Mesh(skyGeo,skyMat);
skyDome.renderOrder=-1;
scene.add(skyDome);

const camera = new THREE.PerspectiveCamera(
75,
window.innerWidth/window.innerHeight,
0.1,
300
);

const renderer = new THREE.WebGLRenderer({antialias:true});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setSize(window.innerWidth,window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;
document.body.appendChild(renderer.domElement);
//////////////////////////////////////////////////////////////
// ===== UI =====
//////////////////////////////////////////////////////////////

const hpEl = document.getElementById('hp');
const ammoEl = document.getElementById('ammo');
const reserveEl = document.getElementById('reserve');
const weaponEl = document.getElementById('weapon');
const scoreEl = document.getElementById('scoreText');
const comboText = document.getElementById('comboText');
const timeText = document.getElementById('timeText');
const staminaBar = document.getElementById('staminaBar');
const bossBarWrap = document.getElementById('bossBarWrap');
const bossBar = document.getElementById('bossBar');
let surviveTime=0;
let score = 0;

let combo = 0;
let comboTimer = 0;
let bestCombo = 0;

let timeScale = 1.0;
let whiteFlashOpacity = 0;

let kills = 0;
let totalEnemies = 0;

const bestScore = Number(
localStorage.getItem('fps_best') || 0
);
const waveEl = document.getElementById('wave');
const crosshair = document.getElementById('crosshair');
const adsDot = document.getElementById('adsDot');
const centerText = document.getElementById('centerText');
const pickupText = document.getElementById('pickupText');
const damageNumberLayer = document.getElementById('damageNumberLayer');
const lowHpEdges = [
    document.getElementById('lowHpTop'),
    document.getElementById('lowHpBottom'),
    document.getElementById('lowHpLeft'),
    document.getElementById('lowHpRight')
];

const flashEdges = [
    document.getElementById('flashTop'),
    document.getElementById('flashBottom'),
    document.getElementById('flashLeft'),
    document.getElementById('flashRight')
];

const minimap = document.getElementById('minimap');
const minimapPlayer = document.getElementById('minimapPlayer');
const minimapWalls = document.getElementById('minimapWalls');
const minimapEnemies = document.getElementById('minimapEnemies');

//////////////////////////////////////////////////////////////
// ===== 菜单 =====
//////////////////////////////////////////////////////////////

const startMenu = document.getElementById('startMenu');
const pauseMenu = document.getElementById('pauseMenu');
const endMenu = document.getElementById('endMenu');
const shopMenu = document.getElementById('shopMenu');
const shopScore = document.getElementById('shopScore');
const shopButtons = document.getElementById('shopButtons');
const closeShopBtn = document.getElementById('closeShopBtn');
const endTitle = document.getElementById('endTitle');

let paused=true;
let gameOver=false;
let started=false;
let lowHpActive = false;
let heartbeatTimer = 0;
let breathTimer = 0;
//////////////////////////////////////////////////////////////
// ===== 灯光 =====
//////////////////////////////////////////////////////////////

const hemi = new THREE.HemisphereLight(0xb0c0d0,0x8a7e72,1.2);
scene.add(hemi);

const dir = new THREE.DirectionalLight(0xe0d5c8,0.6);
dir.position.set(30,40,20);
dir.castShadow=true;
dir.shadow.mapSize.set(2048,2048);
scene.add(dir);
//////////////////////////////////////////////////////////////
// ===== 地板 =====
//////////////////////////////////////////////////////////////

const floor = new THREE.Mesh(
new THREE.PlaneGeometry(160,160),
new THREE.MeshStandardMaterial({
color:0x5a6578,roughness:0.85,metalness:0.0
})
);

floor.rotation.x=-Math.PI/2;
floor.receiveShadow=true;
scene.add(floor);
//////////////////////////////////////////////////////////////
// ===== 程序化地图生成 =====
//////////////////////////////////////////////////////////////

const walls=[];
const rooms=[];
const barrels = [];
const explosionFragments = [];
const fluorescentLights = [];

// shared materials
const matWall=new THREE.MeshStandardMaterial({color:'#6b7280',roughness:0.9,metalness:0.0});
const matWallCorridor=new THREE.MeshStandardMaterial({color:'#6a7585',roughness:0.9,metalness:0.0});
const matCrate=new THREE.MeshStandardMaterial({color:'#4a5568',roughness:0.85,metalness:0.0});
const matStripe=new THREE.MeshStandardMaterial({color:'#ccbbaa',roughness:0.9,metalness:0.0});
const matHalfWall=new THREE.MeshStandardMaterial({color:'#7f8c8d',roughness:0.9,metalness:0.0});
const matDesk=new THREE.MeshStandardMaterial({color:'#554433',roughness:0.85,metalness:0.0});
const matPlatform=new THREE.MeshStandardMaterial({color:'#4a5568',roughness:0.9,metalness:0.0});
const matCeiling=new THREE.MeshStandardMaterial({color:'#505560',roughness:1.0,metalness:0.0});
const matPillar=new THREE.MeshStandardMaterial({color:'#555a60',roughness:0.9,metalness:0.0});
const matCurb=new THREE.MeshStandardMaterial({color:'#555a60',roughness:0.9,metalness:0.0});

function createWall(x,z,w,h,d){
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),matWall);
    mesh.position.set(x,h/2,z);
    mesh.castShadow=true;
    mesh.receiveShadow=true;
    scene.add(mesh);
    walls.push(mesh);
}

function createWallCorridor(x,z,w,h,d){
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),matWallCorridor);
    mesh.position.set(x,h/2,z);
    mesh.castShadow=true;
    mesh.receiveShadow=true;
    scene.add(mesh);
    walls.push(mesh);
}

function createBarrel(x,z){
    const group = new THREE.Group();
    const body = new THREE.Mesh(
        new THREE.CylinderGeometry(1,1,3,16),
        new THREE.MeshStandardMaterial({color:'#cc0000',emissive:0x330000})
    );
    body.castShadow = true;
    body.receiveShadow = true;
    body.name = 'barrel';
    const stripe = new THREE.Mesh(
        new THREE.CylinderGeometry(1.03,1.03,0.18,16),
        new THREE.MeshStandardMaterial({color:'#ffcc00',emissive:0x332200})
    );
    stripe.position.y = 0.8;
    group.add(body); group.add(stripe);
    group.position.set(x,1.5,z);
    scene.add(group);
    barrels.push({mesh:group,body,hp:3,alive:true,flashTimer:0});
}

function createCrate(x,z,w,d,h){
    if(!h)h=2.5;
    const crate=new THREE.Group();
    const body=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),matCrate);
    body.position.y=h/2;
    body.castShadow=true; body.receiveShadow=true;
    crate.add(body);
    const stripe=new THREE.Mesh(new THREE.BoxGeometry(w+0.05,0.12,d+0.05),matStripe);
    stripe.position.y=h+0.02;
    crate.add(stripe);
    crate.position.set(x,0,z);
    scene.add(crate);
    walls.push(new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshBasicMaterial({visible:false})));
    walls[walls.length-1].position.set(x,h/2,z);
    // AO contact shadow
    const aoGeo2=new THREE.PlaneGeometry(w*1.05,d*1.05);
    const aoMat2=new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:0.25});
    const aoPlane2=new THREE.Mesh(aoGeo2,aoMat2);
    aoPlane2.rotation.x=-Math.PI/2;
    aoPlane2.position.set(x,0.03,z);
    scene.add(aoPlane2);
}

function createHalfWall(x,z,w,d){
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,1.2,d),matHalfWall);
    mesh.position.set(x,0.6,z);
    mesh.castShadow=true; mesh.receiveShadow=true;
    scene.add(mesh);
    walls.push(mesh);
}

function createDesk(x,z){
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(1.2,0.7,0.8),matDesk);
    mesh.position.set(x,0.35,z);
    mesh.castShadow=true; mesh.receiveShadow=true;
    scene.add(mesh);
    walls.push(mesh);
    // AO
    const aoGeo3=new THREE.PlaneGeometry(1.3,0.9);
    const aoMat3=new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:0.25});
    const aoPlane3=new THREE.Mesh(aoGeo3,aoMat3);
    aoPlane3.rotation.x=-Math.PI/2;
    aoPlane3.position.set(x,0.03,z);
    scene.add(aoPlane3);
}

function createFluorescentTube(x,y,z){
    // tube mesh (StandardMaterial + weak emissive, not BasicMaterial)
    const tubeGeo=new THREE.BoxGeometry(0.15,0.08,1.8);
    const tubeMat=new THREE.MeshStandardMaterial({
        color:0xddddcc,emissive:0x222211,emissiveIntensity:0.2,roughness:1.0
    });
    const tube=new THREE.Mesh(tubeGeo,tubeMat);
    tube.position.set(x,y,z);
    scene.add(tube);

    // point light (warm neutral white, ~4500K)
    const fluoLight=new THREE.PointLight(0xeeeedd,0.6,18,2);
    fluoLight.position.set(x,y-0.4,z);
    scene.add(fluoLight);

    fluorescentLights.push({mesh:tube,light:fluoLight});

    // AO contact shadow plane
    const aoGeo=new THREE.PlaneGeometry(2,4);
    const aoMat=new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:0.2});
    const aoPlane=new THREE.Mesh(aoGeo,aoMat);
    aoPlane.rotation.x=-Math.PI/2;
    aoPlane.position.set(x,0.03,z);
    scene.add(aoPlane);

    return tube;
}

function createEmergencyLight(x,y,z){
    const emGeo=new THREE.BoxGeometry(0.08,0.08,0.08);
    const emMat=new THREE.MeshStandardMaterial({
        color:0xffaa77,emissive:0x331100,emissiveIntensity:0.3,roughness:1.0
    });
    const emMesh=new THREE.Mesh(emGeo,emMat);
    emMesh.position.set(x,y,z);
    scene.add(emMesh);
    const emLight=new THREE.PointLight(0xffaa77,0.15,3);
    emLight.position.set(x,y,z);
    scene.add(emLight);
}

function createPillar(x,z,w,h,d){
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),matPillar);
    mesh.position.set(x,h/2,z);
    mesh.castShadow=true; mesh.receiveShadow=true;
    scene.add(mesh);
    walls.push(mesh);
    const aoGeo4=new THREE.PlaneGeometry(w*1.1,d*1.1);
    const aoMat4=new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:0.25});
    const aoPlane4=new THREE.Mesh(aoGeo4,aoMat4);
    aoPlane4.rotation.x=-Math.PI/2;
    aoPlane4.position.set(x,0.03,z);
    scene.add(aoPlane4);
}

function createCurb(x,z,len,dir){
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(dir==='x'?len:0.3,0.15,dir==='z'?len:0.3),matCurb);
    mesh.position.set(x,0.075,z);
    mesh.receiveShadow=true;
    scene.add(mesh);
}

function createCeiling(x,z,w,d,y){
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,d),matCeiling);
    mesh.rotation.x=-Math.PI/2;
    mesh.position.set(x,y||6,z);
    mesh.receiveShadow=true;
    scene.add(mesh);
}

function createPlatform(x,z,w,d,h){
    if(!h)h=1.5;
    const group=new THREE.Group();
    const body=new THREE.Mesh(new THREE.BoxGeometry(w,0.3,d),matPlatform);
    body.position.y=h;
    body.castShadow=true; body.receiveShadow=true;
    group.add(body);
    const stripe=new THREE.Mesh(new THREE.BoxGeometry(w+0.05,0.05,d+0.05),matStripe);
    stripe.position.y=h+0.15;
    group.add(stripe);
    group.position.set(x,0,z);
    scene.add(group);
    const collider=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshBasicMaterial({visible:false}));
    collider.position.set(x,h/2,z);
    scene.add(collider);
    walls.push(collider);
}

function createRamp(x,z,w,dir,topH){
    if(!topH)topH=1.5;
    const len=topH/Math.tan(15*Math.PI/180);
    const geo=new THREE.BoxGeometry(w,0.2,len);
    const mesh=new THREE.Mesh(geo,matPlatform);
    mesh.position.set(x,topH/2,z);
    mesh.rotation.x=dir==='z'?-15*Math.PI/180:0;
    mesh.rotation.z=dir==='x'?15*Math.PI/180:0;
    mesh.castShadow=true; mesh.receiveShadow=true;
    scene.add(mesh);
    const collider=new THREE.Mesh(new THREE.BoxGeometry(w,topH,len),new THREE.MeshBasicMaterial({visible:false}));
    collider.position.set(x,topH/2,z);
    scene.add(collider);
    walls.push(collider);
}

function createCrateStack(x,z){
    for(let i=0;i<3;i++){
        const crate=new THREE.Group();
        const body=new THREE.Mesh(new THREE.BoxGeometry(2,2.5,3),matCrate);
        body.position.y=1.25+i*2.5;
        body.castShadow=true; body.receiveShadow=true;
        crate.add(body);
        const stripe=new THREE.Mesh(new THREE.BoxGeometry(2.05,0.12,3.05),matStripe);
        stripe.position.y=2.5+i*2.5+0.02;
        crate.add(stripe);
        crate.position.set(x,0,z);
        scene.add(crate);
    }
    const collider=new THREE.Mesh(new THREE.BoxGeometry(2,7.5,3),new THREE.MeshBasicMaterial({visible:false}));
    collider.position.set(x,3.75,z);
    scene.add(collider);
    walls.push(collider);
}

function aabbOverlap(a,b){
    return Math.abs(a.x-b.x)<(a.w+b.w)/2 && Math.abs(a.z-b.z)<(a.d+b.d)/2;
}

function generateMap(){
    // 1. Generate rooms
    const totalRooms=4+Math.floor(Math.random()*3); // 4~6
    const roomPool=[];

    for(let i=0;i<totalRooms;i++){
        const rand=Math.random();
        let type, w, d;
        if(rand<0.4){
            type='storage'; w=12+Math.random()*6; d=12+Math.random()*6;
        }else if(rand<0.7){
            type='corridor'; w=4+Math.random()*2; d=20+Math.random()*20;
        }else if(rand<0.9){
            type='office'; w=10+Math.random()*4; d=10+Math.random()*4;
        }else{
            type='junction'; w=10; d=10;
        }

        let tries=0, placed=false;
        while(tries<20){
            tries++;
            const x=(Math.random()*120)-60;
            const z=(Math.random()*120)-60;
            const candidate={x,z,w,d,type};

            // check bounds
            if(Math.abs(x)+w/2>70||Math.abs(z)+d/2>70)continue;

            // check overlap with existing rooms
            let overlap=false;
            for(const r of roomPool){
                if(aabbOverlap(candidate,{x:r.x,z:r.z,w:r.w+4,d:r.d+4})){
                    overlap=true; break;
                }
            }
            if(overlap)continue;

            roomPool.push(candidate);
            placed=true;
            break;
        }
        if(!placed){
            // force place at edge
            const x=(Math.random()*120)-60;
            const z=(Math.random()*120)-60;
            roomPool.push({x,z,w,d,type});
        }
    }

    // 2. Build each room
    for(const r of roomPool){
        rooms.push({x:r.x,z:r.z,w:r.w,d:r.d,_type:r.type});
        createRoom(r.x,r.z,r.w,r.d,r.type);
    }

    // 3. MST connection (Kruskal-like: connect nearest unconnected)
    const connected=new Set([0]);
    const edges=[];
    while(connected.size<roomPool.length){
        let bestDist=Infinity, bestA=-1, bestB=-1;
        for(const a of connected){
            for(let b=0;b<roomPool.length;b++){
                if(connected.has(b))continue;
                const ra=roomPool[a], rb=roomPool[b];
                const dist=Math.abs(ra.x-rb.x)+Math.abs(ra.z-rb.z);
                if(dist<bestDist){bestDist=dist; bestA=a; bestB=b;}
            }
        }
        if(bestB>=0){
            connected.add(bestB);
            edges.push([bestA,bestB]);
            connectRooms(roomPool[bestA],roomPool[bestB]);
        }else break;
    }

    // 4. Redundant connections (1~2 extra)
    const extraCount=1+Math.floor(Math.random()*2);
    for(let i=0;i<extraCount;i++){
        const a=Math.floor(Math.random()*roomPool.length);
        const b=Math.floor(Math.random()*roomPool.length);
        if(a!==b&&!edges.some(e=>(e[0]===a&&e[1]===b)||(e[0]===b&&e[1]===a))){
            connectRooms(roomPool[a],roomPool[b]);
        }
    }

    // 5. Decorations
    // Barrels: 2 storage rooms
    const storages=roomPool.filter(r=>r.type==='storage');
    for(let i=0;i<Math.min(2,storages.length);i++){
        const s=storages[i];
        createBarrel(s.x+(Math.random()*4-2),s.z+(Math.random()*4-2));
    }

    // Crate stacks at map edges
    createCrateStack(-55,-55);
    createCrateStack(55,55);
}

function createRoom(x,z,w,d,type){
    const hw=w/2, hd=d/2;

    if(type==='storage'){
        // enclosed walls with entry gaps
        const gapW=3;
        const gapSide=Math.floor(Math.random()*4);
        const sides=[
            {x:x, z:z-hd, len:w, dir:'x'}, // north
            {x:x, z:z+hd, len:w, dir:'x'}, // south
            {x:x-hw, z:z, len:d, dir:'z'}, // west
            {x:x+hw, z:z, len:d, dir:'z'}  // east
        ];
        for(let si=0;si<4;si++){
            if(si===gapSide){
                // wall with gap
                const s=sides[si];
                const halfLen=(s.len-gapW)/2;
                if(s.dir==='x'){
                    if(halfLen>1){createWall(s.x-halfLen/2-gapW/2,s.z,halfLen,5,0.8);}
                    if(halfLen>1){createWall(s.x+halfLen/2+gapW/2,s.z,halfLen,5,0.8);}
                }else{
                    if(halfLen>1){createWall(s.x,s.z-halfLen/2-gapW/2,0.8,5,halfLen);}
                    if(halfLen>1){createWall(s.x,s.z+halfLen/2+gapW/2,0.8,5,halfLen);}
                }
            }else{
                const s=sides[si];
                createWall(s.x,s.z,s.dir==='x'?s.len:0.8,5,s.dir==='z'?s.len:0.8);
            }
        }

        // ceiling
        createCeiling(x,z,w,d,6);

        // light leaks (warm sunset glow strips)
        for(let li=0;li<3;li++){
            const leakGeo=new THREE.BoxGeometry(w*0.6,0.05,0.2);
            const leakMat=new THREE.MeshStandardMaterial({color:0xffeedd,emissive:0x443322,emissiveIntensity:0.2,roughness:1.0});
            const leak=new THREE.Mesh(leakGeo,leakMat);
            leak.position.set(x,5.8,z+(li-1)*d*0.25);
            scene.add(leak);
        }

        // crates: 2-4, with at least 1 channel (width>=3) and 1 L-shape
        const crateCount=2+Math.floor(Math.random()*3);
        for(let i=0;i<crateCount;i++){
            const cx=x+(Math.random()*w-w/2)*0.7;
            const cz=z+(Math.random()*d-d/2)*0.7;
            const cw=1.5+Math.random()*2.5;
            const cd=1.5+Math.random()*2.5;
            createCrate(cx,cz,cw,cd,2.5);
        }

    }else if(type==='corridor'){
        // open corridor, no internal cover, fluorescent tubes every 6 units
        const corridorWalls=[
            {x:x, z:z-hd, len:w, dir:'x'},
            {x:x, z:z+hd, len:w, dir:'x'},
        ];
        for(const s of corridorWalls){
            createWallCorridor(s.x,s.z,s.dir==='x'?s.len:0.8,5,s.dir==='z'?s.len:0.8);
        }
        // fluorescent tubes along center every 10 units
        for(let p=-hd+5;p<hd;p+=10){
            createFluorescentTube(x,4.2,z+p);
        }
        // emergency red lights at corridor ends
        createEmergencyLight(x,1.2,z-hd+1);
        createEmergencyLight(x,1.2,z+hd-1);

    }else if(type==='office'){
        // full walls
        createWall(x,z-hd,w,5,0.8);
        createWall(x,z+hd,w,5,0.8);
        createWall(x-hw,z,0.8,5,d);
        createWall(x+hw,z,0.8,5,d);

        // ceiling
        createCeiling(x,z,w,d,6);

        // light leaks (warm sunset glow strips)
        for(let li=0;li<2;li++){
            const leakGeo=new THREE.BoxGeometry(w*0.5,0.05,0.2);
            const leakMat=new THREE.MeshStandardMaterial({color:0xffeedd,emissive:0x443322,emissiveIntensity:0.2,roughness:1.0});
            const leak=new THREE.Mesh(leakGeo,leakMat);
            leak.position.set(x,5.8,z+(li-0.5)*d*0.3);
            scene.add(leak);
        }

        // half walls dividing into 2-3 partitions
        const parts=2+Math.floor(Math.random()*2);
        for(let i=0;i<parts-1;i++){
            const hx=x-w/2+(i+1)*w/parts;
            const hd2=d*0.7;
            createHalfWall(hx,z,0.4,hd2);
        }
        // desks per partition
        for(let i=0;i<parts;i++){
            const dx=x-w/2+i*w/parts+w/parts/2;
            const dz=z+(Math.random()*d*0.4-d*0.2);
            createDesk(dx,dz);
        }

    }else if(type==='junction'){
        // no enclosing walls, 4-way open
        const pz=2; // pillar size
        createPillar(x-w/2,z-d/2,pz,5,pz);
        createPillar(x+w/2,z-d/2,pz,5,pz);
        createPillar(x-w/2,z+d/2,pz,5,pz);
        createPillar(x+w/2,z+d/2,pz,5,pz);

        // central barrel
        createBarrel(x,z);
    }
}

function connectRooms(a,b){
    const cw=5; // corridor width

    // Manhattan path: randomly choose X-first or Z-first
    const xFirst=Math.random()>0.5;

    if(xFirst){
        // X segment then Z segment
        const midX=b.x;
        const minZ1=Math.min(a.z,b.z), maxZ1=Math.max(a.z,b.z);
        createWall(midX, a.z-cw/2-0.4, Math.abs(a.x-b.x)+2, 5, 0.8);
        createWall(midX, a.z+cw/2+0.4, Math.abs(a.x-b.x)+2, 5, 0.8);
        // curbs
        createCurb(midX, a.z-cw/2, Math.abs(a.x-b.x)+2, 'x');
        createCurb(midX, a.z+cw/2, Math.abs(a.x-b.x)+2, 'x');
        // Z segment
        createWall(b.x-cw/2-0.4, (minZ1+maxZ1)/2, 0.8, 5, Math.abs(a.z-b.z)+2);
        createWall(b.x+cw/2+0.4, (minZ1+maxZ1)/2, 0.8, 5, Math.abs(a.z-b.z)+2);
        createCurb(b.x-cw/2, (minZ1+maxZ1)/2, Math.abs(a.z-b.z)+2, 'z');
        createCurb(b.x+cw/2, (minZ1+maxZ1)/2, Math.abs(a.z-b.z)+2, 'z');
        // corner pillar
        createPillar(b.x, a.z, 1.5, 5, 1.5);
    }else{
        // Z segment then X segment
        const midZ=b.z;
        const minX1=Math.min(a.x,b.x), maxX1=Math.max(a.x,b.x);
        createWall(a.x-cw/2-0.4, midZ, 0.8, 5, Math.abs(a.z-b.z)+2);
        createWall(a.x+cw/2+0.4, midZ, 0.8, 5, Math.abs(a.z-b.z)+2);
        createCurb(a.x-cw/2, midZ, Math.abs(a.z-b.z)+2, 'z');
        createCurb(a.x+cw/2, midZ, Math.abs(a.z-b.z)+2, 'z');
        // X segment
        createWall((minX1+maxX1)/2, b.z-cw/2-0.4, Math.abs(a.x-b.x)+2, 5, 0.8);
        createWall((minX1+maxX1)/2, b.z+cw/2+0.4, Math.abs(a.x-b.x)+2, 5, 0.8);
        createCurb((minX1+maxX1)/2, b.z-cw/2, Math.abs(a.x-b.x)+2, 'x');
        createCurb((minX1+maxX1)/2, b.z+cw/2, Math.abs(a.x-b.x)+2, 'x');
        // corner pillar
        createPillar(a.x, b.z, 1.5, 5, 1.5);
    }
}

// Execute map generation
generateMap();

//////////////////////////////////////////////////////////////
// ===== 地图边界墙 =====
//////////////////////////////////////////////////////////////

function createBoundaryWall(x,y,z,w,h,d){
    const wall = new THREE.Mesh(
        new THREE.BoxGeometry(w,h,d),
        new THREE.MeshBasicMaterial({visible:false})
    );
    wall.position.set(x,y,z);
    scene.add(wall);
    walls.push(wall);
}

// left
createBoundaryWall(-80,10,0,4,20,160);
// right
createBoundaryWall(80,10,0,1,20,160);
// front
createBoundaryWall(0,10,-80,160,20,1);
// back
createBoundaryWall(0,10,80,160,20,1);

// Platforms: 1 storage room and 1 junction
var _storages=[]; var _junctions=[];
for(var _ri=0;_ri<rooms.length;_ri++){
    if(rooms[_ri]._type==='storage')_storages.push(rooms[_ri]);
    if(rooms[_ri]._type==='junction')_junctions.push(rooms[_ri]);
}
if(_storages.length>0){
    var s=_storages[0];
    createPlatform(s.x+2,s.z+2,4,4,1.5);
    createRamp(s.x,s.z+2,4,'z',1.5);
}
if(_junctions.length>0){
    var j=_junctions[0];
    createPlatform(j.x+2,j.z+2,3,3,1.5);
}
//////////////////////////////////////////////////////////////
// ===== 枪口火焰 =====
//////////////////////////////////////////////////////////////

const muzzle = new THREE.PointLight(0xffaa33,0,8);
camera.add(muzzle);
muzzle.position.set(0,0,-1);
//////////////////////////////////////////////////////////////
// ===== 爆炸碎片对象池 =====
//////////////////////////////////////////////////////////////

for(let i=0;i<40;i++){

    const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.25,0.25,0.25),
        new THREE.MeshStandardMaterial({
            color:0x552200,
            emissive:0x221100
        })
    );

    mesh.visible = false;

    scene.add(mesh);

    explosionFragments.push({
        mesh,
        active:false,
        velocity:new THREE.Vector3(),
        life:0
    });
}

const raycaster = new THREE.Raycaster();
const enemyLaserGeom =
new THREE.BufferGeometry();

const enemyLaser =
new THREE.Line(

    enemyLaserGeom,

    new THREE.LineBasicMaterial({
        color:0xff0000
    })
);

//////////////////////////////////////////////////////////////
// ===== 主循环 =====
//////////////////////////////////////////////////////////////

let footstepTimer = 0;
let wasAirborne = false;

const tempForward = new THREE.Vector3();
const tempRight = new THREE.Vector3();
const tempMove = new THREE.Vector3();
const tempNext = new THREE.Vector3();
const tempMouse = new THREE.Vector2();
const tempLook = new THREE.Vector3();
const tempScreen = new THREE.Vector3();
const tempExplosionPos = new THREE.Vector3();
const tempLinePoints = [
    new THREE.Vector3(),
    new THREE.Vector3()
];

enemyLaser.visible = false;

scene.add(enemyLaser);

let globalTime=0;
let prev=performance.now();
