import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// --- Scene Setup ---
const container = document.getElementById('globe-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color('#020205'); // Deep space color

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 0, 50);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.minDistance = 25;
controls.maxDistance = 150;
controls.enablePan = false;

// --- Lighting (Day/Night Cycle) ---
// Minimal ambient light to make the night side appropriately dark
const ambientLight = new THREE.AmbientLight(0xffffff, 0.15);
scene.add(ambientLight);

// Directional light acts as the Sun
const sunLight = new THREE.DirectionalLight(0xffffff, 2.5);
sunLight.position.set(50, 0, 50); // Will animate this in loop
scene.add(sunLight);

// --- Earth Globe ---
const R = 20; // Earth radius
const sphereGeometry = new THREE.SphereGeometry(R, 64, 64);
const textureLoader = new THREE.TextureLoader();

// Using realistic daylight blue marble map
const earthMat = new THREE.MeshPhongMaterial({
    map: textureLoader.load('https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg'),
    bumpMap: textureLoader.load('https://unpkg.com/three-globe/example/img/earth-topology.png'),
    bumpScale: 0.15,
    specular: new THREE.Color('grey'),
    shininess: 10
});

const earth = new THREE.Mesh(sphereGeometry, earthMat);
scene.add(earth);

// --- Cloud Layer ---
const cloudGeometry = new THREE.SphereGeometry(R + 0.2, 64, 64);
const cloudMat = new THREE.MeshPhongMaterial({
    map: textureLoader.load('https://raw.githubusercontent.com/mrdoob/three.js/master/examples/textures/planets/earth_clouds_1024.png'),
    transparent: true,
    opacity: 0.6,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
});
const clouds = new THREE.Mesh(cloudGeometry, cloudMat);
scene.add(clouds);

// --- Data & Raycaster ---
const hotspotsGroup = new THREE.Group();
scene.add(hotspotsGroup);

const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
let hotspotsData = [];
let meshesDataMap = new Map();

// UI Elements
const popup = document.getElementById('popup-panel');
const popupCountry = document.getElementById('popup-country');
const popupSeverity = document.getElementById('popup-severity');
const popupCases = document.getElementById('popup-cases');
const popupActive = document.getElementById('popup-active');
const popupDeaths = document.getElementById('popup-deaths');
const popupRecovered = document.getElementById('popup-recovered');
const popupUpdated = document.getElementById('popup-updated');
const closePopup = document.getElementById('close-popup');

closePopup.addEventListener('click', () => {
    popup.classList.remove('active');
    setTimeout(() => popup.classList.add('hidden'), 500);
    // Reset camera? (Optional)
});

// Socket.io
const socket = io('http://localhost:5001');

socket.on('connect', () => {
    console.log('Connected to Backend!');
});

let currentSeverityFilter = 'all';
let currentDiseaseFilter = 'all';
let currentSearchQuery = '';
let currentTimelineScale = 1.0;

socket.on('hotspots_update', (data) => {
    console.log('Received data:', data.length, 'total hotspots');
    // Save original data
    window.originalHotspotsData = data;
    applyFilters();
});

// UI Elements for Filters
const searchInput = document.getElementById('searchInput');
const severityFilter = document.getElementById('severityFilter');
const diseaseFilter = document.getElementById('diseaseFilter');
const timelineSlider = document.getElementById('timeline-slider');
const timelineLabel = document.getElementById('timeline-label');

searchInput.addEventListener('input', (e) => {
    currentSearchQuery = e.target.value.toLowerCase();
    applyFilters();
});

severityFilter.addEventListener('change', (e) => {
    currentSeverityFilter = e.target.value;
    applyFilters();
});

diseaseFilter.addEventListener('change', (e) => {
    currentDiseaseFilter = e.target.value;
    applyFilters();
});

timelineSlider.addEventListener('input', (e) => {
    const val = parseInt(e.target.value);
    currentTimelineScale = val / 100;
    
    if (val === 100) {
        timelineLabel.innerText = 'Live Data';
    } else {
        // Mock timeline label
        const daysAgo = 100 - val;
        timelineLabel.innerText = `${daysAgo} Days Ago`;
    }
    applyFilters();
});

