import React, { useEffect, useMemo, useState } from 'react';
import {
  Sparkles,
  Save,
  CheckCircle2,
  AlertCircle,
  Utensils,
  ShoppingBasket,
  ShieldAlert,
  Printer,
  CheckSquare,
  Square,
} from 'lucide-react';
import NutritionPlate3DCanvas from './NutritionPlate3DCanvas';
import { clinicalApi } from '../../../services/clinicalApi';
import { buildCategorizedShoppingList, exportNutritionPlanToPrint } from '../../../utils/nutritionPlanExport';

export default function NutritionMealPlan3DPanel({
  patients = [],
  selectedPatientId,
  onSelectPatient,
  nutritionRecord,
  onSaveRecord,
  saving = false,
  doctorName = 'Lic. en Nutrición Clínica · Higea',
}) {
  const meals = nutritionRecord?.meal_plan || [];
  const [activeMealIdx, setActiveMealIdx] = useState(0);
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [shoppingList, setShoppingList] = useState([]);
  const [showShoppingPanel, setShowShoppingPanel] = useState(false);
  const [checkedItems, setCheckedItems] = useState({});
  const [generating, setGenerating] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    setActiveMealIdx(0);
    setShoppingList([]);
    setCheckedItems({});
    setFeedback(null);
  }, [selectedPatientId]);

  const activePatient = useMemo(
    () => patients.find((p) => Number(p.id) === Number(selectedPatientId)) || null,
    [patients, selectedPatientId]
  );

  const groupedShopping = useMemo(
    () => buildCategorizedShoppingList(meals, shoppingList),
    [meals, shoppingList]
  );

  const totalShoppingCount = useMemo(
    () => groupedShopping.reduce((acc, g) => acc + g.items.length, 0),
    [groupedShopping]
  );

  const toggleCheckItem = (id) => {
    setCheckedItems((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handlePrintPdf = () => {
    if (!nutritionRecord || meals.length === 0) {
      setFeedback({ type: 'error', text: 'Genera o asigna primero un plan de comidas para exportar el PDF clínico.' });
      return;
    }
    exportNutritionPlanToPrint({
      patient: activePatient,
      doctorName,
      nutritionRecord,
      meals,
      groupedShopping,
    });
  };

  const activeMeal = useMemo(
    () => (meals.length > 0 ? meals[Math.min(activeMealIdx, meals.length - 1)] : null),
    [meals, activeMealIdx]
  );

  const patchField = (patch) => {
    if (!nutritionRecord) return;
    onSaveRecord({ ...nutritionRecord, ...patch }, false);
  };

  const handleGenerateAiPlan = async () => {
    if (!selectedPatientId || !nutritionRecord) return;
    setGenerating(true);
    setFeedback(null);
    try {
      const res = await clinicalApi.runNutritionMealPlanner({
        patient_id: selectedPatientId,
        primary_goal: nutritionRecord.primary_goal || '',
        dietary_pattern: nutritionRecord.dietary_pattern || 'Mediterránea balanceada',
        kcal_target: nutritionRecord.kcal_target || 1900,
        protein_g: nutritionRecord.protein_g || 120,
        carbs_g: nutritionRecord.carbs_g || 195,
        fat_g: nutritionRecord.fat_g || 65,
        fiber_g: nutritionRecord.fiber_g || 30,
        water_ml_target: nutritionRecord.water_ml_target || 2400,
        allergies_intolerances: nutritionRecord.allergies_intolerances || '',
        clinical_notes: clinicalNotes,
      });
      const out = res?.data || res || {};
      const nextMeals = Array.isArray(out.meals) ? out.meals : [];
      setShoppingList(Array.isArray(out.shopping_highlights) ? out.shopping_highlights : []);
      setActiveMealIdx(0);
      await onSaveRecord(
        {
          ...nutritionRecord,
          ai_nutrition_summary: out.ai_nutrition_summary || nutritionRecord.ai_nutrition_summary,
          clinical_precautions: out.clinical_precautions || nutritionRecord.clinical_precautions,
          meal_plan: nextMeals,
        },
        false
      );
      setFeedback({
        type: 'success',
        text: `Plan clínico de ${nextMeals.length} tiempos generado por IA (${out.ai_model || 'DeepSeek'}) y guardado automáticamente en el expediente MySQL.`,
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo generar el plan alimentario con IA.' });
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveMacros = async () => {
    if (!nutritionRecord) return;
    const ok = await onSaveRecord(nutritionRecord, true);
    setFeedback(
      ok
        ? { type: 'success', text: 'Metas calóricas, macronutrientes y plan alimentario guardados en MySQL.' }
        : { type: 'error', text: 'No se pudo guardar el plan alimentario.' }
    );
  };

  const totalPlanKcal = useMemo(
    () => meals.reduce((acc, m) => acc + (Number(m.kcal) || 0), 0),
    [meals]
  );

  const defaultPlateSplit = useMemo(() => {
    const p = Number(nutritionRecord?.protein_g) || 120;
    const c = Number(nutritionRecord?.carbs_g) || 195;
    const f = Number(nutritionRecord?.fat_g) || 65;
    const total = p * 4 + c * 4 + f * 9 || 1800;
    return {
      vegetables: 40,
      protein: Math.round(((p * 4) / total) * 60),
      carbs: Math.round(((c * 4) / total) * 60),
      fats: Math.max(6, Math.round(((f * 9) / total) * 40)),
    };
  }, [nutritionRecord]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      {/* Barra superior */}
      <div className="higea-card" style={{ padding: '1rem 1.2rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.85rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <label htmlFor="nut-meal-patient" style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0F172A' }}>
            Paciente activo:
          </label>
          <select
            id="nut-meal-patient"
            value={selectedPatientId || ''}
            onChange={(e) => onSelectPatient(Number(e.target.value))}
            className="higea-input"
            style={{ width: 'auto', minWidth: '240px', padding: '0.48rem 0.85rem', fontSize: '0.84rem' }}
          >
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.user?.full_name || `Paciente #${p.id}`} · {p.medical_record_number || ''}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            disabled={meals.length === 0}
            onClick={() => setShowShoppingPanel((s) => !s)}
            className="btn-ghost-light"
            style={{
              padding: '0.54rem 0.9rem',
              fontSize: '0.8rem',
              ...(showShoppingPanel ? { borderColor: '#0D9488', color: '#0F766E', backgroundColor: '#F4FAF9' } : {}),
            }}
          >
            <ShoppingBasket size={14} /> Lista Súper ({totalShoppingCount})
          </button>
          <button
            type="button"
            disabled={meals.length === 0}
            onClick={handlePrintPdf}
            className="btn-ghost-light"
            style={{ padding: '0.54rem 0.9rem', fontSize: '0.8rem', borderColor: 'rgba(13,148,136,0.32)', color: '#0F766E' }}
          >
            <Printer size={14} /> Exportar Plan PDF
          </button>
          <button type="button" disabled={saving || !nutritionRecord} onClick={handleSaveMacros} className="btn-ghost-light" style={{ padding: '0.54rem 0.95rem', fontSize: '0.8rem' }}>
            <Save size={14} /> {saving ? 'Guardando...' : 'Guardar Metas'}
          </button>
          <button type="button" disabled={generating || !nutritionRecord} onClick={handleGenerateAiPlan} className="btn-primary" style={{ padding: '0.56rem 1.15rem', fontSize: '0.82rem' }}>
            <Sparkles size={15} />
            {generating ? 'Diseñando menú con IA...' : 'Generar Plan 5 Tiempos con IA'}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          style={{
            padding: '0.8rem 1rem',
            borderRadius: '13px',
            backgroundColor: feedback.type === 'error' ? 'rgba(239,68,68,0.08)' : 'rgba(13,148,136,0.1)',
            border: feedback.type === 'error' ? '1px solid rgba(239,68,68,0.25)' : '1px solid rgba(13,148,136,0.24)',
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

      {/* Grid: Plato 3D Interactivo + Metas de Macros y Generador IA */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: '1.2rem', alignItems: 'start' }}>
        {/* Columna izquierda: Plato Clínico 3D sincronizado con el tiempo de comida activo */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <NutritionPlate3DCanvas
            plateSplit={activeMeal?.plate_split || defaultPlateSplit}
            waterMlTarget={nutritionRecord?.water_ml_target || 2400}
            kcal={activeMeal?.kcal || Math.round((nutritionRecord?.kcal_target || 1900) / 3.5)}
            mealLabel={activeMeal ? `${activeMeal.slot} · ${activeMeal.time}` : 'Distribución Diaria'}
            mealTitle={activeMeal?.title || ''}
            mealFoods={activeMeal?.foods || ''}
            height={415}
          />

          {activeMeal && (
            <div className="higea-card" style={{ padding: '1.05rem 1.15rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem' }}>
                <span style={{ fontSize: '0.73rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase' }}>
                  {activeMeal.slot} · {activeMeal.time}
                </span>
                <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '0.16rem 0.55rem', borderRadius: '999px', backgroundColor: 'rgba(13,148,136,0.12)', color: '#0F766E' }}>
                  Carga glucémica: {activeMeal.glycemic_load || 'Baja'}
                </span>
              </div>
              <strong style={{ fontSize: '0.96rem', color: '#0F172A' }}>{activeMeal.title}</strong>
              <p style={{ margin: 0, fontSize: '0.81rem', color: '#334155', lineHeight: 1.55 }}>{activeMeal.foods}</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginTop: '0.2rem' }}>
                <span style={{ fontSize: '0.73rem', fontWeight: 700, color: '#0F172A', backgroundColor: '#F1F5F9', padding: '0.2rem 0.55rem', borderRadius: '8px' }}>
                  {activeMeal.kcal} kcal
                </span>
                <span style={{ fontSize: '0.73rem', fontWeight: 600, color: '#BE123C', backgroundColor: '#FFF1F2', padding: '0.2rem 0.55rem', borderRadius: '8px' }}>
                  Proteína {activeMeal.protein_g} g
                </span>
                <span style={{ fontSize: '0.73rem', fontWeight: 600, color: '#B45309', backgroundColor: '#FFFBEB', padding: '0.2rem 0.55rem', borderRadius: '8px' }}>
                  Carbs {activeMeal.carbs_g} g
                </span>
                <span style={{ fontSize: '0.73rem', fontWeight: 600, color: '#4D7C0F', backgroundColor: '#F7FEE7', padding: '0.2rem 0.55rem', borderRadius: '8px' }}>
                  Grasas {activeMeal.fat_g} g
                </span>
                <span style={{ fontSize: '0.73rem', fontWeight: 600, color: '#047857', backgroundColor: '#ECFDF5', padding: '0.2rem 0.55rem', borderRadius: '8px' }}>
                  Fibra {activeMeal.fiber_g} g
                </span>
              </div>
              {activeMeal.clinical_note && (
                <div style={{ fontSize: '0.76rem', color: '#0F766E', marginTop: '0.2rem', fontStyle: 'italic' }}>
                  {activeMeal.clinical_note}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Columna derecha: Metas Diarias + Indicaciones IA + Lista de Tiempos de Comida */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
          <div className="higea-card" style={{ padding: '1.15rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
              <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0F172A' }}>
                Prescripción Diaria de Calorías y Macronutrientes
              </span>
              {totalPlanKcal > 0 && (
                <span style={{ fontSize: '0.73rem', fontWeight: 600, color: '#0F766E' }}>
                  Menú actual suma: {totalPlanKcal} kcal
                </span>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.6rem' }}>
              {[
                { key: 'kcal_target', lbl: 'Meta Kcal/día' },
                { key: 'protein_g', lbl: 'Proteína (g)' },
                { key: 'carbs_g', lbl: 'Carbohidratos (g)' },
                { key: 'fat_g', lbl: 'Grasas (g)' },
                { key: 'fiber_g', lbl: 'Fibra (g)' },
                { key: 'water_ml_target', lbl: 'Agua (ml/día)' },
              ].map((m) => (
                <div key={m.key}>
                  <label style={{ display: 'block', fontSize: '0.71rem', fontWeight: 600, color: '#475569', marginBottom: '0.2rem' }}>
                    {m.lbl}
                  </label>
                  <input
                    type="number"
                    value={nutritionRecord?.[m.key] ?? 0}
                    onChange={(e) => patchField({ [m.key]: Number(e.target.value) })}
                    className="higea-input"
                    style={{ padding: '0.44rem 0.62rem', fontSize: '0.82rem' }}
                  />
                </div>
              ))}
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.73rem', fontWeight: 600, color: '#475569', marginBottom: '0.22rem' }}>
                Preferencias / indicaciones especiales para el generador IA
              </label>
              <input
                type="text"
                value={clinicalNotes}
                onChange={(e) => setClinicalNotes(e.target.value)}
                placeholder="Ej. Sin mariscos, almuerzos fáciles de llevar a la oficina, incluir meriendas rápidas..."
                className="higea-input"
                style={{ padding: '0.48rem 0.75rem', fontSize: '0.8rem' }}
              />
            </div>

            {nutritionRecord?.clinical_precautions && (
              <div style={{ padding: '0.68rem 0.85rem', borderRadius: '11px', backgroundColor: '#FFFBEB', border: '1px solid rgba(245,158,11,0.3)', fontSize: '0.76rem', color: '#92400E', display: 'flex', gap: '0.42rem', alignItems: 'flex-start' }}>
                <ShieldAlert size={15} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
                <span>{nutritionRecord.clinical_precautions}</span>
              </div>
            )}
          </div>

          {/* Tiempos de comida del plan asignado */}
          <div className="higea-card" style={{ padding: '1.15rem', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#0F172A', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <Utensils size={15} color="#0D9488" /> Plan de Comidas del Paciente ({meals.length})
              </span>
              <span style={{ fontSize: '0.71rem', color: '#64748B' }}>Haz clic para ver en Plato 3D</span>
            </div>

            {meals.length === 0 ? (
              <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748B' }}>
                Aún no hay un menú asignado. Haz clic en «Generar Plan 5 Tiempos con IA» para crearlo y guardarlo.
              </p>
            ) : (
              meals.map((m, idx) => {
                const isSel = idx === activeMealIdx;
                return (
                  <button
                    key={m.id || idx}
                    type="button"
                    onClick={() => setActiveMealIdx(idx)}
                    style={{
                      textAlign: 'left',
                      padding: '0.72rem 0.85rem',
                      borderRadius: '12px',
                      border: isSel ? '1.5px solid #0D9488' : '1px solid rgba(15,23,42,0.08)',
                      backgroundColor: isSel ? '#F4FAF9' : '#FFFFFF',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.6rem',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#0D9488' }}>
                        {m.slot} · {m.time}
                      </div>
                      <div style={{ fontSize: '0.83rem', fontWeight: 600, color: '#0F172A', marginTop: '0.08rem' }}>
                        {m.title}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#64748B', marginTop: '0.1rem' }}>
                        P {m.protein_g}g · C {m.carbs_g}g · G {m.fat_g}g · Fibra {m.fiber_g}g
                      </div>
                    </div>
                    <span className="higea-tabular" style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0F766E', flexShrink: 0 }}>
                      {m.kcal} kcal
                    </span>
                  </button>
                );
              })
            )}

            {shoppingList.length > 0 && (
              <div style={{ marginTop: '0.35rem', padding: '0.7rem 0.85rem', borderRadius: '11px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15,23,42,0.08)' }}>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#0F172A', marginBottom: '0.35rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <ShoppingBasket size={14} color="#0D9488" /> Lista Clave de Compras IA
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                  {shoppingList.map((item, i) => (
                    <span key={i} style={{ fontSize: '0.72rem', padding: '0.18rem 0.55rem', borderRadius: '999px', backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', color: '#334155' }}>
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      {/* Lista de Supermercado Semanal Inteligente (agrupada por pasillos + lista para imprimir) */}
      {(showShoppingPanel || shoppingList.length > 0) && groupedShopping.length > 0 && (
        <div className="higea-card" style={{ padding: '1.2rem 1.3rem', display: 'flex', flexDirection: 'column', gap: '0.9rem', borderColor: 'rgba(13,148,136,0.28)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.6rem' }}>
            <div>
              <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.02rem', fontWeight: 600, color: '#0F172A', display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                <ShoppingBasket size={17} color="#0D9488" /> Lista de Supermercado Semanal Inteligente
              </h3>
              <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.76rem', color: '#64748B' }}>
                Extraída automáticamente de los {meals.length} tiempos del plan activo de {activePatient?.user?.full_name || 'el paciente'} ({totalShoppingCount} ingredientes clasificados por pasillo).
              </p>
            </div>
            <button type="button" onClick={handlePrintPdf} className="btn-primary" style={{ padding: '0.46rem 0.95rem', fontSize: '0.78rem' }}>
              <Printer size={14} /> Imprimir / Guardar PDF Clínico
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '0.85rem' }}>
            {groupedShopping.map((group) => (
              <div
                key={group.id}
                style={{
                  padding: '0.85rem 0.95rem',
                  borderRadius: '13px',
                  backgroundColor: '#F8FAFC',
                  border: `1px solid ${group.accent}28`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.45rem',
                }}
              >
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: group.accent, textTransform: 'uppercase', letterSpacing: '0.04em', paddingBottom: '0.3rem', borderBottom: `1px solid ${group.accent}22` }}>
                  {group.title} ({group.items.length})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.32rem' }}>
                  {group.items.map((item) => {
                    const isChecked = Boolean(checkedItems[item.id]);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleCheckItem(item.id)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.45rem',
                          textAlign: 'left',
                          padding: '0.24rem 0.35rem',
                          borderRadius: '7px',
                          border: 'none',
                          backgroundColor: isChecked ? 'rgba(13,148,136,0.08)' : 'transparent',
                          color: isChecked ? '#64748B' : '#1E293B',
                          textDecoration: isChecked ? 'line-through' : 'none',
                          fontSize: '0.79rem',
                          fontWeight: 500,
                          cursor: 'pointer',
                        }}
                      >
                        {isChecked ? <CheckSquare size={14} color="#0D9488" /> : <Square size={14} color="#94A3B8" />}
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
