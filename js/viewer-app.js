/**
 * viewer-app.js
 * Mode cadangan tanpa kamera (F11):
 * Render model .glb interaktif via Three.js (lazy-load + cache memori),
 * mendukung drag orbit 360°, zoom +/-, jeda/putar rotasi, dan reset kamera.
 */

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const { loadMateriConfig, getSavedIndex, getCompareState, getActiveModelSpec } = window.EduVapeConfig;
const { createMateriUIController } = window.EduVapeUI;

const stageEl = document.getElementById("viewerStage");
const loadingOverlay = document.getElementById("loadingOverlay");
const loadingText = document.getElementById("loadingText");
const viewerHint = document.getElementById("viewerHint");

const btnResetCamera = document.getElementById("btnResetCamera");
const btnToggleSpin = document.getElementById("btnToggleSpin");
const btnZoomIn = document.getElementById("btnZoomIn");
const btnZoomOut = document.getElementById("btnZoomOut");

let scene, camera, renderer, controls, modelRoot;
const gltfLoader = new GLTFLoader();
const modelCache = new Map();
let activeLoadToken = 0;

function initThreeScene() {
  scene = new THREE.Scene();

  const w = stageEl.clientWidth || window.innerWidth;
  const h = stageEl.clientHeight || window.innerHeight;
  camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 100);
  camera.position.set(0, 0.42, 3.25);

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  stageEl.appendChild(renderer.domElement);

  const hemi = new THREE.HemisphereLight(0xf5f3ee, 0x26312d, 1.35);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.45);
  keyLight.position.set(3, 4, 4);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xa7d7c5, 0.65);
  rimLight.position.set(-3, 2, -3);
  scene.add(rimLight);

  // Pedestal ring halus bernuansa museum/editorial
  const ringGeo = new THREE.RingGeometry(0.76, 0.795, 64);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x34a87a,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.35,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = -0.78;
  scene.add(ring);

  modelRoot = new THREE.Group();
  modelRoot.position.y = 0.26;
  scene.add(modelRoot);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.enablePan = false;
  controls.minDistance = 1.6;
  controls.maxDistance = 5.8;
  controls.target.set(0, 0.24, 0);
  controls.autoRotate = true;
  controls.autoRotateSpeed = 1.25;

  controls.addEventListener("start", () => {
    controls.autoRotate = false;
    syncSpinButton();
  });

  function syncSpinButton() {
    if (!btnToggleSpin) return;
    btnToggleSpin.setAttribute("aria-pressed", String(controls.autoRotate));
    btnToggleSpin.style.opacity = controls.autoRotate ? "1" : "0.6";
    btnToggleSpin.title = controls.autoRotate ? "Jeda rotasi otomatis" : "Aktifkan rotasi otomatis";
  }

  function stepZoom(factor) {
    const offset = camera.position.clone().sub(controls.target);
    const dist = THREE.MathUtils.clamp(offset.length() * factor, controls.minDistance, controls.maxDistance);
    offset.setLength(dist);
    camera.position.copy(controls.target).add(offset);
    controls.update();
  }

  if (btnResetCamera) {
    btnResetCamera.addEventListener("click", () => {
      camera.position.set(0, 0.42, 3.25);
      controls.target.set(0, 0.24, 0);
      controls.autoRotate = true;
      controls.update();
      syncSpinButton();
    });
  }

  if (btnToggleSpin) {
    btnToggleSpin.addEventListener("click", () => {
      controls.autoRotate = !controls.autoRotate;
      syncSpinButton();
    });
  }

  if (btnZoomIn) btnZoomIn.addEventListener("click", () => stepZoom(0.84));
  if (btnZoomOut) btnZoomOut.addEventListener("click", () => stepZoom(1.18));

  window.addEventListener("resize", () => {
    const nw = stageEl.clientWidth || window.innerWidth;
    const nh = stageEl.clientHeight || window.innerHeight;
    camera.aspect = nw / nh;
    camera.updateProjectionMatrix();
    renderer.setSize(nw, nh);
  });

  function animate() {
    requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
  }
  animate();
}

function centerAndFitObject(obj) {
  const box = new THREE.Box3().setFromObject(obj);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const scale = 1.48 / maxDim;

  obj.scale.setScalar(scale);
  obj.position.sub(center.multiplyScalar(scale));
}

async function loadModelForMateri(materi, compareState) {
  const spec = getActiveModelSpec(materi, compareState);
  if (!spec.file) return;

  const myToken = ++activeLoadToken;
  viewerHint.textContent = `Memuat model: ${spec.label}...`;

  try {
    let templateScene = modelCache.get(spec.file);
    if (!templateScene) {
      const gltf = await gltfLoader.loadAsync(`./${spec.file}`);
      templateScene = gltf.scene;
      modelCache.set(spec.file, templateScene);
    }

    if (myToken !== activeLoadToken) return;

    while (modelRoot.children.length > 0) {
      modelRoot.remove(modelRoot.children[0]);
    }

    const clone = templateScene.clone(true);
    centerAndFitObject(clone);
    modelRoot.add(clone);

    viewerHint.textContent = `${spec.label} · Geser layar untuk memutar 360°`;
  } catch (err) {
    console.error("Gagal memuat model GLB:", err);
    viewerHint.textContent = `Model 3D (${spec.file}) gagal dimuat. Materi teks, kuis, dan sumber tetap tersedia.`;
  }
}

async function boot() {
  try {
    const config = await loadMateriConfig();
    initThreeScene();

    const startIndex = getSavedIndex(config.materi.length);
    const startCompare = getCompareState();

    const ui = createMateriUIController({
      appConfig: config.app,
      materiList: config.materi,
      initialIndex: startIndex,
      initialCompare: startCompare,
      onMateriChange: (materi, _idx, compare) => loadModelForMateri(materi, compare),
      onCompareChange: (materi, _idx, compare) => loadModelForMateri(materi, compare),
    });

    await loadModelForMateri(ui.getCurrentMateri(), ui.getCompareState());
    loadingOverlay.classList.add("hidden");
  } catch (err) {
    loadingText.textContent = err.message || "Terjadi kendala saat menyiapkan mode 3D.";
    const spinner = loadingOverlay.querySelector(".spinner");
    if (spinner) spinner.classList.add("hidden");
  }
}

boot();