function applyFilters() {
    if (!window.originalHotspotsData) return;
    
    let filtered = window.originalHotspotsData;

    // Search filter
    if (currentSearchQuery) {
        filtered = filtered.filter(d => d.country && d.country.toLowerCase().includes(currentSearchQuery));
    }

    // Severity filter
    if (currentSeverityFilter !== 'all') {
        filtered = filtered.filter(d => d.severity === currentSeverityFilter);
    }

    // Disease filter
    if (currentDiseaseFilter !== 'all') {
        filtered = filtered.filter(d => d.disease === currentDiseaseFilter);
    }

    // Timeline scale mock (reduce cases for past dates)
    if (currentTimelineScale < 1.0) {
        filtered = filtered.map(d => ({
            ...d,
            cases: Math.floor(d.cases * currentTimelineScale),
            active: Math.floor(d.active * currentTimelineScale),
            deaths: Math.floor(d.deaths * currentTimelineScale),
            recovered: Math.floor(d.recovered * currentTimelineScale)
        }));
    }

    updateHotspots(filtered);
    updateGlobalStats(filtered);
}

function updateGlobalStats(data) {
    let tCases = 0, tActive = 0, tDeaths = 0, tRecovered = 0;
    data.forEach(d => {
        tCases += d.cases || 0;
        tActive += d.active || 0;
        tDeaths += d.deaths || 0;
        tRecovered += d.recovered || 0;
    });
    document.getElementById('global-cases').innerText = tCases.toLocaleString();
    document.getElementById('global-active').innerText = tActive.toLocaleString();
    document.getElementById('global-deaths').innerText = tDeaths.toLocaleString();
    document.getElementById('global-recovered').innerText = tRecovered.toLocaleString();
}

function getSeverityColor(sev) {
    switch (sev) {
        case 'low': return 0x00ff88;
        case 'moderate': return 0xffdd00;
        case 'high': return 0xff8800;
        case 'critical': return 0xff0044;
        default: return 0xffffff;
    }
}

function getVirusGeometry(disease, radius) {
    if (disease === 'COVID-19') {
        return new THREE.IcosahedronGeometry(radius, 1); // Bumpy sphere
    } else if (disease === 'Common Cold') {
        return new THREE.DodecahedronGeometry(radius, 0); // Geometric 12-sided
    } else {
        return new THREE.OctahedronGeometry(radius, 0); // Diamond shape
    }
}

function updateHotspots(data) {
    hotspotsGroup.clear(); // remove all children
    meshesDataMap.clear();

    data.forEach(item => {
        const color = getSeverityColor(item.severity);
        
        // Size based on cases using log scale
        const size = Math.max(0.2, Math.log10(item.active + 1) * 0.08);

        const geo = getVirusGeometry(item.disease, size);
        
        // Material with emission for glowing effect
        const material = new THREE.MeshPhongMaterial({
            color: color,
            emissive: color,
            emissiveIntensity: 0.8,
            transparent: true,
            opacity: 0.9,
            wireframe: item.severity === 'critical' ? true : false // Give critical ones an aggressive wireframe shell look
        });

        const mesh = new THREE.Mesh(geo, material);
        
        // Convert lat/lng to 3D coords, offset slightly above surface
        const pos = getPosFromLatLng(item.lat, item.lng, R + 0.6 + size/2);
        mesh.position.copy(pos);
        
        // Setup initial rotation randomly
        mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
        mesh.userData = { isVirus: true };
        
        hotspotsGroup.add(mesh);
        meshesDataMap.set(mesh.uuid, item);

        // Highlight critical areas by adding a second solid core inside the wireframe
        if (item.severity === 'critical') {
            const coreMat = new THREE.MeshPhongMaterial({
                color: 0xffffff, emissive: color, emissiveIntensity: 1, transparent: true, opacity: 0.5
            });
            const coreMesh = new THREE.Mesh(geo, coreMat);
            coreMesh.scale.set(0.7, 0.7, 0.7);
            mesh.add(coreMesh); // Add into the virus mesh so it spins with it
        }

        // Highlight critical areas with a glowing particle ring at the tip
        if (item.severity === 'critical') {
            const normal = pos.clone().normalize();
            const ringGeo = new THREE.RingGeometry(size * 1.5, size * 1.8, 16);
            const ringMat = new THREE.MeshBasicMaterial({
                color: color, transparent: true, opacity: 0.6, side: THREE.DoubleSide
            });
            const ring = new THREE.Mesh(ringGeo, ringMat);
            
            ring.position.copy(pos);
            ring.lookAt(normal.clone().multiplyScalar(100)); // Face outward
            
            ring.userData = { isRing: true };
            hotspotsGroup.add(ring);
        }
    });
}

