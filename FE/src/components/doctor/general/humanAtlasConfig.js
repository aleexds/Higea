/**
 * Configuración del Atlas Anatómico Humano 3D Clínico de Higea (15 sistemas, Masculino y Femenino)
 * Basado en mallas médicas reales: BodyParts3D (skeleton.glb, muscles.glb) + NIH Human Reference Atlas (VH_M / VH_F).
 */

export const ORGAN_SYSTEMS = [
  { key: 'cardiovascular', label: 'Cardiovascular', organ: 'Corazón, Arterias y Venas' },
  { key: 'respiratory', label: 'Respiratorio', organ: 'Pulmones, Tráquea y Laringe' },
  { key: 'gastrointestinal', label: 'Gastrointestinal', organ: 'Hígado, Páncreas e Intestinos' },
  { key: 'renal_metabolic', label: 'Renal y Metabólico', organ: 'Riñones, Uréteres y Endocrino' },
  { key: 'neurological', label: 'Neurológico', organ: 'Encéfalo, Médula y Sensorial' },
  { key: 'musculoskeletal', label: 'Musculoesquelético', organ: 'Esqueleto, Músculos y Conectivo' },
];

export const ATLAS_SYSTEMS = [
  {
    id: 'skeleton',
    label: 'Esqueleto',
    clinicalKey: 'musculoskeletal',
    color: '#D6CEBC',
    dot: '#B8AD94',
    pieces: 242,
    defaultOn: true,
    explodeRadial: 0.42,
    explodeZ: -0.14,
  },
  {
    id: 'muscles',
    label: 'Músculos',
    clinicalKey: 'musculoskeletal',
    color: '#C05A4B',
    dot: '#C05A4B',
    pieces: 177,
    defaultOn: true,
    explodeRadial: 0.88,
    explodeZ: 0.22,
  },
  {
    id: 'heart',
    label: 'Corazón',
    clinicalKey: 'cardiovascular',
    color: '#C83748',
    dot: '#E11D48',
    pieces: 14,
    defaultOn: true,
    explodeRadial: 0.32,
    explodeZ: 0.36,
  },
  {
    id: 'arteries',
    label: 'Arterias',
    clinicalKey: 'cardiovascular',
    color: '#DC2626',
    dot: '#DC2626',
    pieces: 47,
    defaultOn: false,
    explodeRadial: 0.56,
    explodeZ: 0.28,
  },
  {
    id: 'veins',
    label: 'Venas',
    clinicalKey: 'cardiovascular',
    color: '#2563EB',
    dot: '#2563EB',
    pieces: 57,
    defaultOn: false,
    explodeRadial: 0.62,
    explodeZ: 0.16,
  },
  {
    id: 'nervous',
    label: 'Sistema nervioso',
    clinicalKey: 'neurological',
    color: '#EAB308',
    dot: '#CA8A04',
    pieces: 313,
    defaultOn: false,
    explodeRadial: 0.45,
    explodeZ: -0.26,
  },
  {
    id: 'respiratory',
    label: 'Respiratorio',
    clinicalKey: 'respiratory',
    color: '#D8838D',
    dot: '#EC4899',
    pieces: 68,
    defaultOn: true,
    explodeRadial: 0.48,
    explodeZ: 0.14,
  },
  {
    id: 'digestive',
    label: 'Digestivo',
    clinicalKey: 'gastrointestinal',
    color: '#C99770',
    dot: '#B45309',
    pieces: 51,
    defaultOn: true,
    explodeRadial: 0.50,
    explodeZ: 0.32,
  },
  {
    id: 'urinary',
    label: 'Urinario',
    clinicalKey: 'renal_metabolic',
    color: '#A85546',
    dot: '#9A3412',
    pieces: 79,
    defaultOn: true,
    explodeRadial: 0.46,
    explodeZ: -0.18,
  },
  {
    id: 'lymphatic',
    label: 'Linfático',
    clinicalKey: 'renal_metabolic',
    color: '#2E9E6B',
    dot: '#10B981',
    pieces: 18,
    defaultOn: false,
    explodeRadial: 0.58,
    explodeZ: -0.05,
  },
  {
    id: 'endocrine',
    label: 'Endocrino',
    clinicalKey: 'renal_metabolic',
    color: '#9333EA',
    dot: '#9333EA',
    pieces: 12,
    defaultOn: false,
    explodeRadial: 0.44,
    explodeZ: 0.12,
  },
  {
    id: 'reproductive',
    label: 'Reproductor',
    clinicalKey: 'renal_metabolic',
    color: '#DB2777',
    dot: '#DB2777',
    pieces: 21,
    defaultOn: false,
    explodeRadial: 0.48,
    explodeZ: 0.25,
  },
  {
    id: 'sensory',
    label: 'Órganos sensoriales',
    clinicalKey: 'neurological',
    color: '#0284C7',
    dot: '#0284C7',
    pieces: 14,
    defaultOn: false,
    explodeRadial: 0.40,
    explodeZ: 0.38,
  },
  {
    id: 'connective',
    label: 'Tejido conectivo',
    clinicalKey: 'musculoskeletal',
    color: '#94A3B8',
    dot: '#64748B',
    pieces: 63,
    defaultOn: false,
    explodeRadial: 0.38,
    explodeZ: -0.10,
  },
  {
    id: 'surface',
    label: 'Superficie del cuerpo',
    clinicalKey: 'musculoskeletal',
    color: '#E5C3AC',
    dot: '#D4A383',
    pieces: 2,
    defaultOn: false,
    explodeRadial: 1.05,
    explodeZ: 0.42,
  },
];

export const ATLAS_PRESETS = {
  all: ATLAS_SYSTEMS.reduce((acc, s) => ({ ...acc, [s.id]: s.id !== 'surface' }), {}),
  skeleton: ATLAS_SYSTEMS.reduce((acc, s) => ({ ...acc, [s.id]: s.id === 'skeleton' }), {}),
  organs: ATLAS_SYSTEMS.reduce(
    (acc, s) => ({
      ...acc,
      [s.id]: ['heart', 'respiratory', 'digestive', 'urinary', 'lymphatic', 'endocrine', 'reproductive'].includes(s.id),
    }),
    {}
  ),
  vascular: ATLAS_SYSTEMS.reduce(
    (acc, s) => ({ ...acc, [s.id]: ['heart', 'arteries', 'veins', 'skeleton'].includes(s.id) }),
    {}
  ),
  clinical: ATLAS_SYSTEMS.reduce((acc, s) => ({ ...acc, [s.id]: Boolean(s.defaultOn) }), {}),
};

/**
 * Formatea nombres crudos de BodyParts3D / NIH HuBMAP a nombres anatómicos legibles.
 */
export function formatAnatomyLabel(rawName = '') {
  return String(rawName || 'Estructura anatómica')
    .replace(/^VH_[MF]_/i, '')
    .replace(/^Allen_/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\bL\b/g, '(Izq.)')
    .replace(/\bR\b/g, '(Der.)')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\w/, (c) => c.toUpperCase());
}
