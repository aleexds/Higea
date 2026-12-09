/**
 * Utilidad clínica de Higea Nutrición:
 * 1. Genera una Lista de Supermercado Semanal Inteligente agrupada por pasillos a partir del plan de 5 tiempos.
 * 2. Exporta una hoja clínica institucional lista para Guardar como PDF o Imprimir (sin depender de popups bloqueados).
 */

const AISLE_DEFINITIONS = [
  {
    id: 'proteins',
    title: 'Proteínas Magras y Lácteos',
    accent: '#BE123C',
    bg: '#FFF1F2',
    regex: /pollo|pechuga|corvina|tilapia|pescado|salm[oó]n|at[uú]n|trucha|huevo|clara|yogur|queso|reques[oó]n|carne|bistec|lomito|pavo|tofu|leche|k[eé]fir/i,
  },
  {
    id: 'produce',
    title: 'Vegetales Frescos y Frutas',
    accent: '#047857',
    bg: '#ECFDF5',
    regex: /ensalada|espinaca|br[oó]coli|tomate|pepino|repollo|zanahoria|zucchini|calabac[ií]n|lechuga|ar[uú]gula|vainica|chayote|hongos|cebolla|culantro|perejil|lim[oó]n|fresa|manzana|ar[aá]ndano|banano|papaya|pi[nñ]a|sand[ií]a|pera|naranja|vegetal|verdura|fruta/i,
  },
  {
    id: 'carbs',
    title: 'Carbohidratos Complejos y Granos',
    accent: '#B45309',
    bg: '#FFFBEB',
    regex: /pinto|arroz|frijol|lenteja|garbanzo|camote|papa|yuca|avena|quinoa|pan|tostada|tortilla|pl[aá]tano|pasta|galleta|cereal/i,
  },
  {
    id: 'fats',
    title: 'Grasas Saludables, Semillas y Extras',
    accent: '#4D7C0F',
    bg: '#F7FEE7',
    regex: /aguacate|aceite|oliva|almendra|nuez|nueces|ch[ií]a|linaza|semilla|man[ií]|mara[nñ][oó]n|mantequilla|caf[eé]|t[eé]|infusi[oó]n|canela|romero|ajo/i,
  },
];

function cleanIngredientLabel(raw = '') {
  let s = String(raw || '').trim();
  // Quitar prefijos de porciones caseras o gramos para mostrar un ítem limpio de supermercado
  s = s.replace(/^(\d+(?:[.,/]\d+)?\s*(?:g|gr|gramos|ml|oz|cdta|cda|cucharada|cucharadas|cucharadita|cucharaditas|taza|tazas|porci[oó]n|porciones|rebanada|rebanadas|tajada|tajadas|unidad|unidades|pu[nñ]ado|pu[nñ]ados|filete|filetes)?\s*(?:de\s+)?)/i, '');
  s = s.replace(/^(un|una|medio|media|cuarto)\s+(?:de\s+)?/i, '');
  s = s.replace(/\s*\([^)]*\)/g, '');
  s = s.replace(/\s+(sin az[uú]car|al vapor|a la plancha|asado|asada|salteados|salteadas|cocido|cocida|natural|fresco|fresca|picado|picada|en agua)$/i, '');
  s = s.replace(/[.;]+$/, '').trim();
  if (!s || s.length < 3) return '';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function classifyAisle(itemText) {
  for (const aisle of AISLE_DEFINITIONS) {
    if (aisle.regex.test(itemText)) return aisle.id;
  }
  return 'fats';
}

export function buildCategorizedShoppingList(meals = [], extraHighlights = []) {
  const seen = new Set();
  const buckets = {
    proteins: [],
    produce: [],
    carbs: [],
    fats: [],
  };

  const pushRaw = (chunk, countMultiplier = 1) => {
    const label = cleanIngredientLabel(chunk);
    if (!label) return;
    const key = label.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (seen.has(key)) return;
    seen.add(key);
    const aisleId = classifyAisle(label);
    buckets[aisleId].push({
      id: `${aisleId}-${key.replace(/[^a-z0-9]/g, '').slice(0, 18)}-${buckets[aisleId].length}`,
      label,
      weeklyHint: countMultiplier > 1 ? `Base semanal (${countMultiplier}x)` : 'Para 5–7 días',
    });
  };

  // Extraer ingredientes de todos los tiempos de comida del plan
  (Array.isArray(meals) ? meals : []).forEach((meal) => {
    const text = String(meal?.foods || '');
    const tokens = text.split(/(?:,|\by\b|\bcon\b|\ben\b)/i);
    tokens.forEach((tok) => {
      if (tok.trim().length >= 3) pushRaw(tok);
    });
  });

  // Incorporar highlights adicionales sugeridos por la IA si no estaban duplicados
  (Array.isArray(extraHighlights) ? extraHighlights : []).forEach((h) => {
    String(h || '')
      .split(/(?:,|\by\b)/i)
      .forEach((tok) => pushRaw(tok));
  });

  return AISLE_DEFINITIONS.map((def) => ({
    ...def,
    items: buckets[def.id],
  })).filter((group) => group.items.length > 0);
}

