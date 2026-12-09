import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  RotateCcw,
  Save,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Activity,
  FlipHorizontal2,
  Play,
  Square,
  Sparkles,
  Target,
  Award,
  ChevronLeft,
  ChevronRight,
  Compass,
  Dumbbell,
  TrendingUp,
} from 'lucide-react';
import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import PhysioAnatomy3DCanvas from './PhysioAnatomy3DCanvas';

// Definición biomecánica de articulaciones compatibles con MediaPipe Pose (33 puntos)
const TRACKABLE_JOINTS = [
  {
    id: 'shoulder',
    label: 'Hombro (Elevación / Abducción)',
    normalTarget: 170,
    repStartThreshold: 30,
    repPeakThreshold: 115,
    maxSafeAngle: 180,
    measureMode: 'interior',
    landmarks: { Derecho: [24, 12, 14], Izquierdo: [23, 11, 13] },
    cueStart: 'Baja el brazo junto al tronco y elévalo lentamente sin encoger el hombro.',
    cueMid: 'Buen control escapular, continúa elevando hasta tu rango sin dolor.',
    cuePeak: 'Rango objetivo alcanzado. Sostén 2 segundos y desciende con control.',
  },
  {
    id: 'elbow',
    label: 'Codo (Flexión)',
    normalTarget: 140,
    repStartThreshold: 25,
    repPeakThreshold: 95,
    maxSafeAngle: 155,
    measureMode: 'flexion',
    landmarks: { Derecho: [12, 14, 16], Izquierdo: [11, 13, 15] },
    cueStart: 'Extiende el codo con suavidad y comienza la flexión controlada.',
    cueMid: 'Mantén el hombro estable; sigue flexionando el antebrazo.',
    cuePeak: 'Flexión óptima lograda. Desciende lentamente hasta extensión cómoda.',
  },
  {
    id: 'knee',
    label: 'Rodilla (Flexión)',
    normalTarget: 135,
    repStartThreshold: 20,
    repPeakThreshold: 85,
    maxSafeAngle: 150,
    measureMode: 'flexion',
    landmarks: { Derecho: [24, 26, 28], Izquierdo: [23, 25, 27] },
    cueStart: 'Colócate de perfil frente a la cámara e inicia la flexión de rodilla.',
    cueMid: 'Excelente alineación. Continúa doblando la rodilla sin dolor agudo.',
    cuePeak: 'Buen rango de flexión alcanzado. Regresa suavemente a la posición inicial.',
  },
  {
    id: 'hip',
    label: 'Cadera (Flexión)',
    normalTarget: 120,
    repStartThreshold: 20,
    repPeakThreshold: 75,
    maxSafeAngle: 135,
    measureMode: 'flexion',
    landmarks: { Derecho: [12, 24, 26], Izquierdo: [11, 23, 25] },
    cueStart: 'Mantén el tronco erguido y eleva la rodilla hacia adelante.',
    cueMid: 'Evita inclinar la espalda hacia atrás; sigue elevando con control.',
    cuePeak: 'Flexión de cadera alcanzada. Baja la pierna despacio.',
  },
  {
    id: 'ankle',
    label: 'Tobillo (Dorsiflexión)',
    normalTarget: 20,
    repStartThreshold: 5,
    repPeakThreshold: 14,
    maxSafeAngle: 35,
    measureMode: 'ankle_dorsi',
    landmarks: { Derecho: [26, 28, 32], Izquierdo: [25, 27, 31] },
    cueStart: 'Enfoca pierna y pie de perfil; lleva la punta del pie hacia la tibia.',
    cueMid: 'Mantén el talón estable y continúa la dorsiflexión.',
    cuePeak: 'Dorsiflexión óptima alcanzada. Relaja suavemente a posición neutra.',
  },
  {
    id: 'lumbar',
    label: 'Columna Lumbar (Flexión)',
    normalTarget: 60,
    repStartThreshold: 12,
    repPeakThreshold: 40,
    maxSafeAngle: 80,
    measureMode: 'vertical_trunk',
    landmarks: { Derecho: [24, 12], Izquierdo: [23, 11] },
    cueStart: 'Colócate de perfil con espalda recta e inclina el tronco suavemente.',
    cueMid: 'Mantén control abdominal durante la flexión lumbar.',
    cuePeak: 'Rango lumbar alcanzado. Regresa vértebra por vértebra a vertical.',
  },
];

const SKELETON_CONNECTIONS = [
  [11, 12],
  [11, 13], [13, 15],
  [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [27, 31],
  [24, 26], [26, 28], [28, 32],
];

function inferJointFromExercise(ex) {
  const txt = `${ex?.exercise_key || ''} ${ex?.name || ''} ${ex?.target_joint || ''}`.toLowerCase();
  if (/shoulder|hombro|manguito|pendular|pared|escapul/.test(txt)) return 'shoulder';
  if (/elbow|codo|b[ií]ceps|antebrazo|mu[nñ]eca|wrist/.test(txt)) return 'elbow';
  if (/ankle|tobillo|gemelo|pantorrilla|dorsiflex/.test(txt)) return 'ankle';
  if (/lumbar|espalda|tronco|puente|bridge|gl[uú]teo|core/.test(txt)) return 'lumbar';
  if (/hip|cadera|abducci[oó]n/.test(txt)) return 'hip';
  return 'knee';
}

function inferSideFromExercise(ex, fallbackSide = 'Derecho') {
  const s = `${ex?.side || ex?.motion_spec?.side || ''}`.toLowerCase();
  if (s === 'left' || /izquierd/.test(s)) return 'Izquierdo';
  if (s === 'right' || /derech/.test(s)) return 'Derecho';
  return fallbackSide === 'Izquierdo' ? 'Izquierdo' : 'Derecho';
}

function computeInteriorAngleDeg(a, b, c) {
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const mag1 = Math.hypot(v1x, v1y);
  const mag2 = Math.hypot(v2x, v2y);
  if (mag1 < 1e-4 || mag2 < 1e-4) return 0;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (mag1 * mag2)));
  return (Math.acos(cos) * 180) / Math.PI;
}

