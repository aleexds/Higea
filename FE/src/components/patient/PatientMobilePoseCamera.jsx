import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  FlipHorizontal2,
  RotateCcw,
  Sparkles,
  X,
  AlertCircle,
  SkipForward,
} from 'lucide-react';
import { FilesetResolver, PoseLandmarker, HandLandmarker } from '@mediapipe/tasks-vision';
import PhysioAnatomy3DCanvas from '../doctor/physio/PhysioAnatomy3DCanvas';

// Conexiones completas del esqueleto corporal (MediaPipe Pose)
const POSE_EDGES = [
  [11, 12],
  [11, 13], [13, 15],
  [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [27, 31],
  [24, 26], [26, 28], [28, 32],
];

// Conexiones completas de los 21 puntos de la mano y los 5 dedos (MediaPipe Hand)
const HAND_EDGES = [
  // Pulgar
  [0, 1], [1, 2], [2, 3], [3, 4],
  // Índice
  [0, 5], [5, 6], [6, 7], [7, 8],
  // Medio
  [0, 9], [9, 10], [10, 11], [11, 12],
  // Anular
  [0, 13], [13, 14], [14, 15], [15, 16],
  // Meñique
  [0, 17], [17, 18], [18, 19], [19, 20],
  // Arco palmar
  [5, 9], [9, 13], [13, 17],
];

const JOINTS = {
  forearm_pronosupination: {
    label: 'Pronosupinación de Antebrazo',
    usesHand: true,
    startTh: 48,
    peakTh: 112,
    minExcursion: 40,
    mode: 'hand_pronosupination',
    lm: { Derecho: [14, 16], Izquierdo: [13, 15] },
    cueStart: 'Muestra tu mano frente a la cámara y gira la palma de arriba hacia abajo.',
    cuePeak: 'Rotación detectada. Gira la palma suavemente de vuelta.',
  },
  wrist_flexion: {
    label: 'Flexo-extensión de Muñeca',
    usesHand: true,
    startTh: 14,
    peakTh: 32,
    minExcursion: 14,
    mode: 'hand_wrist_flexion',
    lm: { Derecho: [14, 16], Izquierdo: [13, 15] },
    cueStart: 'Muestra antebrazo y mano de perfil; flexiona y extiende la muñeca.',
    cuePeak: 'Buen ángulo de muñeca. Regresa lentamente al centro.',
  },
  hand_grip: {
    label: 'Movilidad de Mano y Dedos',
    usesHand: true,
    startTh: 45,
    peakTh: 112,
    minExcursion: 42,
    mode: 'hand_grip',
    lm: { Derecho: [16], Izquierdo: [15] },
    cueStart: 'Cierra el puño suavemente y abre por completo todos los dedos.',
    cuePeak: 'Extensión completa detectada. Cierra despacio sin dolor.',
  },
  elbow: {
    label: 'Flexo-extensión de Codo',
    usesHand: false,
    bilateral: true,
    startTh: 34,
    peakTh: 72,
    minExcursion: 28,
    mode: 'flexion',
    lm: { Derecho: [12, 14, 16], Izquierdo: [11, 13, 15] },
    cueStart: 'Flexiona el codo a tu ritmo sin dolor.',
    cuePeak: 'Buena flexión de codo. Extiende con control.',
  },
  shoulder: {
    label: 'Elevación / Abducción de Hombro',
    usesHand: false,
    bilateral: true,
    startTh: 32,
    peakTh: 68,
    minExcursion: 28,
    mode: 'shoulder_arm_vertical',
    lm: { Derecho: [12, 14], Izquierdo: [11, 13] },
    cueStart: 'Eleva el brazo hacia el lado o al frente hasta donde te resulte cómodo.',
    cuePeak: '¡Excelente elevación! Baja el brazo suavemente.',
  },
  cervical: {
    label: 'Movilidad Cervical',
    usesHand: false,
    startTh: 8,
    peakTh: 18,
    minExcursion: 8,
    mode: 'cervical_tilt',
    lm: { Derecho: [11, 12, 0], Izquierdo: [11, 12, 0] },
    cueStart: 'Inclina o gira suavemente la cabeza manteniendo los hombros relajados.',
    cuePeak: 'Buen rango cervical. Vuelve al centro con suavidad.',
  },
  knee: {
    label: 'Flexión de Rodilla',
    usesHand: false,
    bilateral: true,
    startTh: 26,
    peakTh: 62,
    minExcursion: 26,
    mode: 'flexion',
    lm: { Derecho: [24, 26, 28], Izquierdo: [23, 25, 27] },
    cueStart: 'Flexiona la rodilla suavemente sin dolor agudo.',
    cuePeak: 'Rango objetivo logrado. Regresa despacio.',
  },
  hip: {
    label: 'Flexión de Cadera',
    usesHand: false,
    bilateral: true,
    startTh: 24,
    peakTh: 55,
    minExcursion: 24,
    mode: 'flexion',
    lm: { Derecho: [12, 24, 26], Izquierdo: [11, 23, 25] },
    cueStart: 'Eleva la pierna manteniendo la espalda recta.',
    cuePeak: 'Buen control pélvico. Baja lentamente.',
  },
  ankle: {
    label: 'Dorsiflexión de Tobillo',
    usesHand: false,
    bilateral: true,
    startTh: 6,
    peakTh: 14,
    minExcursion: 6,
    mode: 'ankle_dorsi',
    lm: { Derecho: [26, 28, 32], Izquierdo: [25, 27, 31] },
    cueStart: 'Lleva la punta del pie hacia la tibia con suavidad.',
    cuePeak: 'Dorsiflexión lograda. Relaja despacio.',
  },
  lumbar: {
    label: 'Flexión Lumbar',
    usesHand: false,
    startTh: 12,
    peakTh: 28,
    minExcursion: 12,
    mode: 'vertical_trunk',
    lm: { Derecho: [24, 12], Izquierdo: [23, 11] },
    cueStart: 'Inclina el tronco suavemente activando el abdomen.',
    cuePeak: 'Rango alcanzado. Regresa vértebra por vértebra.',
  },
};

function inferJointKey(exercise) {
  const txt = `${exercise?.name || ''} ${exercise?.exercise_key || ''} ${exercise?.animation_key || ''} ${exercise?.target_joint || ''}`.toLowerCase();
  if (/prono|supin|rotaci[oó]n\s+de\s+antebrazo/.test(txt)) return 'forearm_pronosupination';
  if (/dedo|pu[nñ]o|agarre|prensi[oó]n|pinza|mano\s+abierta|pelota/.test(txt)) return 'hand_grip';
  if (/mu[nñ]eca|wrist|carpo|desviaci[oó]n\s+(?:radial|cubital)/.test(txt)) return 'wrist_flexion';
  if (/elbow|codo|b[ií]ceps|tr[ií]ceps/.test(txt)) return 'elbow';
  if (/cervical|cuello|neck/.test(txt)) return 'cervical';
  if (/shoulder|hombro|manguito|pendular|pared|escapul/.test(txt)) return 'shoulder';
  if (/knee|rodilla|cu[aá]driceps|sentadilla|extensi[oó]n\s+de\s+rodilla/.test(txt)) return 'knee';
  if (/hip|cadera|puente|gl[uú]teo/.test(txt)) return 'hip';
  if (/ankle|tobillo|gemelo|pantorrilla|pie/.test(txt)) return 'ankle';
  if (/lumbar|espalda|gato|tronco|columna/.test(txt)) return 'lumbar';
  return 'elbow';
}

function medianOf(arr) {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function angle3(a, b, c) {
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const dot = v1x * v2x + v1y * v2y;
  const mag = (Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y)) || 1;
  return (Math.acos(Math.max(-1, Math.min(1, dot / mag))) * 180) / Math.PI;
}

function measureSingleSidePose(pose, cfg, targetSide) {
  const ids = cfg.lm[targetSide] || cfg.lm.Derecho;
  const pts = ids.map((id) => pose[id]);
  if (pts.some((p) => !p || (p.visibility ?? 0) < 0.45)) return null;

  if (cfg.mode === 'shoulder_arm_vertical') {
    // Ángulo del brazo (hombro -> codo) contra la vertical hacia abajo (0, +1):
    // 0° = brazo relajado abajo, 90° = brazo horizontal, 170° = brazo arriba (funciona sentado o de cintura para arriba)
    const [sh, el] = pts;
    const vx = el.x - sh.x;
    const vy = el.y - sh.y;
    const mag = Math.hypot(vx, vy);
    if (mag < 0.04) return null;
    const cosDown = Math.max(-1, Math.min(1, vy / mag));
    return Math.round((Math.acos(cosDown) * 180) / Math.PI);
  }

  if (cfg.mode === 'cervical_tilt') {
    const [shL, shR, nose] = pts;
    const midX = (shL.x + shR.x) / 2;
    const midY = (shL.y + shR.y) / 2;
    const vx = nose.x - midX;
    const vy = midY - nose.y;
    const mag = Math.hypot(vx, vy) || 1;
    const sinTilt = Math.min(1, Math.abs(vx) / mag);
    return Math.round((Math.asin(sinTilt) * 180) / Math.PI);
  }

  if (cfg.mode === 'vertical_trunk') {
    const [a, b] = pts;
    const vx = b.x - a.x;
    const vy = b.y - a.y;
    const mag = Math.hypot(vx, vy) || 1;
    const cos = Math.max(-1, Math.min(1, (-vy) / mag));
    return Math.round((Math.acos(cos) * 180) / Math.PI);
  }

  const [a, b, c] = pts;
  const deg = angle3(a, b, c);
  if (cfg.mode === 'flexion') return Math.max(0, Math.round(180 - deg));
  if (cfg.mode === 'ankle_dorsi') return Math.max(0, Math.round(110 - deg));
  return Math.max(0, Math.round(deg));
}

/**
 * Calcula el ángulo biomecánico exacto usando PoseLandmarker y/o HandLandmarker (21 puntos).
 * En extremidades bilaterales (hombro, codo, rodilla, cadera, tobillo) evalúa ambos lados para
 * evitar fallos por espejo de cámara frontal y adaptarse a adultos mayores o rangos reducidos.
 */
function measureExerciseAngle(pose, hand, cfg, side) {
  if (cfg.mode === 'hand_pronosupination') {
    if (!hand || hand.length < 21) return null;
    const idxMcp = hand[5];
    const pnkMcp = hand[17];
    const palmSpan = Math.hypot(pnkMcp.x - idxMcp.x, pnkMcp.y - idxMcp.y);
    if (palmSpan < 0.03) return null;
    const ratio = Math.max(-1, Math.min(1, (pnkMcp.x - idxMcp.x) / palmSpan));
    return Math.round(((ratio + 1) / 2) * 180);
  }

  if (cfg.mode === 'hand_grip') {
    if (!hand || hand.length < 21) return null;
    const wrist = hand[0];
    const midMcp = hand[9];
    const palmLen = Math.hypot(midMcp.x - wrist.x, midMcp.y - wrist.y);
    if (palmLen < 0.035) return null;
    const tips = [8, 12, 16, 20];
    const avgTipDist =
      tips.reduce((acc, idx) => acc + Math.hypot(hand[idx].x - wrist.x, hand[idx].y - wrist.y), 0) / tips.length;
    const openness = Math.max(0, Math.min(1, (avgTipDist / palmLen - 0.85) / 1.05));
    return Math.round(openness * 180);
  }

  if (cfg.mode === 'hand_wrist_flexion') {
    if (!hand || hand.length < 21) return null;
    const wrist = hand[0];
    const midMcp = hand[9];
    const elbowIdx = side === 'Izquierdo' ? 13 : 14;
    const poseElbow = pose?.[elbowIdx];
    if (poseElbow && (poseElbow.visibility ?? 0) >= 0.45) {
      const deg = angle3(poseElbow, wrist, midMcp);
      return Math.max(0, Math.round(180 - deg));
    }
    const vx = midMcp.x - wrist.x;
    const vy = midMcp.y - wrist.y;
    const mag = Math.hypot(vx, vy) || 1;
    const sinPitch = Math.min(1, Math.abs(vy) / mag);
    return Math.round((Math.asin(sinPitch) * 180) / Math.PI);
  }

  if (!pose) return null;

  if (cfg.bilateral) {
    const degR = measureSingleSidePose(pose, cfg, 'Derecho');
    const degL = measureSingleSidePose(pose, cfg, 'Izquierdo');
    if (degR === null && degL === null) return null;
    if (degR === null) return degL;
    if (degL === null) return degR;
    return Math.max(degR, degL);
  }

  return measureSingleSidePose(pose, cfg, side);
}

export default function PatientMobilePoseCamera({
  exercise,
  defaultSide = 'Derecho',
  hasNextExercise = false,
  onCompleteExercise,
  onNextExercise,
  onClose,
}) {
  const jointKey = useMemo(() => inferJointKey(exercise), [exercise]);
  const jointCfg = JOINTS[jointKey] || JOINTS.elbow;
  const side = /izquierd/i.test(exercise?.side || defaultSide || '') ? 'Izquierdo' : 'Derecho';
  const targetReps = Math.max(3, Number(exercise?.reps) || 10);
  const targetSets = Math.max(1, Number(exercise?.sets) || 3);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const poseLandmarkerRef = useRef(null);
  const handLandmarkerRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(0);

  // Estado anti-ruido y anti-falsos positivos
  const phaseRef = useRef('down');
  const angleWindowRef = useRef([]);
  const smoothAngleRef = useRef(0);
  const holdFramesRef = useRef(0);
  const minCycleAngleRef = useRef(999);
  const maxCycleAngleRef = useRef(0);
  const lastRepMsRef = useRef(0);
  const transitionLockRef = useRef(false);
  const transitionTimerRef = useRef(null);

  const liveCfgRef = useRef({ jointCfg, side, targetReps, targetSets, hasNextExercise });
  liveCfgRef.current = { jointCfg, side, targetReps, targetSets, hasNextExercise };

  const callbacksRef = useRef({ onCompleteExercise, onNextExercise });
  callbacksRef.current = { onCompleteExercise, onNextExercise };

  const [facingMode, setFacingMode] = useState('user');
  const [cameraActive, setCameraActive] = useState(false);
  const [initializing, setInitializing] = useState(false);
  const [error, setError] = useState(null);
  const [liveAngle, setLiveAngle] = useState(0);
  const [peakAngle, setPeakAngle] = useState(0);
  const [trackingLost, setTrackingLost] = useState(false);
  const [currentSet, setCurrentSet] = useState(1);
  const [reps, setReps] = useState(0);
  const [cue, setCue] = useState(jointCfg.cueStart);
  const [transitionBanner, setTransitionBanner] = useState(null);
  const [routineFinished, setRoutineFinished] = useState(false);

  const repsRef = useRef(0);
  const setRef = useRef(1);

  // Reiniciar estado biomecánico limpiamente cuando cambia el ejercicio activo (sin apagar la cámara)
  useEffect(() => {
    if (transitionTimerRef.current) clearInterval(transitionTimerRef.current);
    transitionLockRef.current = false;
    phaseRef.current = 'down';
    angleWindowRef.current = [];
    smoothAngleRef.current = 0;
    holdFramesRef.current = 0;
    minCycleAngleRef.current = 999;
    maxCycleAngleRef.current = 0;
    lastRepMsRef.current = 0;
    repsRef.current = 0;
    setRef.current = 1;
    setReps(0);
    setCurrentSet(1);
    setPeakAngle(0);
    setLiveAngle(0);
    setTrackingLost(false);
    setTransitionBanner(null);
    setRoutineFinished(false);
    setCue(jointCfg.cueStart);
  }, [exercise?.id, exercise?.name, jointCfg.cueStart]);

  const stopCamera = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    if (transitionTimerRef.current) clearInterval(transitionTimerRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
      poseLandmarkerRef.current?.close?.();
      handLandmarkerRef.current?.close?.();
      poseLandmarkerRef.current = null;
      handLandmarkerRef.current = null;
    };
  }, [stopCamera]);

  const triggerRepCompleted = useCallback(() => {
    if (transitionLockRef.current) return;
    const { targetReps: tReps, targetSets: tSets, hasNextExercise: hasNext, jointCfg: cfg } = liveCfgRef.current;
    const nextRep = repsRef.current + 1;
    repsRef.current = nextRep;
    setReps(nextRep);

    if (nextRep < tReps) {
      setCue(`¡Repetición ${nextRep}/${tReps} detectada! Continúa con la siguiente.`);
      return;
    }

    transitionLockRef.current = true;
    const curSet = setRef.current;

    if (curSet < tSets) {
      let countdown = 3;
      setTransitionBanner(`¡Serie ${curSet}/${tSets} lista! Siguiente serie en ${countdown}s...`);
      transitionTimerRef.current = setInterval(() => {
        countdown -= 1;
        if (countdown > 0) {
          setTransitionBanner(`¡Serie ${curSet}/${tSets} lista! Siguiente serie en ${countdown}s...`);
        } else {
          clearInterval(transitionTimerRef.current);
          transitionTimerRef.current = null;
          setRef.current = curSet + 1;
          repsRef.current = 0;
          phaseRef.current = 'down';
          holdFramesRef.current = 0;
          minCycleAngleRef.current = 999;
          maxCycleAngleRef.current = 0;
          setCurrentSet(curSet + 1);
          setReps(0);
          setTransitionBanner(null);
          setCue(cfg.cueStart);
          transitionLockRef.current = false;
        }
      }, 1000);
      return;
    }

    callbacksRef.current.onCompleteExercise?.();

    if (hasNext && callbacksRef.current.onNextExercise) {
      let countdown = 3;
      setTransitionBanner(`¡Ejercicio completado! Siguiente ejercicio en ${countdown}s...`);
      transitionTimerRef.current = setInterval(() => {
        countdown -= 1;
        if (countdown > 0) {
          setTransitionBanner(`¡Ejercicio completado! Siguiente ejercicio en ${countdown}s...`);
        } else {
          clearInterval(transitionTimerRef.current);
          transitionTimerRef.current = null;
          setTransitionBanner(null);
          callbacksRef.current.onNextExercise?.();
        }
      }, 1000);
    } else {
      setRoutineFinished(true);
      setTransitionBanner(null);
      setCue('¡Rutina del día completada al 100%!');
    }
  }, []);

  const startCamera = useCallback(
    async (nextFacing = facingMode) => {
      stopCamera();
      setInitializing(true);
      setError(null);
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Tu navegador no permite acceso a la cámara.');
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: nextFacing, width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
        streamRef.current = stream;

        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
        );

        // Cargar ambos modelos en paralelo: Cuerpo completo (Pose) + Manos y dedos 21 puntos (Hand)
        const [poseLm, handLm] = await Promise.all([
          poseLandmarkerRef.current ||
            PoseLandmarker.createFromOptions(vision, {
              baseOptions: {
                modelAssetPath:
                  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
                delegate: 'GPU',
              },
              runningMode: 'VIDEO',
              numPoses: 1,
            }),
          handLandmarkerRef.current ||
            HandLandmarker.createFromOptions(vision, {
              baseOptions: {
                modelAssetPath:
                  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
                delegate: 'GPU',
              },
              runningMode: 'VIDEO',
              numHands: 2,
            }),
        ]);
        poseLandmarkerRef.current = poseLm;
        handLandmarkerRef.current = handLm;

        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
        }
        setCameraActive(true);

        let lastTs = -1;
        const loop = () => {
          rafRef.current = requestAnimationFrame(loop);
          const v = videoRef.current;
          const c = canvasRef.current;
          const pLm = poseLandmarkerRef.current;
          const hLm = handLandmarkerRef.current;
          if (!v || !c || !pLm || v.readyState < 2) return;

          if (c.width !== v.videoWidth || c.height !== v.videoHeight) {
            c.width = v.videoWidth || 640;
            c.height = v.videoHeight || 480;
          }
          const ctx = c.getContext('2d');
          ctx.clearRect(0, 0, c.width, c.height);

          const nowMs = Math.round(performance.now());
          if (nowMs <= lastTs) return;
          lastTs = nowMs;

          const poseRes = pLm.detectForVideo(v, nowMs);
          const pose = poseRes?.landmarks?.[0] || null;
          const handRes = hLm ? hLm.detectForVideo(v, nowMs) : null;
          const hands = handRes?.landmarks || [];

          const { jointCfg: cfg, side: curSide } = liveCfgRef.current;

          // 1. Dibujar esqueleto corporal
          if (pose) {
            ctx.strokeStyle = 'rgba(94, 234, 212, 0.78)';
            ctx.lineWidth = 2.8;
            POSE_EDGES.forEach(([i, j]) => {
              const p1 = pose[i];
              const p2 = pose[j];
              if (!p1 || !p2 || (p1.visibility ?? 0) < 0.45 || (p2.visibility ?? 0) < 0.45) return;
              ctx.beginPath();
              ctx.moveTo(p1.x * c.width, p1.y * c.height);
              ctx.lineTo(p2.x * c.width, p2.y * c.height);
              ctx.stroke();
            });

            // Resaltar articulaciones objetivo del cuerpo (ambos lados si es bilateral)
            const targetIds = cfg.bilateral
              ? Array.from(new Set([...(cfg.lm.Derecho || []), ...(cfg.lm.Izquierdo || [])]))
              : cfg.lm[curSide] || [];
            targetIds.forEach((idx) => {
              const pt = pose[idx];
              if (!pt || (pt.visibility ?? 0) < 0.42) return;
              ctx.beginPath();
              ctx.arc(pt.x * c.width, pt.y * c.height, 6, 0, Math.PI * 2);
              ctx.fillStyle = '#14B8A6';
              ctx.fill();
              ctx.lineWidth = 2;
              ctx.strokeStyle = '#FFFFFF';
              ctx.stroke();
            });
          }

          // 2. Dibujar esqueleto articulado completo de TODOS los dedos de la mano (21 puntos por mano)
          hands.forEach((hPts) => {
            ctx.strokeStyle = '#38BDF8';
            ctx.lineWidth = 2.2;
            HAND_EDGES.forEach(([i, j]) => {
              const p1 = hPts[i];
              const p2 = hPts[j];
              if (!p1 || !p2) return;
              ctx.beginPath();
              ctx.moveTo(p1.x * c.width, p1.y * c.height);
              ctx.lineTo(p2.x * c.width, p2.y * c.height);
              ctx.stroke();
            });
            hPts.forEach((pt, idx) => {
              ctx.beginPath();
              const isTip = idx === 4 || idx === 8 || idx === 12 || idx === 16 || idx === 20;
              ctx.arc(pt.x * c.width, pt.y * c.height, isTip ? 4.2 : 3.0, 0, Math.PI * 2);
              ctx.fillStyle = isTip ? '#5EEAD4' : '#FFFFFF';
              ctx.fill();
            });
          });

          if (transitionLockRef.current) return;

          // Seleccionar la mano más cercana a la muñeca objetivo (si existe pose) o la primera mano visible
          let activeHand = hands[0] || null;
          if (hands.length > 1 && pose) {
            const wristIdx = curSide === 'Izquierdo' ? 15 : 16;
            const pw = pose[wristIdx];
            if (pw) {
              activeHand = hands.reduce((best, h) => {
                const dBest = Math.hypot(best[0].x - pw.x, best[0].y - pw.y);
                const dCur = Math.hypot(h[0].x - pw.x, h[0].y - pw.y);
                return dCur < dBest ? h : best;
              });
            }
          }

          // 3. Medición biomecánica con gating estricto de visibilidad (cero falsos positivos)
          const rawDeg = measureExerciseAngle(pose, activeHand, cfg, curSide);
          if (rawDeg === null) {
            setTrackingLost(true);
            holdFramesRef.current = 0;
            return;
          }
          setTrackingLost(false);

          // Filtro de mediana de 5 frames + EMA adaptativo para eliminar jitter
          angleWindowRef.current.push(rawDeg);
          if (angleWindowRef.current.length > 5) angleWindowRef.current.shift();
          const med = medianOf(angleWindowRef.current);
          const smooth = smoothAngleRef.current === 0 ? med : Math.round(smoothAngleRef.current * 0.65 + med * 0.35);
          smoothAngleRef.current = smooth;
          setLiveAngle(smooth);
          setPeakAngle((prev) => (smooth > prev ? smooth : prev));

          // Rastrear excursión real del ciclo actual
          if (smooth < minCycleAngleRef.current) minCycleAngleRef.current = smooth;
          if (smooth > maxCycleAngleRef.current) maxCycleAngleRef.current = smooth;

          // Máquina de estados con histéresis + 2 frames sostenidos + excursión terapéutica + cooldown 750ms
          if (phaseRef.current === 'down') {
            if (smooth >= cfg.peakTh) {
              holdFramesRef.current += 1;
              if (holdFramesRef.current >= 2) {
                phaseRef.current = 'up';
                holdFramesRef.current = 0;
                setCue(cfg.cuePeak);
              }
            } else {
              holdFramesRef.current = 0;
            }
          } else if (phaseRef.current === 'up') {
            if (smooth <= cfg.startTh) {
              holdFramesRef.current += 1;
              const excursion = maxCycleAngleRef.current - minCycleAngleRef.current;
              const elapsedSinceLastRep = nowMs - lastRepMsRef.current;
              if (holdFramesRef.current >= 2 && excursion >= cfg.minExcursion && elapsedSinceLastRep >= 750) {
                phaseRef.current = 'down';
                holdFramesRef.current = 0;
                minCycleAngleRef.current = smooth;
                maxCycleAngleRef.current = smooth;
                lastRepMsRef.current = nowMs;
                triggerRepCompleted();
              }
            } else {
              holdFramesRef.current = 0;
            }
          }
        };
        loop();
      } catch (err) {
        setError(err?.message || 'No se pudo iniciar la cámara IA.');
        stopCamera();
      } finally {
        setInitializing(false);
      }
    },
    [facingMode, stopCamera, triggerRepCompleted]
  );

  const handleFlipCamera = () => {
    const next = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(next);
    if (cameraActive) startCamera(next);
  };

  const handleReset = () => {
    if (transitionTimerRef.current) clearInterval(transitionTimerRef.current);
    transitionLockRef.current = false;
    repsRef.current = 0;
    setRef.current = 1;
    phaseRef.current = 'down';
    angleWindowRef.current = [];
    holdFramesRef.current = 0;
    minCycleAngleRef.current = 999;
    maxCycleAngleRef.current = 0;
    lastRepMsRef.current = 0;
    setReps(0);
    setCurrentSet(1);
    setPeakAngle(0);
    setLiveAngle(0);
    setTransitionBanner(null);
    setRoutineFinished(false);
    setCue(jointCfg.cueStart);
  };

  const repPct = Math.min(100, Math.round((reps / targetReps) * 100));

  return (
    <div
      data-no-tab-swipe="true"
      style={{
        backgroundColor: '#FFFFFF',
        borderRadius: '20px',
        padding: '0.9rem',
        border: '1.5px solid rgba(13, 148, 136, 0.3)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.7rem',
      }}
    >
      {/* Cabecera */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
        <div style={{ minWidth: 0 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.67rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            <Sparkles size={12} /> Cámara IA · {jointCfg.label} ({side})
          </span>
          <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {exercise?.name || 'Ejercicio guiado'}
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            stopCamera();
            onClose?.();
          }}
          aria-label="Cerrar cámara IA"
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '10px',
            border: '1px solid rgba(15, 23, 42, 0.08)',
            backgroundColor: '#F8FAFC',
            color: '#475569',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            cursor: 'pointer',
          }}
        >
          <X size={15} />
        </button>
      </div>

      {/* Visor de cámara + esqueleto corporal y de dedos 21 puntos + Guía 3D PiP */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '320px',
          borderRadius: '16px',
          overflow: 'hidden',
          backgroundColor: '#061922',
        }}
      >
        <video
          ref={videoRef}
          playsInline
          muted
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            transform: facingMode === 'user' ? 'scaleX(-1)' : 'none',
            display: cameraActive ? 'block' : 'none',
          }}
        />
        <canvas
          ref={canvasRef}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            transform: facingMode === 'user' ? 'scaleX(-1)' : 'none',
            pointerEvents: 'none',
          }}
        />

        {!cameraActive && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.68rem',
              padding: '1.35rem',
              textAlign: 'center',
              color: '#CCFBF1',
            }}
          >
            <Camera size={32} color="#5EEAD4" />
            <div style={{ fontSize: '0.82rem', fontWeight: 600, lineHeight: 1.45, maxWidth: '250px' }}>
              Activa tu cámara para rastrear cuerpo y dedos en vivo, contar repeticiones exactas y avanzar automáticamente.
            </div>
            <button
              type="button"
              disabled={initializing}
              onClick={() => startCamera(facingMode)}
              className="btn-primary"
              style={{ padding: '0.54rem 1.08rem', fontSize: '0.78rem', borderRadius: '12px' }}
            >
              <Camera size={14} /> {initializing ? 'Cargando IA corporal + mano...' : 'Activar cámara IA'}
            </button>
          </div>
        )}

        {cameraActive && (
          <>
            <div
              className="higea-tabular"
              style={{
                position: 'absolute',
                top: '10px',
                left: '10px',
                padding: '0.26rem 0.6rem',
                borderRadius: '999px',
                backgroundColor: trackingLost ? 'rgba(217, 119, 6, 0.88)' : 'rgba(6, 25, 34, 0.78)',
                color: trackingLost ? '#FFFFFF' : '#5EEAD4',
                fontSize: '0.71rem',
                fontWeight: 700,
              }}
            >
              {trackingLost ? 'Enfoca la articulación' : `${liveAngle}° · Máx ${peakAngle}°`}
            </div>
            <div
              className="higea-tabular"
              style={{
                position: 'absolute',
                top: '10px',
                right: '10px',
                padding: '0.26rem 0.62rem',
                borderRadius: '999px',
                backgroundColor: '#0D9488',
                color: '#FFFFFF',
                fontSize: '0.72rem',
                fontWeight: 700,
              }}
            >
              Serie {currentSet}/{targetSets} · {reps}/{targetReps}
            </div>
          </>
        )}

        {transitionBanner && (
          <div
            style={{
              position: 'absolute',
              left: '10px',
              right: '128px',
              bottom: '12px',
              zIndex: 6,
              padding: '0.52rem 0.72rem',
              borderRadius: '12px',
              backgroundColor: 'rgba(13, 148, 136, 0.94)',
              color: '#FFFFFF',
              fontSize: '0.74rem',
              fontWeight: 700,
              boxShadow: '0 10px 24px -8px rgba(0, 0, 0, 0.5)',
            }}
          >
            {transitionBanner}
          </div>
        )}

        {cameraActive && (
          <div
            style={{
              position: 'absolute',
              right: '10px',
              bottom: '10px',
              width: '112px',
              height: '146px',
              borderRadius: '14px',
              overflow: 'hidden',
              border: '1.5px solid rgba(94, 234, 212, 0.55)',
              boxShadow: '0 14px 28px -10px rgba(0, 0, 0, 0.65)',
              backgroundColor: '#061922',
              zIndex: 5,
            }}
          >
            <PhysioAnatomy3DCanvas
              mode="exercise"
              exerciseKey={exercise?.animation_key || exercise?.exercise_key || 'shoulder_flexion'}
              exerciseSide={side === 'Izquierdo' ? 'left' : 'right'}
              exerciseMotionSpec={exercise?.motion_spec || null}
              height={146}
              compact
              hideControls
            />
            <div
              style={{
                position: 'absolute',
                top: '5px',
                left: '6px',
                padding: '0.1rem 0.36rem',
                borderRadius: '999px',
                backgroundColor: 'rgba(6, 25, 34, 0.78)',
                color: '#5EEAD4',
                fontSize: '0.56rem',
                fontWeight: 700,
                letterSpacing: '0.05em',
                textTransform: 'uppercase',
                pointerEvents: 'none',
              }}
            >
              Guía 3D
            </div>
          </div>
        )}
      </div>

      {error && (
        <div style={{ padding: '0.55rem 0.72rem', borderRadius: '10px', backgroundColor: '#FEF2F2', color: '#B91C1C', fontSize: '0.74rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          <AlertCircle size={14} /> {error}
        </div>
      )}

      {/* Progreso + guía en vivo */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
        <div style={{ height: '6px', borderRadius: '999px', backgroundColor: '#F1F5F9', overflow: 'hidden' }}>
          <div style={{ width: `${repPct}%`, height: '100%', borderRadius: '999px', background: 'linear-gradient(90deg, #0D9488 0%, #14B8A6 100%)', transition: 'width 0.25s ease' }} />
        </div>
        <div style={{ fontSize: '0.74rem', color: routineFinished ? '#0F766E' : '#475569', fontWeight: routineFinished ? 700 : 500, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          {routineFinished ? (
            <>
              <CheckCircle2 size={14} color="#0D9488" /> {cue}
            </>
          ) : (
            cue
          )}
        </div>
      </div>

      {/* Controles de cámara */}
      {cameraActive && (
        <div style={{ display: 'flex', gap: '0.42rem' }}>
          <button
            type="button"
            onClick={handleFlipCamera}
            className="btn-ghost-light"
            style={{ flex: 1, padding: '0.44rem', fontSize: '0.73rem', borderRadius: '10px' }}
          >
            <FlipHorizontal2 size={13} /> Voltear
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="btn-ghost-light"
            style={{ flex: 1, padding: '0.44rem', fontSize: '0.73rem', borderRadius: '10px' }}
          >
            <RotateCcw size={13} /> Reiniciar
          </button>
          {hasNextExercise && onNextExercise && (
            <button
              type="button"
              onClick={onNextExercise}
              className="btn-ghost-light"
              style={{ flex: 1, padding: '0.44rem', fontSize: '0.73rem', borderRadius: '10px', color: '#0F766E', borderColor: 'rgba(13,148,136,0.32)' }}
            >
              <SkipForward size={13} /> Siguiente
            </button>
          )}
          <button
            type="button"
            onClick={stopCamera}
            aria-label="Detener cámara"
            style={{
              border: '1px solid rgba(239,68,68,0.28)',
              backgroundColor: '#FEF2F2',
              color: '#B91C1C',
              borderRadius: '10px',
              padding: '0.44rem 0.62rem',
              fontSize: '0.73rem',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <CameraOff size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