function escapeHtml(str = '') {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function exportNutritionPlanToPrint({
  patient,
  doctorName = 'Especialista en Nutrición Clínica · Higea',
  nutritionRecord,
  meals = [],
  groupedShopping = [],
}) {
  const patientName = patient?.user?.full_name || 'Paciente Higea';
  const mrn = patient?.medical_record_number || 'N/D';
  const todayStr = new Date().toLocaleDateString('es-CR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const mealsHtml = meals
    .map(
      (m) => `
      <tr>
        <td style="font-weight:700; color:#0F766E; white-space:nowrap;">${escapeHtml(m.slot)}<br/><span style="font-weight:500; color:#64748B; font-size:10px;">${escapeHtml(m.time || '')}</span></td>
        <td>
          <div style="font-weight:700; color:#0F172A; margin-bottom:2px;">${escapeHtml(m.title)}</div>
          <div style="color:#334155; font-size:11px; line-height:1.45;">${escapeHtml(m.foods)}</div>
          ${m.clinical_note ? `<div style="color:#0F766E; font-size:10px; font-style:italic; margin-top:3px;">${escapeHtml(m.clinical_note)}</div>` : ''}
        </td>
        <td style="text-align:right; white-space:nowrap; font-weight:700; color:#0F172A;">${Number(m.kcal) || 0} kcal</td>
        <td style="font-size:10.5px; color:#334155; white-space:nowrap;">
          P: <strong>${Number(m.protein_g) || 0}g</strong> · C: <strong>${Number(m.carbs_g) || 0}g</strong><br/>
          G: <strong>${Number(m.fat_g) || 0}g</strong> · Fibra: <strong>${Number(m.fiber_g) || 0}g</strong>
        </td>
      </tr>`
    )
    .join('');

  const shoppingHtml = groupedShopping
    .map(
      (grp) => `
      <div class="shop-card">
        <div class="shop-title" style="color:${grp.accent}; border-bottom:1.5px solid ${grp.accent}33;">${escapeHtml(grp.title)}</div>
        <ul>
          ${grp.items.map((it) => `<li><span class="chk">☐</span> ${escapeHtml(it.label)}</li>`).join('')}
        </ul>
      </div>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Plan Nutricional Clínico — ${escapeHtml(patientName)}</title>
  <style>
    @page { size: A4; margin: 13mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #0F172A;
      margin: 0;
      padding: 0;
      font-size: 12px;
      line-height: 1.45;
      background: #FFFFFF;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2.5px solid #0D9488;
      padding-bottom: 10px;
      margin-bottom: 14px;
    }
    .brand { font-size: 20px; font-weight: 800; letter-spacing: 0.08em; color: #0F766E; }
    .sub { font-size: 10.5px; color: #475569; margin-top: 2px; }
    .meta { text-align: right; font-size: 11px; color: #334155; }
    .patient-box {
      background: #F4FAF9;
      border: 1px solid #CCFBF1;
      border-radius: 10px;
      padding: 10px 14px;
      margin-bottom: 12px;
      display: grid;
      grid-template-columns: 1.3fr 1fr;
      gap: 8px;
    }
    .kpis {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      gap: 7px;
      margin-bottom: 12px;
    }
    .kpi {
      border: 1px solid #E2E8F0;
      border-radius: 8px;
      padding: 7px 8px;
      text-align: center;
      background: #F8FAFC;
    }
    .kpi-lbl { font-size: 9.5px; color: #64748B; text-transform: uppercase; font-weight: 700; }
    .kpi-val { font-size: 14px; font-weight: 800; color: #0F172A; margin-top: 2px; }
    .alert {
      background: #FFFBEB;
      border: 1px solid #FDE68A;
      border-radius: 8px;
      padding: 8px 11px;
      color: #92400E;
      font-size: 11px;
      margin-bottom: 12px;
    }
    h2 {
      font-size: 13px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #0F766E;
      margin: 14px 0 7px 0;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 12px;
    }
    th {
      background: #0F766E;
      color: #FFFFFF;
      text-align: left;
      font-size: 10.5px;
      padding: 7px 8px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    td {
      border-bottom: 1px solid #E2E8F0;
      padding: 8px;
      vertical-align: top;
    }
    .shop-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      page-break-inside: avoid;
    }
    .shop-card {
      border: 1px solid #E2E8F0;
      border-radius: 9px;
      padding: 9px 11px;
      background: #FFFFFF;
    }
    .shop-title {
      font-weight: 800;
      font-size: 11px;
      padding-bottom: 4px;
      margin-bottom: 6px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .shop-card ul { list-style: none; margin: 0; padding: 0; }
    .shop-card li { font-size: 11px; color: #1E293B; padding: 2px 0; }
    .chk { color: #0D9488; font-weight: 700; margin-right: 4px; }
    .footer {
      margin-top: 18px;
      padding-top: 10px;
      border-top: 1px solid #CBD5E1;
      display: flex;
      justify-content: space-between;
      font-size: 10.5px;
      color: #475569;
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">HIGEA · NUTRICIÓN CLÍNICA</div>
      <div class="sub">Prescripción Dietaria Personalizada y Lista Semanal de Supermercado</div>
    </div>
    <div class="meta">
      <div><strong>Fecha:</strong> ${escapeHtml(todayStr)}</div>
      <div><strong>Expediente:</strong> ${escapeHtml(mrn)}</div>
    </div>
  </div>

  <div class="patient-box">
    <div>
      <div><strong>Paciente:</strong> ${escapeHtml(patientName)}</div>
      <div><strong>Objetivo clínico:</strong> ${escapeHtml(nutritionRecord?.primary_goal || 'Salud metabólica integral')}</div>
    </div>
    <div>
      <div><strong>Patrón dietario:</strong> ${escapeHtml(nutritionRecord?.dietary_pattern || 'Clínico balanceado')}</div>
      <div><strong>Alergias / intolerancias:</strong> ${escapeHtml(nutritionRecord?.allergies_intolerances || 'Ninguna registrada')}</div>
    </div>
  </div>

  <div class="kpis">
    <div class="kpi"><div class="kpi-lbl">Meta Diaria</div><div class="kpi-val">${Number(nutritionRecord?.kcal_target) || 1900} kcal</div></div>
    <div class="kpi"><div class="kpi-lbl">Proteína</div><div class="kpi-val">${Number(nutritionRecord?.protein_g) || 120} g</div></div>
    <div class="kpi"><div class="kpi-lbl">Carbos</div><div class="kpi-val">${Number(nutritionRecord?.carbs_g) || 195} g</div></div>
    <div class="kpi"><div class="kpi-lbl">Grasas</div><div class="kpi-val">${Number(nutritionRecord?.fat_g) || 65} g</div></div>
    <div class="kpi"><div class="kpi-lbl">Fibra</div><div class="kpi-val">${Number(nutritionRecord?.fiber_g) || 30} g</div></div>
    <div class="kpi"><div class="kpi-lbl">Hidratación</div><div class="kpi-val">${((Number(nutritionRecord?.water_ml_target) || 2400) / 1000).toFixed(1)} L</div></div>
  </div>

  ${nutritionRecord?.clinical_precautions ? `<div class="alert"><strong>Precauciones Clínicas:</strong> ${escapeHtml(nutritionRecord.clinical_precautions)}</div>` : ''}

  <h2>Plan Alimentario de ${meals.length} Tiempos</h2>
  <table>
    <thead>
      <tr>
        <th style="width:15%;">Tiempo</th>
        <th style="width:55%;">Platillo e Ingredientes (Plato 25 cm)</th>
        <th style="width:12%; text-align:right;">Energía</th>
        <th style="width:18%;">Macros</th>
      </tr>
    </thead>
    <tbody>${mealsHtml}</tbody>
  </table>

  ${groupedShopping.length > 0 ? `<h2>Lista de Supermercado Semanal Inteligente</h2><div class="shop-grid">${shoppingHtml}</div>` : ''}

  <div class="footer">
    <div><strong>Profesional tratante:</strong> ${escapeHtml(doctorName)}</div>
    <div>Documento clínico generado por Higea Costa Rica · Guardar como PDF o imprimir</div>
  </div>
</body>
</html>`;

  // Imprimir vía iframe oculto para evitar bloqueadores de ventanas emergentes
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();

  setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 1500);
  }, 250);
}