function computeJointAngle(landmarks, jointCfg, side) {
  const ids = jointCfg.landmarks[side] || jointCfg.landmarks.Derecho;
  if (jointCfg.measureMode === 'vertical_trunk') {
    const hip = landmarks[ids[0]];
    const shoulder = landmarks[ids[1]];
    if (!hip || !shoulder) return null;
    if ((hip.visibility ?? 1) < 0.35 || (shoulder.visibility ?? 1) < 0.35) return null;
    const dx = shoulder.x - hip.x;
    const dy = hip.y - shoulder.y;
    const angleFromVertical = (Math.atan2(Math.abs(dx), Math.max(0.001, dy)) * 180) / Math.PI;
    return {
      angle: Math.max(0, Math.min(100, angleFromVertical)),
      points: [{ x: hip.x, y: hip.y - 0.2 }, hip, shoulder],
      vertex: hip,
    };
  }

  const a = landmarks[ids[0]];
  const b = landmarks[ids[1]];
  const c = landmarks[ids[2]];
  if (!a || !b || !c) return null;
  if ((a.visibility ?? 1) < 0.35 || (b.visibility ?? 1) < 0.35 || (c.visibility ?? 1) < 0.35) {
    return null;
  }

  const interior = computeInteriorAngleDeg(a, b, c);
  let clinicalAngle = interior;
  if (jointCfg.measureMode === 'flexion') {
    clinicalAngle = Math.max(0, 180 - interior);
  } else if (jointCfg.measureMode === 'ankle_dorsi') {
    clinicalAngle = Math.max(0, 105 - interior);
  }

  return {
    angle: Math.max(0, Math.min(180, clinicalAngle)),
    points: [a, b, c],
    vertex: b,
  };
}

function buildSimulatedLandmarks(tSec, jointId, side) {
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.98 }));
  const wave = 0.5 - 0.5 * Math.cos(tSec * 2.1);
  const isRight = side === 'Derecho';

  lm[0] = { x: 0.5, y: 0.16, z: 0, visibility: 0.99 };
  lm[11] = { x: 0.58, y: 0.28, z: 0, visibility: 0.99 };
  lm[12] = { x: 0.42, y: 0.28, z: 0, visibility: 0.99 };
  lm[23] = { x: 0.55, y: 0.54, z: 0, visibility: 0.99 };
  lm[24] = { x: 0.45, y: 0.54, z: 0, visibility: 0.99 };

  lm[13] = { x: 0.62, y: 0.41, z: 0, visibility: 0.98 };
  lm[15] = { x: 0.64, y: 0.53, z: 0, visibility: 0.98 };
  lm[14] = { x: 0.38, y: 0.41, z: 0, visibility: 0.98 };
  lm[16] = { x: 0.36, y: 0.53, z: 0, visibility: 0.98 };

  lm[25] = { x: 0.55, y: 0.72, z: 0, visibility: 0.98 };
  lm[27] = { x: 0.55, y: 0.89, z: 0, visibility: 0.98 };
  lm[31] = { x: 0.59, y: 0.91, z: 0, visibility: 0.96 };
  lm[26] = { x: 0.45, y: 0.72, z: 0, visibility: 0.98 };
  lm[28] = { x: 0.45, y: 0.89, z: 0, visibility: 0.98 };
  lm[32] = { x: 0.41, y: 0.91, z: 0, visibility: 0.96 };

  if (jointId === 'shoulder') {
    const deg = 18 + wave * 135;
    const rad = (deg * Math.PI) / 180;
    const sh = isRight ? lm[12] : lm[11];
    const dir = isRight ? -1 : 1;
    const elbow = { x: sh.x + dir * Math.sin(rad) * 0.14, y: sh.y + Math.cos(rad) * 0.14, z: 0, visibility: 0.99 };
    const wrist = { x: elbow.x + dir * Math.sin(rad) * 0.13, y: elbow.y + Math.cos(rad) * 0.13, z: 0, visibility: 0.99 };
    if (isRight) { lm[14] = elbow; lm[16] = wrist; } else { lm[13] = elbow; lm[15] = wrist; }
  } else if (jointId === 'elbow') {
    const flexRad = ((12 + wave * 116) * Math.PI) / 180;
    const el = isRight ? lm[14] : lm[13];
    const dir = isRight ? -1 : 1;
    const wrist = {
      x: el.x + dir * Math.sin(flexRad) * 0.13,
      y: el.y + Math.cos(flexRad) * 0.13,
      z: 0,
      visibility: 0.99,
    };
    if (isRight) lm[16] = wrist; else lm[15] = wrist;
  } else if (jointId === 'knee') {
    const flexRad = ((8 + wave * 112) * Math.PI) / 180;
    const kn = isRight ? lm[26] : lm[25];
    const ankle = {
      x: kn.x - Math.sin(flexRad) * 0.16,
      y: kn.y + Math.cos(flexRad) * 0.16,
      z: 0,
      visibility: 0.99,
    };
    const foot = { x: ankle.x + 0.04, y: ankle.y + 0.02, z: 0, visibility: 0.97 };
    if (isRight) { lm[28] = ankle; lm[32] = foot; } else { lm[27] = ankle; lm[31] = foot; }
  } else if (jointId === 'hip') {
    const flexRad = ((6 + wave * 92) * Math.PI) / 180;
    const hp = isRight ? lm[24] : lm[23];
    const kn = { x: hp.x + Math.sin(flexRad) * 0.17, y: hp.y + Math.cos(flexRad) * 0.17, z: 0, visibility: 0.99 };
    const an = { x: kn.x, y: kn.y + 0.16, z: 0, visibility: 0.99 };
    if (isRight) { lm[26] = kn; lm[28] = an; } else { lm[25] = kn; lm[27] = an; }
  } else if (jointId === 'ankle') {
    const dorsi = 3 + wave * 17;
    const an = isRight ? lm[28] : lm[27];
    const footRad = ((90 - dorsi) * Math.PI) / 180;
    const foot = { x: an.x + Math.sin(footRad) * 0.06, y: an.y - Math.cos(footRad) * 0.06, z: 0, visibility: 0.98 };
    if (isRight) lm[32] = foot; else lm[31] = foot;
  } else if (jointId === 'lumbar') {
    const flexRad = ((5 + wave * 48) * Math.PI) / 180;
    const hipX = 0.5;
    const hipY = 0.54;
    lm[23] = { x: hipX + 0.02, y: hipY, z: 0, visibility: 0.99 };
    lm[24] = { x: hipX - 0.02, y: hipY, z: 0, visibility: 0.99 };
    const shX = hipX + Math.sin(flexRad) * 0.25;
    const shY = hipY - Math.cos(flexRad) * 0.25;
    lm[11] = { x: shX + 0.02, y: shY, z: 0, visibility: 0.99 };
    lm[12] = { x: shX - 0.02, y: shY, z: 0, visibility: 0.99 };
    lm[0] = { x: shX + Math.sin(flexRad) * 0.1, y: shY - Math.cos(flexRad) * 0.1, z: 0, visibility: 0.99 };
  }

  return lm;
}