function getPosFromLatLng(lat, lng, radius) {
    // Math to map Equirectangular projection onto Three.js SphereGeometry
    const phi = (90 - lat) * (Math.PI / 180);
    const theta = (lng + 180) * (Math.PI / 180); // +180 is the standard offset for Earth maps

    const x = -(radius * Math.sin(phi) * Math.cos(theta));
    const z = (radius * Math.sin(phi) * Math.sin(theta));
    const y = (radius * Math.cos(phi));
    
    return new THREE.Vector3(x, y, z);
}

// Interactions
window.addEventListener('click', onMouseClick);
window.addEventListener('resize', onWindowResize);

function onMouseClick(event) {
    // Only click if it's main canvas (not UI)
    if(event.target.tagName !== 'CANVAS') return;

    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);

    const intersects = raycaster.intersectObjects(hotspotsGroup.children);
    
    if (intersects.length > 0) {
        // Find first intersected that has data (ignore rings)
        let hit = intersects.find(i => meshesDataMap.has(i.object.uuid));
        if (hit) {
            const data = meshesDataMap.get(hit.object.uuid);
            showPopup(data);
            
            // Camera transition
            const targetPos = hit.object.position.clone().normalize().multiplyScalar(40);
            gsap.to(camera.position, {
                x: targetPos.x,
                y: targetPos.y,
                z: targetPos.z,
                duration: 1.5,
                ease: 'power2.inOut'
            });
            // Stop auto-rotation temporarily
            controls.autoRotate = false;
            setTimeout(() => { controls.autoRotate = true; }, 10000); // Resume after 10s
        }
    }
}

function showPopup(data) {
    popup.classList.remove('hidden');
    // slight delay for transition
    setTimeout(() => popup.classList.add('active'), 10);
    
    popupCountry.innerText = `${data.country} (${data.disease})`;
    popupSeverity.innerText = data.severity;
    popupSeverity.className = `severity-badge severity-${data.severity}`;
    
    popupCases.innerText = (data.cases || 0).toLocaleString();
    popupActive.innerText = (data.active || 0).toLocaleString();
    popupDeaths.innerText = (data.deaths || 0).toLocaleString();
    popupRecovered.innerText = (data.recovered || 0).toLocaleString();
    
    const d = new Date(data.updated);
    popupUpdated.innerText = d.toLocaleString();
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

// Animation Loop
controls.autoRotate = true;
controls.autoRotateSpeed = 0.5;

let sunAngle = 0;

function animate() {
    requestAnimationFrame(animate);
    controls.update();
    
    // Rotate clouds slightly faster
    clouds.rotation.y += 0.0005;

    // Simulate day/night sun moving slowly
    sunAngle -= 0.001;
    sunLight.position.x = Math.cos(sunAngle) * 50;
    sunLight.position.z = Math.sin(sunAngle) * 50;
    
    // Animate viruses and rings
    hotspotsGroup.children.forEach(child => {
        if (child.userData.isRing) {
            const scale = 1 + Math.sin(Date.now() * 0.003) * 0.2;
            child.scale.set(scale, scale, scale);
        }
        if (child.userData.isVirus) {
            // Spin the viruses aggressively
            child.rotation.x += 0.015;
            child.rotation.y += 0.02;
            child.rotation.z += 0.01;
            // Floating bob effect
            const offset = Math.sin(Date.now() * 0.002 + child.uuid.charCodeAt(0)) * 0.1;
            child.position.add(child.position.clone().normalize().multiplyScalar(offset * 0.02));
        }
    });

    renderer.render(scene, camera);
}
animate();