export default function PhysioMotionCapturePanel({
  patients = [],
  selectedPatientId,
  onSelectPatient,
  physioRecord,
  onSaveRecord,
  saving = false,
  onNavigate,
}) {
  const exercises = physioRecord?.exercise_plan || [];
  const romRecords = physioRecord?.rom_records || [];

  // 'guided' = Cabina Dual (Holograma 3D del ejercicio + Bio-Cámara) | 'goniometer' = Goniómetro Óptico libre
  const [workMode, setWorkMode] = useState('guided');
  const [activeExIdx, setActiveExIdx] = useState(0);
  const [completedExIds, setCompletedExIds] = useState([]);
  const [jointId, setJointId] = useState('shoulder');
  const [side, setSide] = useState(physioRecord?.affected_side === 'Izquierdo' ? 'Izquierdo' : 'Derecho');
  const [targetReps, setTargetReps] = useState(10);
  const [mirror, setMirror] = useState(true);
  const [guidePlaying, setGuidePlaying] = useState(true);

  const [cameraState, setCameraState] = useState('idle'); // 'idle' | 'loading' | 'live' | 'demo' | 'error'
  const [cameraError, setCameraError] = useState('');
  const [liveAngle, setLiveAngle] = useState(0);
  const [peakAngle, setPeakAngle] = useState(0);
  const [repsCount, setRepsCount] = useState(0);
  const [postureStatus, setPostureStatus] = useState({
    tone: 'idle',
    label: 'Listo para evaluar',
    cue: 'Activa la Bio-Cámara o el Modo Demostración mientras el paciente sigue el holograma 3D.',
  });
  const [personDetected, setPersonDetected] = useState(false);
  const [fps, setFps] = useState(0);
  const [feedback, setFeedback] = useState(null);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const landmarkerRef = useRef(null);
  const rafRef = useRef(null);

  const smoothedAngleRef = useRef(null);
  const peakAngleRef = useRef(0);
  const repPhaseRef = useRef('down');
  const repsRef = useRef(0);
  const lastVideoTimeRef = useRef(-1);
  const frameCounterRef = useRef({ count: 0, lastTs: performance.now() });
  const lastUiSyncRef = useRef(0);

  const activeExercise = useMemo(
    () => (exercises.length > 0 ? exercises[Math.min(activeExIdx, exercises.length - 1)] : null),
    [exercises, activeExIdx]
  );

  const jointCfg = useMemo(
    () => TRACKABLE_JOINTS.find((j) => j.id === jointId) || TRACKABLE_JOINTS[0],
    [jointId]
  );

  // Última medición ROM guardada de esta misma articulación para comparativa en vivo
  const previousRomForJoint = useMemo(() => {
    const matches = romRecords.filter((r) => r.joint === jointId);
    return matches.length > 0 ? matches[matches.length - 1] : null;
  }, [romRecords, jointId]);

  const jointCfgRef = useRef(jointCfg);
  const sideRef = useRef(side);
  const mirrorRef = useRef(mirror);
  useEffect(() => { jointCfgRef.current = jointCfg; }, [jointCfg]);
  useEffect(() => { sideRef.current = side; }, [side]);
  useEffect(() => { mirrorRef.current = mirror; }, [mirror]);

  const resetSessionMetrics = useCallback(() => {
    smoothedAngleRef.current = null;
    peakAngleRef.current = 0;
    repPhaseRef.current = 'down';
    repsRef.current = 0;
    setLiveAngle(0);
    setPeakAngle(0);
    setRepsCount(0);
    setFeedback(null);
  }, []);

  // Cuando cambia el paciente, reiniciar índice y sincronizar automáticamente con su primer ejercicio IA
  useEffect(() => {
    setActiveExIdx(0);
    setCompletedExIds([]);
    resetSessionMetrics();
  }, [selectedPatientId, resetSessionMetrics]);

  // En modo Sesión Guiada, sincronizar articulación, lado y repeticiones con el ejercicio activo del plan IA
  useEffect(() => {
    if (workMode === 'guided' && activeExercise) {
      setJointId(inferJointFromExercise(activeExercise));
      setSide(inferSideFromExercise(activeExercise, physioRecord?.affected_side));
      setTargetReps(Number(activeExercise.reps) || 10);
      resetSessionMetrics();
    }
  }, [workMode, activeExercise, physioRecord?.affected_side, resetSessionMetrics]);

  // Marcar automáticamente el ejercicio como completado cuando llega a las repeticiones objetivo
  useEffect(() => {
    if (workMode === 'guided' && activeExercise && repsCount >= targetReps && targetReps > 0) {
      const exId = activeExercise.id || `idx-${activeExIdx}`;
      setCompletedExIds((prev) => (prev.includes(exId) ? prev : [...prev, exId]));
    }
  }, [repsCount, targetReps, workMode, activeExercise, activeExIdx]);

  const stopCapture = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraState('idle');
    setPersonDetected(false);
    setFps(0);
  }, []);

  useEffect(() => {
    return () => {
      stopCapture();
      if (landmarkerRef.current) {
        try { landmarkerRef.current.close(); } catch { /* noop */ }
        landmarkerRef.current = null;
      }
    };
  }, [stopCapture]);

  const drawFrameOverlay = useCallback((ctx, width, height, landmarks, isDemo) => {
    const cfg = jointCfgRef.current;
    const activeSide = sideRef.current;
    const isMirrored = mirrorRef.current;

    if (isDemo) {
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, '#071A23');
      grad.addColorStop(1, '#0F2E39');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      ctx.strokeStyle = 'rgba(45, 212, 191, 0.08)';
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += 40) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
      }
      for (let y = 0; y < height; y += 40) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
      }
    } else if (videoRef.current && videoRef.current.readyState >= 2) {
      ctx.save();
      if (isMirrored) {
        ctx.translate(width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(videoRef.current, 0, 0, width, height);
      ctx.restore();
    }

    const toPx = (pt) => ({
      x: (isMirrored && !isDemo ? 1 - pt.x : pt.x) * width,
      y: pt.y * height,
    });

    if (!landmarks || landmarks.length === 0) {
      const now = performance.now();
      if (now - lastUiSyncRef.current > 180) {
        lastUiSyncRef.current = now;
        setPersonDetected(false);
        setPostureStatus({
          tone: 'amber',
          label: 'Esperando cuerpo completo',
          cue: 'Aléjate 1.5 a 2 metros de la cámara para encuadrar la articulación a evaluar.',
        });
      }
      return;
    }

    // 1. Esqueleto anatómico
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.78)';
    ctx.lineWidth = 3.2;
    for (const [i, j] of SKELETON_CONNECTIONS) {
      const p1 = landmarks[i];
      const p2 = landmarks[j];
      if (!p1 || !p2) continue;
      if ((p1.visibility ?? 1) < 0.35 || (p2.visibility ?? 1) < 0.35) continue;
      const a = toPx(p1);
      const b = toPx(p2);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    for (const idx of [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 31, 32]) {
      const pt = landmarks[idx];
      if (!pt || (pt.visibility ?? 1) < 0.35) continue;
      const p = toPx(pt);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#0D9488';
      ctx.stroke();
    }

    // 2. Ángulo clínico
    const measured = computeJointAngle(landmarks, cfg, activeSide);
    if (!measured) {
      const now = performance.now();
      if (now - lastUiSyncRef.current > 180) {
        lastUiSyncRef.current = now;
        setPersonDetected(true);
        setPostureStatus({
          tone: 'amber',
          label: 'Articulación parcialmente oculta',
          cue: `Asegúrate de mostrar claramente ${cfg.label} (${activeSide}) en el encuadre.`,
        });
      }
      return;
    }

    const prevSmooth = smoothedAngleRef.current;
    const smooth = prevSmooth == null ? measured.angle : prevSmooth * 0.72 + measured.angle * 0.28;
    smoothedAngleRef.current = smooth;
    const rounded = Math.round(smooth);

    if (rounded > peakAngleRef.current) {
      peakAngleRef.current = rounded;
    }

    if (repPhaseRef.current === 'down' && smooth >= cfg.repPeakThreshold) {
      repPhaseRef.current = 'up';
    } else if (repPhaseRef.current === 'up' && smooth <= cfg.repStartThreshold) {
      repPhaseRef.current = 'down';
      repsRef.current += 1;
    }

    let tone = 'amber';
    let label = 'En progresión';
    let cue = cfg.cueMid;
    if (smooth > cfg.maxSafeAngle) {
      tone = 'red';
      label = 'Rango excedido · Revisar compensación';
      cue = 'Reduce ligeramente la amplitud para evitar sobrecarga articular o compensación de tronco.';
    } else if (smooth >= cfg.repPeakThreshold) {
      tone = 'green';
      label = 'Postura óptima · Rango objetivo';
      cue = cfg.cuePeak;
    } else if (smooth <= cfg.repStartThreshold) {
      tone = 'amber';
      label = 'Posición inicial lista';
      cue = cfg.cueStart;
    }

    const accentColor = tone === 'green' ? '#10B981' : tone === 'red' ? '#EF4444' : '#F59E0B';

    const [ptA, ptB, ptC] = measured.points.map(toPx);
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(ptA.x, ptA.y);
    ctx.lineTo(ptB.x, ptB.y);
    ctx.lineTo(ptC.x, ptC.y);
    ctx.stroke();

    const ang1 = Math.atan2(ptA.y - ptB.y, ptA.x - ptB.x);
    const ang2 = Math.atan2(ptC.y - ptB.y, ptC.x - ptB.x);
    let diff = ang2 - ang1;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(ptB.x, ptB.y);
    ctx.arc(ptB.x, ptB.y, 34, ang1, ang1 + diff, diff < 0);
    ctx.closePath();
    ctx.fillStyle = tone === 'green' ? 'rgba(16, 185, 129, 0.28)' : tone === 'red' ? 'rgba(239, 68, 68, 0.28)' : 'rgba(245, 158, 11, 0.28)';
    ctx.fill();
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(ptB.x, ptB.y, 8, 0, Math.PI * 2);
    ctx.fillStyle = accentColor;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();

    const badgeText = `${rounded}°`;
    ctx.font = '700 16px Inter, system-ui, sans-serif';
    const tw = ctx.measureText(badgeText).width;
    const bx = Math.min(width - tw - 28, Math.max(12, ptB.x + 16));
    const by = Math.min(height - 34, Math.max(26, ptB.y - 16));
    ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
    ctx.beginPath();
    ctx.roundRect(bx - 10, by - 20, tw + 20, 28, 8);
    ctx.fill();
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(badgeText, bx, by);

    const now = performance.now();
    frameCounterRef.current.count += 1;
    if (now - frameCounterRef.current.lastTs >= 1000) {
      setFps(frameCounterRef.current.count);
      frameCounterRef.current = { count: 0, lastTs: now };
    }
    if (now - lastUiSyncRef.current >= 95) {
      lastUiSyncRef.current = now;
      setPersonDetected(true);
      setLiveAngle(rounded);
      setPeakAngle(peakAngleRef.current);
      setRepsCount(repsRef.current);
      setPostureStatus({ tone, label, cue });
    }
  }, []);

  const ensureLandmarker = useCallback(async () => {
    if (landmarkerRef.current) return landmarkerRef.current;
    const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
    try {
      landmarkerRef.current = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: '/mediapipe/pose_landmarker_lite.task',
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numPoses: 1,
        minPoseDetectionConfidence: 0.45,
        minPosePresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      });
    } catch {
      landmarkerRef.current = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: '/mediapipe/pose_landmarker_lite.task',
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        numPoses: 1,
        minPoseDetectionConfidence: 0.45,
        minPosePresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      });
    }
    return landmarkerRef.current;
  }, []);

  const startLiveCamera = async () => {
    stopCapture();
    resetSessionMetrics();
    setCameraError('');
    setCameraState('loading');

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Tu navegador no expone acceso a cámara web (getUserMedia). Usa el Modo Demostración.');
      }

      const [stream, landmarker] = await Promise.all([
        navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 960 }, height: { ideal: 540 }, facingMode: 'user' },
          audio: false,
        }),
        ensureLandmarker(),
      ]);

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) throw new Error('Elemento de video no disponible.');
      video.srcObject = stream;
      await video.play();
      setCameraState('live');
      lastVideoTimeRef.current = -1;

      const loop = () => {
        if (!videoRef.current || !canvasRef.current || !streamRef.current) return;
        const vid = videoRef.current;
        const canvas = canvasRef.current;
        const w = vid.videoWidth || 640;
        const h = vid.videoHeight || 480;
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ctx = canvas.getContext('2d');
        if (vid.readyState >= 2 && vid.currentTime !== lastVideoTimeRef.current) {
          lastVideoTimeRef.current = vid.currentTime;
          let poseLandmarks = null;
          try {
            const result = landmarker.detectForVideo(vid, performance.now());
            poseLandmarks = result?.landmarks?.[0] || null;
          } catch {
            poseLandmarks = null;
          }
          drawFrameOverlay(ctx, w, h, poseLandmarks, false);
        }
        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
    } catch (err) {
      stopCapture();
      setCameraState('error');
      setCameraError(
        err?.name === 'NotAllowedError'
          ? 'Permiso de cámara denegado por el navegador. Habilita la cámara o usa «Simular sin cámara».'
          : err?.name === 'NotFoundError'
            ? 'No se detectó una cámara web conectada. Puedes probar todas las mediciones con «Simular sin cámara».'
            : err?.message || 'No se pudo iniciar la Bio-Cámara IA.'
      );
    }
  };

  const startDemoSimulation = () => {
    stopCapture();
    resetSessionMetrics();
    setCameraError('');
    setCameraState('demo');
    const startedAt = performance.now();

    const loop = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      if (canvas.width !== 760 || canvas.height !== 460) {
        canvas.width = 760;
        canvas.height = 460;
      }
      const ctx = canvas.getContext('2d');
      const tSec = (performance.now() - startedAt) / 1000;
      const lm = buildSimulatedLandmarks(tSec, jointCfgRef.current.id, sideRef.current);
      drawFrameOverlay(ctx, canvas.width, canvas.height, lm, true);
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
  };

  const handleSaveCapturedRom = async (incrementSession = false) => {
    if (!physioRecord || peakAngle <= 0) {
      setFeedback({ type: 'error', text: 'Realiza al menos un movimiento para registrar un pico AROM mayor a 0°.' });
      return;
    }
    const existingRom = Array.isArray(physioRecord.rom_records) ? physioRecord.rom_records : [];
    const exNote = workMode === 'guided' && activeExercise ? ` · Ejercicio: ${activeExercise.name}` : '';
    const nextEntry = {
      id: `rom-cam-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      joint: jointCfg.id,
      side,
      arom_deg: Math.round(peakAngle),
      prom_deg: Math.min(jointCfg.normalTarget, Math.round(peakAngle + 6)),
      target_deg: jointCfg.normalTarget,
      end_feel: 'Firme',
      mmt_grade: 4,
      pain_during_rom: false,
      notes: `Capturado en cabina con Bio-Cámara IA (MediaPipe Pose) · ${repsCount} repetición(es)${exNote}.`,
    };
    const nextSessions = incrementSession
      ? (Number(physioRecord.sessions_completed) || 0) + 1
      : physioRecord.sessions_completed ?? 0;

    const ok = await onSaveRecord(
      {
        ...physioRecord,
        sessions_completed: nextSessions,
        rom_records: [...existingRom, nextEntry],
      },
      true
    );
    setFeedback(
      ok
        ? {
            type: 'success',
            text: incrementSession
              ? `Sesión #${nextSessions} registrada y pico AROM (${jointCfg.label}: ${peakAngle}°) guardado en MySQL.`
              : `Medición AROM (${jointCfg.label} · ${side}: ${peakAngle}°) guardada en el expediente MySQL y visible en Goniómetro 3D.`,
          }
        : { type: 'error', text: 'No se pudo guardar la medición en el expediente.' }
    );
  };

  const pctTarget = Math.min(100, Math.round((peakAngle / Math.max(1, jointCfg.normalTarget)) * 100));
  const repsProgress = Math.min(100, Math.round((repsCount / Math.max(1, targetReps)) * 100));
  const deltaVsPrev =
    previousRomForJoint && peakAngle > 0
      ? Math.round(peakAngle - Number(previousRomForJoint.arom_deg || 0))
      : null;

  const semaphoreStyle =
    postureStatus.tone === 'green'
      ? { bg: 'rgba(16, 185, 129, 0.12)', border: 'rgba(16, 185, 129, 0.35)', dot: '#10B981', text: '#047857' }
      : postureStatus.tone === 'red'
        ? { bg: 'rgba(239, 68, 68, 0.1)', border: 'rgba(239, 68, 68, 0.32)', dot: '#EF4444', text: '#B91C1C' }
        : postureStatus.tone === 'amber'
          ? { bg: 'rgba(245, 158, 11, 0.12)', border: 'rgba(245, 158, 11, 0.32)', dot: '#F59E0B', text: '#B45309' }
          : { bg: '#F8FAFC', border: 'rgba(15, 23, 42, 0.1)', dot: '#64748B', text: '#475569' };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
      {/* Barra superior: paciente + selector de modo clínico + controles de Bio-Cámara */}
      <div
        className="higea-card"
        style={{
          padding: '0.95rem 1.2rem',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.85rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', flexWrap: 'wrap' }}>
          <label htmlFor="physio-cam-patient" style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0F172A' }}>
            Paciente:
          </label>
          <select
            id="physio-cam-patient"
            value={selectedPatientId || ''}
            onChange={(e) => onSelectPatient(Number(e.target.value))}
            className="higea-input"
            style={{ width: 'auto', minWidth: '230px', padding: '0.46rem 0.85rem', fontSize: '0.83rem' }}
          >
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.user?.full_name || `Paciente #${p.id}`} · {p.medical_record_number || ''}
              </option>
            ))}
          </select>

          {/* Switch de modo clínico en cabina */}
          <div
            style={{
              display: 'inline-flex',
              padding: '0.2rem',
              borderRadius: '11px',
              backgroundColor: '#F1F5F9',
              border: '1px solid rgba(15, 23, 42, 0.08)',
            }}
          >
            <button
              type="button"
              onClick={() => setWorkMode('guided')}
              style={{
                padding: '0.36rem 0.72rem',
                borderRadius: '8px',
                border: 'none',
                fontSize: '0.75rem',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.32rem',
                backgroundColor: workMode === 'guided' ? '#0D9488' : 'transparent',
                color: workMode === 'guided' ? '#FFFFFF' : '#475569',
              }}
            >
              <Dumbbell size={13} /> Sesión Guiada (3D + Cámara)
            </button>
            <button
              type="button"
              onClick={() => setWorkMode('goniometer')}
              style={{
                padding: '0.36rem 0.72rem',
                borderRadius: '8px',
                border: 'none',
                fontSize: '0.75rem',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.32rem',
                backgroundColor: workMode === 'goniometer' ? '#0D9488' : 'transparent',
                color: workMode === 'goniometer' ? '#FFFFFF' : '#475569',
              }}
            >
              <Compass size={13} /> Goniómetro Óptico Libre
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center' }}>
          {cameraState === 'live' || cameraState === 'demo' ? (
            <button
              type="button"
              onClick={stopCapture}
              className="btn-ghost-light"
              style={{ padding: '0.52rem 0.9rem', fontSize: '0.79rem', color: '#B91C1C', borderColor: 'rgba(239,68,68,0.3)' }}
            >
              <Square size={14} /> Detener
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={cameraState === 'loading'}
                onClick={startLiveCamera}
                className="btn-primary"
                style={{ padding: '0.54rem 1rem', fontSize: '0.8rem' }}
              >
                <Camera size={15} />
                {cameraState === 'loading' ? 'Iniciando MediaPipe...' : 'Activar Bio-Cámara'}
              </button>
              <button
                type="button"
                onClick={startDemoSimulation}
                className="btn-ghost-light"
                style={{ padding: '0.52rem 0.9rem', fontSize: '0.79rem' }}
              >
                <Play size={14} /> Simular sin cámara
              </button>
            </>
          )}
          <button
            type="button"
            disabled={saving || !physioRecord || peakAngle <= 0}
            onClick={() => handleSaveCapturedRom(workMode === 'guided')}
            className="btn-primary"
            style={{ padding: '0.54rem 1rem', fontSize: '0.79rem', opacity: peakAngle > 0 ? 1 : 0.6 }}
          >
            <Save size={15} />
            {saving
              ? 'Guardando...'
              : workMode === 'guided'
                ? `Registrar Sesión y AROM (${peakAngle}°)`
                : `Guardar AROM (${peakAngle}°)`}
          </button>
        </div>
      </div>

      {cameraError && (
        <div
          role="alert"
          style={{
            padding: '0.8rem 1rem',
            borderRadius: '13px',
            backgroundColor: 'rgba(239, 68, 68, 0.08)',
            border: '1px solid rgba(239, 68, 68, 0.25)',
            color: '#B91C1C',
            fontSize: '0.82rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            flexWrap: 'wrap',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
            <AlertCircle size={16} /> {cameraError}
          </span>
          <button type="button" onClick={startDemoSimulation} className="btn-ghost-light" style={{ padding: '0.36rem 0.75rem', fontSize: '0.76rem' }}>
            <Play size={13} /> Probar con Simulador
          </button>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          style={{
            padding: '0.8rem 1rem',
            borderRadius: '13px',
            backgroundColor: feedback.type === 'error' ? 'rgba(239, 68, 68, 0.08)' : 'rgba(13, 148, 136, 0.1)',
            border: feedback.type === 'error' ? '1px solid rgba(239, 68, 68, 0.25)' : '1px solid rgba(13, 148, 136, 0.24)',
            color: feedback.type === 'error' ? '#B91C1C' : '#0F766E',
            fontSize: '0.82rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
          }}
        >
          {feedback.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Tira de telemetría biométrica en tiempo real (4 KPIs compactos) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.85rem' }}>
        <div className="higea-card" style={{ padding: '0.85rem 1rem' }}>
          <div style={{ fontSize: '0.69rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#64748B' }}>
            Ángulo Actual ({side})
          </div>
          <div className="higea-tabular" style={{ fontFamily: 'var(--font-display)', fontSize: '1.8rem', fontWeight: 700, color: '#0D9488', lineHeight: 1.15, marginTop: '0.12rem' }}>
            {liveAngle}°
          </div>
          <div style={{ fontSize: '0.71rem', color: '#64748B' }}>{jointCfg.label}</div>
        </div>

        <div className="higea-card" style={{ padding: '0.85rem 1rem' }}>
          <div style={{ fontSize: '0.69rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#64748B', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
            <Target size={12} color="#0D9488" /> Pico AROM Hoy
          </div>
          <div className="higea-tabular" style={{ fontFamily: 'var(--font-display)', fontSize: '1.8rem', fontWeight: 700, color: '#0F172A', lineHeight: 1.15, marginTop: '0.12rem' }}>
            {peakAngle}°
          </div>
          <div style={{ fontSize: '0.71rem', color: '#0F766E', fontWeight: 600 }}>
            {pctTarget}% de meta ({jointCfg.normalTarget}°)
          </div>
        </div>

        <div className="higea-card" style={{ padding: '0.85rem 1rem' }}>
          <div style={{ fontSize: '0.69rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#64748B', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
            <TrendingUp size={12} color="#0D9488" /> Comparativa Expediente
          </div>
          <div className="higea-tabular" style={{ fontFamily: 'var(--font-display)', fontSize: '1.35rem', fontWeight: 700, color: deltaVsPrev != null && deltaVsPrev >= 0 ? '#0F766E' : '#0F172A', lineHeight: 1.35, marginTop: '0.2rem' }}>
            {previousRomForJoint
              ? deltaVsPrev != null
                ? `${deltaVsPrev >= 0 ? '+' : ''}${deltaVsPrev}° vs previa`
                : `Previa: ${previousRomForJoint.arom_deg}°`
              : 'Primera toma'}
          </div>
          <div style={{ fontSize: '0.71rem', color: '#64748B' }}>
            {previousRomForJoint ? `Último ROM: ${previousRomForJoint.arom_deg}° (${previousRomForJoint.date})` : 'Sin registro previo de esta articulación'}
          </div>
        </div>

        <div className="higea-card" style={{ padding: '0.85rem 1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.69rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#64748B', display: 'inline-flex', alignItems: 'center', gap: '0.28rem' }}>
              <Award size={12} color="#0D9488" /> Repeticiones
            </span>
            <span className="higea-tabular" style={{ fontSize: '0.88rem', fontWeight: 700, color: '#0D9488' }}>
              {repsCount} / {targetReps}
            </span>
          </div>
          <div style={{ width: '100%', height: '8px', borderRadius: '999px', backgroundColor: '#E2E8F0', overflow: 'hidden', marginTop: '0.55rem' }}>
            <div
              style={{
                width: `${repsProgress}%`,
                height: '100%',
                borderRadius: '999px',
                background: 'linear-gradient(90deg, #0D9488 0%, #10B981 100%)',
                transition: 'width 200ms ease',
              }}
            />
          </div>
          <div style={{ fontSize: '0.7rem', color: '#64748B', marginTop: '0.35rem' }}>
            Umbral: ≥ {jointCfg.repPeakThreshold}° → ≤ {jointCfg.repStartThreshold}°
          </div>
        </div>
      </div>

      {/* ZONA PRINCIPAL: Vista Dual (Holograma 3D del Ejercicio a la izquierda + Bio-Cámara IA a la derecha) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: workMode === 'guided' ? 'repeat(auto-fit, minmax(380px, 1fr))' : 'minmax(420px, 1.45fr) minmax(290px, 0.85fr)',
          gap: '1.15rem',
          alignItems: 'start',
        }}
      >
        {/* PANEL IZQUIERDO (en Sesión Guiada): Holograma 3D del ejercicio asignado al paciente */}
        {workMode === 'guided' && (
          <div className="higea-card" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <Sparkles size={15} color="#0D9488" />
                <span style={{ fontSize: '0.76rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#0F172A' }}>
                  Guía 3D del Plan IA {exercises.length > 0 ? `(${activeExIdx + 1} / ${exercises.length})` : ''}
                </span>
              </div>

              {exercises.length > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <button
                    type="button"
                    onClick={() => setGuidePlaying((p) => !p)}
                    className="btn-ghost-light"
                    style={{ padding: '0.3rem 0.6rem', fontSize: '0.73rem' }}
                  >
                    {guidePlaying ? 'Pausar 3D' : 'Reanudar 3D'}
                  </button>
                  <button
                    type="button"
                    disabled={exercises.length <= 1}
                    onClick={() => setActiveExIdx((i) => (i - 1 + exercises.length) % exercises.length)}
                    className="btn-ghost-light"
                    style={{ padding: '0.3rem 0.45rem' }}
                    aria-label="Ejercicio anterior"
                  >
                    <ChevronLeft size={14} />
                  </button>
                  <button
                    type="button"
                    disabled={exercises.length <= 1}
                    onClick={() => setActiveExIdx((i) => (i + 1) % exercises.length)}
                    className="btn-ghost-light"
                    style={{ padding: '0.3rem 0.45rem' }}
                    aria-label="Siguiente ejercicio"
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              )}
            </div>

            {activeExercise ? (
              <>
                <PhysioAnatomy3DCanvas
                  mode="exercise"
                  exerciseKey={activeExercise.exercise_key}
                  exerciseMotion={activeExercise.motion_spec || { side: activeExercise.side }}
                  isPlaying={guidePlaying}
                  height={375}
                  title={`MODELO GUÍA 3D · ${String(activeExercise.name || '').toUpperCase().slice(0, 38)}`}
                />

                <div
                  style={{
                    padding: '0.82rem 0.95rem',
                    borderRadius: '12px',
                    backgroundColor: '#F4FAF9',
                    border: '1px solid rgba(13, 148, 136, 0.2)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.32rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: '0.88rem', color: '#0F172A' }}>{activeExercise.name}</strong>
                    <span style={{ fontSize: '0.73rem', fontWeight: 700, color: '#0F766E', backgroundColor: 'rgba(13,148,136,0.12)', padding: '0.18rem 0.55rem', borderRadius: '999px' }}>
                      {activeExercise.sets} series × {activeExercise.reps} reps
                    </span>
                  </div>
                  <div style={{ fontSize: '0.76rem', color: '#334155', lineHeight: 1.45 }}>
                    {activeExercise.notes || activeExercise.clinical_rationale || 'Sigue el ritmo y amplitud del modelo 3D respetando tu umbral de dolor.'}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#0F766E', fontWeight: 600 }}>
                    Articulación sincronizada con cámara: {jointCfg.label} · Lado {side}
                  </div>
                </div>
              </>
            ) : (
              <div
                style={{
                  minHeight: '375px',
                  borderRadius: '14px',
                  backgroundColor: '#F8FAFC',
                  border: '1px dashed rgba(15, 23, 42, 0.16)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  textAlign: 'center',
                  padding: '2rem',
                  gap: '0.75rem',
                }}
              >
                <Dumbbell size={32} color="#0D9488" />
                <div style={{ fontWeight: 700, fontSize: '0.94rem', color: '#0F172A' }}>
                  Este paciente aún no tiene un Plan de Ejercicios IA
                </div>
                <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748B', maxWidth: '340px', lineHeight: 1.5 }}>
                  Genera primero su rutina personalizada en «Ejercicios 3D» para guiarla aquí lado a lado con la cámara, o cambia a «Goniómetro Óptico Libre».
                </p>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  {onNavigate && (
                    <button type="button" onClick={() => onNavigate('exercises')} className="btn-primary" style={{ padding: '0.5rem 0.95rem', fontSize: '0.79rem' }}>
                      <Sparkles size={14} /> Ir a Ejercicios 3D
                    </button>
                  )}
                  <button type="button" onClick={() => setWorkMode('goniometer')} className="btn-ghost-light" style={{ padding: '0.5rem 0.9rem', fontSize: '0.79rem' }}>
                    <Compass size={14} /> Usar Goniómetro Libre
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* PANEL DERECHO (o principal en Goniómetro Libre): Bio-Cámara MediaPipe Pose en Tiempo Real */}
        <div className="higea-card" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span
                style={{
                  width: '9px',
                  height: '9px',
                  borderRadius: '999px',
                  backgroundColor: cameraState === 'live' ? '#10B981' : cameraState === 'demo' ? '#14B8A6' : '#94A3B8',
                  boxShadow: cameraState === 'live' ? '0 0 10px #10B981' : 'none',
                }}
              />
              <span style={{ fontSize: '0.76rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#0F172A' }}>
                {cameraState === 'live'
                  ? `Bio-Cámara En Vivo · ${fps} FPS`
                  : cameraState === 'demo'
                    ? 'Simulación Biomecánica 33 Puntos'
                    : 'Cámara de Seguimiento Articular'}
              </span>
            </div>

            <div style={{ display: 'flex', gap: '0.4rem' }}>
              <button
                type="button"
                onClick={() => setMirror((m) => !m)}
                className="btn-ghost-light"
                style={{ padding: '0.3rem 0.58rem', fontSize: '0.72rem' }}
              >
                <FlipHorizontal2 size={13} /> Espejo: {mirror ? 'Sí' : 'No'}
              </button>
              <button
                type="button"
                onClick={resetSessionMetrics}
                className="btn-ghost-light"
                style={{ padding: '0.3rem 0.58rem', fontSize: '0.72rem' }}
              >
                <RotateCcw size={13} /> Reiniciar
              </button>
            </div>
          </div>

          <div
            style={{
              position: 'relative',
              width: '100%',
              height: workMode === 'guided' ? '375px' : '440px',
              borderRadius: '14px',
              overflow: 'hidden',
              background: 'linear-gradient(160deg, #071A23 0%, #0E2B37 100%)',
              border: '1px solid rgba(20, 184, 166, 0.25)',
            }}
          >
            <video ref={videoRef} playsInline muted style={{ display: 'none' }} />
            <canvas
              ref={canvasRef}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                display: cameraState === 'live' || cameraState === 'demo' ? 'block' : 'none',
              }}
            />

            {cameraState !== 'live' && cameraState !== 'demo' && (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  textAlign: 'center',
                  padding: '1.8rem',
                  color: '#E2E8F0',
                  gap: '0.8rem',
                }}
              >
                <div
                  style={{
                    width: '58px',
                    height: '58px',
                    borderRadius: '17px',
                    backgroundColor: 'rgba(20, 184, 166, 0.16)',
                    border: '1px solid rgba(45, 212, 191, 0.35)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#2DD4BF',
                  }}
                >
                  {cameraState === 'loading' ? <Activity size={26} /> : <CameraOff size={26} />}
                </div>
                <div style={{ maxWidth: '350px' }}>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.05rem', fontWeight: 600, color: '#FFFFFF' }}>
                    {cameraState === 'loading' ? 'Cargando modelo MediaPipe Pose...' : 'Cámara en Vivo del Paciente'}
                  </div>
                  <p style={{ margin: '0.32rem 0 0', fontSize: '0.78rem', color: '#94A3B8', lineHeight: 1.5 }}>
                    El paciente imita el holograma 3D mientras la cámara mide grados ROM en vivo, valida postura y cuenta repeticiones.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                  <button type="button" onClick={startLiveCamera} className="btn-primary" style={{ padding: '0.5rem 0.98rem', fontSize: '0.79rem' }}>
                    <Camera size={14} /> Iniciar Cámara Web
                  </button>
                  <button
                    type="button"
                    onClick={startDemoSimulation}
                    style={{
                      padding: '0.5rem 0.95rem',
                      borderRadius: '11px',
                      border: '1px solid rgba(45, 212, 191, 0.35)',
                      backgroundColor: 'rgba(20, 184, 166, 0.12)',
                      color: '#5EEAD4',
                      fontSize: '0.79rem',
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.38rem',
                    }}
                  >
                    <Play size={14} /> Modo Demostración
                  </button>
                </div>
              </div>
            )}

            {(cameraState === 'live' || cameraState === 'demo') && (
              <div
                style={{
                  position: 'absolute',
                  left: '0.75rem',
                  right: '0.75rem',
                  bottom: '0.75rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.5rem',
                  padding: '0.46rem 0.72rem',
                  borderRadius: '10px',
                  backgroundColor: 'rgba(15, 23, 42, 0.78)',
                  backdropFilter: 'blur(8px)',
                  color: '#FFFFFF',
                  fontSize: '0.73rem',
                }}
              >
                <span>
                  Midiendo: <strong style={{ color: '#5EEAD4' }}>{jointCfg.label} · {side}</strong>
                </span>
                <span style={{ color: personDetected ? '#34D399' : '#FBBF24', fontWeight: 600 }}>
                  {personDetected ? '33 puntos activos' : 'Buscando paciente...'}
                </span>
              </div>
            )}
          </div>

          {/* Semáforo postural en vivo */}
          <div
            style={{
              padding: '0.78rem 0.95rem',
              borderRadius: '12px',
              backgroundColor: semaphoreStyle.bg,
              border: `1px solid ${semaphoreStyle.border}`,
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: '0.65rem',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.6rem', flex: '1 1 220px' }}>
              <span
                style={{
                  width: '11px',
                  height: '11px',
                  borderRadius: '999px',
                  backgroundColor: semaphoreStyle.dot,
                  marginTop: '0.22rem',
                  flexShrink: 0,
                  boxShadow: `0 0 10px ${semaphoreStyle.dot}`,
                }}
              />
              <div>
                <div style={{ fontSize: '0.81rem', fontWeight: 700, color: semaphoreStyle.text }}>
                  {postureStatus.label}
                </div>
                <div style={{ fontSize: '0.75rem', color: '#334155', marginTop: '0.1rem', lineHeight: 1.45 }}>
                  {postureStatus.cue}
                </div>
              </div>
            </div>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                fontSize: '0.68rem',
                fontWeight: 600,
                color: '#0F766E',
                backgroundColor: 'rgba(255,255,255,0.75)',
                padding: '0.22rem 0.55rem',
                borderRadius: '999px',
              }}
            >
              <ShieldCheck size={12} /> 100 % local (Ley 8968)
            </span>
          </div>
        </div>

        {/* En Modo Goniómetro Óptico Libre: selector de articulación a la derecha */}
        {workMode === 'goniometer' && (
          <div className="higea-card" style={{ padding: '1.1rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0F172A' }}>
              Configuración de Goniómetro Óptico
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#475569', marginBottom: '0.28rem' }}>
                Articulación a evaluar
              </label>
              <select
                value={jointId}
                onChange={(e) => {
                  setJointId(e.target.value);
                  resetSessionMetrics();
                }}
                className="higea-input"
                style={{ padding: '0.5rem 0.72rem', fontSize: '0.82rem' }}
              >
                {TRACKABLE_JOINTS.map((j) => (
                  <option key={j.id} value={j.id}>{j.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#475569', marginBottom: '0.28rem' }}>
                Lateralidad
              </label>
              <select
                value={side}
                onChange={(e) => {
                  setSide(e.target.value);
                  resetSessionMetrics();
                }}
                className="higea-input"
                style={{ padding: '0.5rem 0.72rem', fontSize: '0.82rem' }}
              >
                <option value="Derecho">Derecho</option>
                <option value="Izquierdo">Izquierdo</option>
              </select>
            </div>

            <div style={{ padding: '0.75rem', borderRadius: '11px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15,23,42,0.08)', fontSize: '0.76rem', color: '#475569', lineHeight: 1.5 }}>
              <strong style={{ color: '#0F172A', display: 'block', marginBottom: '0.2rem' }}>Uso en consulta clínica</strong>
              Enfoca al paciente sin contacto físico, solicita el movimiento activo máximo y presiona <strong>«Guardar AROM»</strong> para enviarlo automáticamente al Goniómetro 3D e historial del expediente.
            </div>
          </div>
        )}
      </div>

      {/* Selector horizontal de toda la Rutina IA del paciente (para cambiar ejercicio en 1 clic durante la sesión) */}
      {workMode === 'guided' && exercises.length > 0 && (
        <div className="higea-card" style={{ padding: '1rem 1.15rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0F172A', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              <Dumbbell size={15} color="#0D9488" /> Rutina Asignada al Paciente — Haz clic para cambiar el Holograma 3D y la Bio-Cámara
            </span>
            <span style={{ fontSize: '0.74rem', fontWeight: 600, color: '#0F766E' }}>
              Completados en esta sesión: {completedExIds.length} / {exercises.length}
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.6rem' }}>
            {exercises.map((ex, idx) => {
              const isSel = idx === activeExIdx;
              const isDone = completedExIds.includes(ex.id || `idx-${idx}`);
              return (
                <button
                  key={ex.id || idx}
                  type="button"
                  onClick={() => setActiveExIdx(idx)}
                  style={{
                    textAlign: 'left',
                    padding: '0.7rem 0.85rem',
                    borderRadius: '12px',
                    border: isSel ? '1.5px solid #0D9488' : '1px solid rgba(15, 23, 42, 0.08)',
                    backgroundColor: isSel ? '#F4FAF9' : '#FFFFFF',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.22rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
                    <span style={{ fontSize: '0.7rem', fontWeight: 700, color: isSel ? '#0D9488' : '#64748B' }}>
                      EJERCICIO #{idx + 1}
                    </span>
                    {isDone && (
                      <span style={{ fontSize: '0.66rem', fontWeight: 700, color: '#047857', backgroundColor: 'rgba(16,185,129,0.14)', padding: '0.1rem 0.45rem', borderRadius: '999px' }}>
                        ✓ Completado
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.81rem', fontWeight: 600, color: '#0F172A' }}>{ex.name}</div>
                  <div style={{ fontSize: '0.72rem', color: '#64748B' }}>
                    {ex.target_joint} · {ex.sets} × {ex.reps} reps
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
