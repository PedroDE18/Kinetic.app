import { LabPanel } from '../types';

export type BiomarkerCategory =
  | 'Hemograma'
  | 'Leucograma'
  | 'Plaquetograma'
  | 'Inflamatório'
  | 'Renal & Hepático'
  | 'Lipídios'
  | 'Metabólico'
  | 'Tireoide & Hormônios'
  | 'Vitaminas, Minerais & Ferro'
  | 'Urina Tipo I';

export interface BiomarkerDefinition {
  key: string;
  label: string;
  unit: string;
  category: BiomarkerCategory;
  refLow?: number;
  refHigh?: number;
}

export const BIOMARKER_CATALOG: BiomarkerDefinition[] = [
  // Hemograma
  { key: 'erythrocytes', label: 'Eritrócitos', unit: '10⁶/mm³', category: 'Hemograma', refLow: 4.3, refHigh: 5.7 },
  { key: 'hemoglobin', label: 'Hemoglobina', unit: 'g/dL', category: 'Hemograma', refLow: 13.5, refHigh: 17.5 },
  { key: 'hematocrit', label: 'Hematócrito', unit: '%', category: 'Hemograma', refLow: 40, refHigh: 52 },
  { key: 'hcm', label: 'HCM', unit: 'pg', category: 'Hemograma', refLow: 27, refHigh: 32 },
  { key: 'vcm', label: 'VCM', unit: 'fL', category: 'Hemograma', refLow: 80, refHigh: 100 },
  { key: 'chcm', label: 'CHCM', unit: 'g/dL', category: 'Hemograma', refLow: 32, refHigh: 36 },
  { key: 'rdw', label: 'RDW', unit: '%', category: 'Hemograma', refLow: 11.5, refHigh: 14.5 },

  // Leucograma
  { key: 'leukocytes', label: 'Leucócitos', unit: '/mm³', category: 'Leucograma', refLow: 4000, refHigh: 11000 },
  { key: 'neutrophils', label: 'Neutrófilos', unit: '/µL', category: 'Leucograma', refLow: 1800, refHigh: 7700 },
  { key: 'neutrophilsPct', label: 'Neutrófilos (%)', unit: '%', category: 'Leucograma', refLow: 40, refHigh: 70 },
  { key: 'eosinophils', label: 'Eosinófilos', unit: '/µL', category: 'Leucograma', refLow: 20, refHigh: 500 },
  { key: 'eosinophilsPct', label: 'Eosinófilos (%)', unit: '%', category: 'Leucograma', refLow: 1, refHigh: 5 },
  { key: 'basophils', label: 'Basófilos', unit: '/µL', category: 'Leucograma', refLow: 0, refHigh: 150 },
  { key: 'basophilsPct', label: 'Basófilos (%)', unit: '%', category: 'Leucograma', refLow: 0, refHigh: 2 },
  { key: 'lymphocytes', label: 'Linfócitos', unit: '/µL', category: 'Leucograma', refLow: 1000, refHigh: 4000 },
  { key: 'lymphocytesPct', label: 'Linfócitos (%)', unit: '%', category: 'Leucograma', refLow: 20, refHigh: 45 },
  { key: 'monocytes', label: 'Monócitos', unit: '/µL', category: 'Leucograma', refLow: 200, refHigh: 900 },
  { key: 'monocytesPct', label: 'Monócitos (%)', unit: '%', category: 'Leucograma', refLow: 2, refHigh: 10 },

  // Plaquetograma
  { key: 'platelets', label: 'Plaquetas', unit: '×10³/µL', category: 'Plaquetograma', refLow: 150, refHigh: 450 },
  { key: 'vpm', label: 'VPM', unit: 'fL', category: 'Plaquetograma', refLow: 7.5, refHigh: 11.5 },

  // Inflamatório & Índices Imunes
  { key: 'nlr', label: 'NLR', unit: 'ratio', category: 'Inflamatório', refLow: 0.8, refHigh: 3.0 },
  { key: 'mhr', label: 'MHR', unit: 'ratio', category: 'Inflamatório', refHigh: 1.2 },
  { key: 'plr', label: 'PLR', unit: 'ratio', category: 'Inflamatório', refLow: 50, refHigh: 150 },
  { key: 'sii', label: 'SII', unit: '×10³/µL', category: 'Inflamatório', refHigh: 600 },
  { key: 'esr', label: 'VHS', unit: 'mm', category: 'Inflamatório', refHigh: 15 },
  { key: 'crp', label: 'hs-CRP (PCR)', unit: 'mg/L', category: 'Inflamatório', refHigh: 3.0 },
  { key: 'tnfAlpha', label: 'TNF-α', unit: 'pg/mL', category: 'Inflamatório', refHigh: 8.1 },
  { key: 'il6', label: 'IL-6', unit: 'pg/mL', category: 'Inflamatório', refHigh: 7.0 },
  { key: 'fibrinogen', label: 'Fibrinogênio', unit: 'mg/dL', category: 'Inflamatório', refLow: 200, refHigh: 400 },

  // Renal & Hepático
  { key: 'urea', label: 'Uréia', unit: 'mg/dL', category: 'Renal & Hepático', refLow: 15, refHigh: 45 },
  { key: 'creatinine', label: 'Creatinina', unit: 'mg/dL', category: 'Renal & Hepático', refLow: 0.7, refHigh: 1.3 },
  { key: 'ureaCreatinineRatio', label: 'Razão U/C', unit: 'ratio', category: 'Renal & Hepático', refLow: 20, refHigh: 40 },
  { key: 'egfr', label: 'eGFR', unit: 'mL/min/1.73m²', category: 'Renal & Hepático', refLow: 90 },
  { key: 'uricAcid', label: 'Ácido Úrico', unit: 'mg/dL', category: 'Renal & Hepático', refLow: 3.4, refHigh: 7.0 },
  { key: 'ast', label: 'TGO (AST)', unit: 'U/L', category: 'Renal & Hepático', refHigh: 40 },
  { key: 'alt', label: 'TGP (ALT)', unit: 'U/L', category: 'Renal & Hepático', refHigh: 41 },
  { key: 'deRitis', label: 'Razão de Ritis (AST/ALT)', unit: 'ratio', category: 'Renal & Hepático', refLow: 0.8, refHigh: 1.2 },
  { key: 'apri', label: 'APRI', unit: 'index', category: 'Renal & Hepático', refHigh: 0.5 },
  { key: 'ggt', label: 'GGT', unit: 'U/L', category: 'Renal & Hepático', refHigh: 60 },
  { key: 'alp', label: 'FAL (Fosfatase Alcalina)', unit: 'U/L', category: 'Renal & Hepático', refLow: 40, refHigh: 130 },
  { key: 'bilirubinTotal', label: 'Bilirrubina Total (BT)', unit: 'mg/dL', category: 'Renal & Hepático', refHigh: 1.2 },
  { key: 'bilirubinDirect', label: 'Bilirrubina Direta (BD)', unit: 'mg/dL', category: 'Renal & Hepático', refHigh: 0.3 },
  { key: 'bilirubinIndirect', label: 'Bilirrubina Indireta (BI)', unit: 'mg/dL', category: 'Renal & Hepático', refHigh: 0.8 },

  // Lipídios
  { key: 'totalCholesterol', label: 'Colesterol Total', unit: 'mg/dL', category: 'Lipídios', refHigh: 190 },
  { key: 'hdl', label: 'HDL', unit: 'mg/dL', category: 'Lipídios', refLow: 40 },
  { key: 'nonHdl', label: 'Não-HDL', unit: 'mg/dL', category: 'Lipídios', refHigh: 130 },
  { key: 'ldl', label: 'LDL', unit: 'mg/dL', category: 'Lipídios', refHigh: 130 },
  { key: 'vldl', label: 'VLDL', unit: 'mg/dL', category: 'Lipídios', refHigh: 30 },
  { key: 'triglycerides', label: 'Triglicerídeos', unit: 'mg/dL', category: 'Lipídios', refHigh: 150 },
  { key: 'apoB', label: 'ApoB', unit: 'mg/dL', category: 'Lipídios', refHigh: 90 },
  { key: 'framingham', label: 'Framingham', unit: 'score', category: 'Lipídios' },
  { key: 'framinghamLpa', label: 'Framingham c/ Lp(a)', unit: 'score', category: 'Lipídios' },
  { key: 'castelli1', label: 'Castelli I', unit: 'ratio', category: 'Lipídios', refHigh: 4.5 },
  { key: 'castelli2', label: 'Castelli II', unit: 'ratio', category: 'Lipídios', refHigh: 3.0 },
  { key: 'icl', label: 'ICL', unit: 'ratio', category: 'Lipídios' },
  { key: 'tgHdl', label: 'TG / HDL', unit: 'ratio', category: 'Lipídios', refHigh: 2.0 },
  { key: 'iap', label: 'IAP (AIP)', unit: 'index', category: 'Lipídios', refHigh: 0.11 },

  // Metabólico
  { key: 'glucose', label: 'Glicose Jejum', unit: 'mg/dL', category: 'Metabólico', refLow: 70, refHigh: 99 },
  { key: 'hba1c', label: 'HbA1c', unit: '%', category: 'Metabólico', refLow: 4.0, refHigh: 5.6 },
  { key: 'insulin', label: 'Insulina', unit: 'µU/mL', category: 'Metabólico', refLow: 2.0, refHigh: 12.0 },
  { key: 'homaIr', label: 'HOMA-IR', unit: 'index', category: 'Metabólico', refHigh: 2.0 },

  // Tireoide & Hormônios
  { key: 'tsh', label: 'TSH', unit: 'µUI/mL', category: 'Tireoide & Hormônios', refLow: 0.4, refHigh: 4.5 },
  { key: 'freeT4', label: 'T4 Livre', unit: 'ng/dL', category: 'Tireoide & Hormônios', refLow: 0.8, refHigh: 1.8 },
  { key: 't3', label: 'T3', unit: 'ng/dL', category: 'Tireoide & Hormônios', refLow: 80, refHigh: 200 },
  { key: 'tshFt4Ratio', label: 'Razão TSH/T4', unit: 'ratio', category: 'Tireoide & Hormônios', refLow: 0.5, refHigh: 3.5 },
  { key: 'prolactin', label: 'Prolactina (PRL)', unit: 'µg/L', category: 'Tireoide & Hormônios', refLow: 2, refHigh: 18 },
  { key: 'testosterone', label: 'Testosterona Total', unit: 'ng/dL', category: 'Tireoide & Hormônios', refLow: 300, refHigh: 950 },
  { key: 'cortisol', label: 'Cortisol', unit: 'µg/L', category: 'Tireoide & Hormônios' },

  // Vitaminas, Minerais & Ferro
  { key: 'vitaminD', label: 'Vitamina D (25-OH)', unit: 'ng/mL', category: 'Vitaminas, Minerais & Ferro', refLow: 30, refHigh: 80 },
  { key: 'vitaminB12', label: 'Vitamina B12', unit: 'pg/mL', category: 'Vitaminas, Minerais & Ferro', refLow: 300, refHigh: 900 },
  { key: 'folate', label: 'Ácido Fólico', unit: 'ng/mL', category: 'Vitaminas, Minerais & Ferro', refLow: 4, refHigh: 20 },
  { key: 'sodium', label: 'Sódio (Na)', unit: 'mEq/L', category: 'Vitaminas, Minerais & Ferro', refLow: 135, refHigh: 145 },
  { key: 'potassium', label: 'Potássio (K)', unit: 'mEq/L', category: 'Vitaminas, Minerais & Ferro', refLow: 3.5, refHigh: 5.1 },
  { key: 'magnesium', label: 'Magnésio (Mg)', unit: 'mEq/L', category: 'Vitaminas, Minerais & Ferro', refLow: 1.6, refHigh: 2.6 },
  { key: 'phosphorus', label: 'Fósforo (P)', unit: 'mEq/L', category: 'Vitaminas, Minerais & Ferro', refLow: 2.5, refHigh: 4.5 },
  { key: 'calciumTotal', label: 'Cálcio Total', unit: 'mg/dL', category: 'Vitaminas, Minerais & Ferro', refLow: 8.6, refHigh: 10.2 },
  { key: 'calciumIonized', label: 'Cálcio Iônico', unit: 'mmol/L', category: 'Vitaminas, Minerais & Ferro', refLow: 1.15, refHigh: 1.32 },
  { key: 'iron', label: 'Ferro (Fe)', unit: 'µg/dL', category: 'Vitaminas, Minerais & Ferro', refLow: 60, refHigh: 170 },
  { key: 'uibc', label: 'Capac. Latente Fe (UIBC)', unit: 'µg/dL', category: 'Vitaminas, Minerais & Ferro' },
  { key: 'tibc', label: 'Capac. Total Fe (TIBC)', unit: 'µg/dL', category: 'Vitaminas, Minerais & Ferro', refLow: 250, refHigh: 450 },
  { key: 'ferritin', label: 'Ferritina', unit: 'µg/L', category: 'Vitaminas, Minerais & Ferro', refLow: 30, refHigh: 300 },
  { key: 'rdwFerritin', label: 'RDW / Ferritina', unit: 'ratio', category: 'Vitaminas, Minerais & Ferro' },
  { key: 'transferrin', label: 'Transferrina', unit: 'mg/dL', category: 'Vitaminas, Minerais & Ferro', refLow: 200, refHigh: 360 },
  { key: 'transferrinSat', label: 'Saturação Transferrina', unit: '%', category: 'Vitaminas, Minerais & Ferro', refLow: 20, refHigh: 50 },
  { key: 'ck', label: 'CK (Creatinoquinase)', unit: 'U/L', category: 'Vitaminas, Minerais & Ferro', refHigh: 200 },

  // Urina Tipo I
  { key: 'urine_ph', label: 'Urina pH', unit: 'pH', category: 'Urina Tipo I', refLow: 5.0, refHigh: 7.5 },
  { key: 'urine_density', label: 'Urina Densidade', unit: 'g/mL', category: 'Urina Tipo I', refLow: 1.005, refHigh: 1.03 },
  { key: 'urine_protein', label: 'Urina Proteínas', unit: 'g/L', category: 'Urina Tipo I', refHigh: 0.15 },
  { key: 'urine_glucose', label: 'Urina Glicose', unit: 'g/L', category: 'Urina Tipo I', refHigh: 0.1 },
  { key: 'urine_ketones', label: 'Urina Corpos Cetônicos', unit: 'mg/dL', category: 'Urina Tipo I' },
  { key: 'urine_bilirubin', label: 'Urina Bilirrubina', unit: 'mg/dL', category: 'Urina Tipo I' },
  { key: 'urine_urob', label: 'Urina Urobilinogênio', unit: 'mg/dL', category: 'Urina Tipo I' },
  { key: 'urine_nitrite', label: 'Urina Nitrito', unit: '+/-', category: 'Urina Tipo I' },
  { key: 'urine_leukocytes', label: 'Urina Leucócitos', unit: '10³/mL', category: 'Urina Tipo I', refHigh: 10 },
  { key: 'urine_erythrocytes', label: 'Urina Hemácias', unit: '10³/mL', category: 'Urina Tipo I', refHigh: 5 },
  { key: 'urine_albumin', label: 'Albuminúria', unit: 'mg/L', category: 'Urina Tipo I', refHigh: 30 },
  { key: 'urine_creatinine', label: 'Creatinúria', unit: 'g/L', category: 'Urina Tipo I' },
  { key: 'urine_acr', label: 'ACR (Alb/Creat)', unit: 'mg/g', category: 'Urina Tipo I', refHigh: 30 },
];

export const BIOMARKER_CATEGORIES: BiomarkerCategory[] = [
  'Hemograma',
  'Leucograma',
  'Plaquetograma',
  'Inflamatório',
  'Renal & Hepático',
  'Lipídios',
  'Metabólico',
  'Tireoide & Hormônios',
  'Vitaminas, Minerais & Ferro',
  'Urina Tipo I',
];

export interface DerivedClinicalRatio {
  key: string;
  label: string;
  value: number;
  unit: string;
  reference: string;
  interpretation: string;
}

function safeDiv(num?: number, den?: number): number | null {
  if (typeof num !== 'number' || typeof den !== 'number') return null;
  if (!Number.isFinite(num) || !Number.isFinite(den) || den <= 0 || num < 0) return null;
  return num / den;
}

export function computeCkdEpi2021Egfr(
  creatinineMgDl: number,
  ageYears: number,
  sex: 'male' | 'female' = 'male'
): number | null {
  if (!Number.isFinite(creatinineMgDl) || creatinineMgDl <= 0 || !Number.isFinite(ageYears) || ageYears <= 0) {
    return null;
  }
  const kappa = sex === 'female' ? 0.7 : 0.9;
  const alpha = sex === 'female' ? -0.241 : -0.302;
  const ratio = creatinineMgDl / kappa;
  const minPart = Math.pow(Math.min(ratio, 1), alpha);
  const maxPart = Math.pow(Math.max(ratio, 1), -1.2);
  const sexFactor = sex === 'female' ? 1.012 : 1.0;
  return Number((142 * minPart * maxPart * Math.pow(0.9938, ageYears) * sexFactor).toFixed(1));
}

export function computeDerivedLabRatios(
  panel: LabPanel,
  ageYears: number = 30,
  sex: 'male' | 'female' = 'male'
): DerivedClinicalRatio[] {
  const m = panel.markers || {};
  const ratios: DerivedClinicalRatio[] = [];

  const nlr = safeDiv(m.neutrophils, m.lymphocytes);
  if (nlr !== null) {
    ratios.push({
      key: 'nlr',
      label: 'NLR (Neutrophil/Lymphocyte)',
      value: Number(nlr.toFixed(2)),
      unit: 'ratio',
      reference: '0.8–3.0',
      interpretation: nlr <= 3.0 ? 'Within typical range' : 'Elevated systemic stress marker',
    });
  }

  if (typeof m.platelets === 'number' && typeof m.lymphocytes === 'number' && m.lymphocytes > 0) {
    const pltAbsolute = m.platelets < 2000 ? m.platelets * 1000 : m.platelets;
    const plr = pltAbsolute / m.lymphocytes;
    ratios.push({
      key: 'plr',
      label: 'PLR (Platelet/Lymphocyte)',
      value: Number(plr.toFixed(1)),
      unit: 'ratio',
      reference: '50–150',
      interpretation: plr <= 150 ? 'Within typical range' : 'Elevated inflammatory index',
    });

    if (typeof m.neutrophils === 'number' && m.neutrophils > 0) {
      const pltK = m.platelets < 2000 ? m.platelets : m.platelets / 1000;
      const sii = (pltK * m.neutrophils) / m.lymphocytes;
      ratios.push({
        key: 'sii',
        label: 'SII (Systemic Immune-Inflammation)',
        value: Math.round(sii),
        unit: '×10³/µL',
        reference: '< 600',
        interpretation: sii < 600 ? 'Low systemic inflammation' : 'Elevated immune-inflammation index',
      });
    }
  }

  if (typeof m.monocytes === 'number' && typeof m.hdl === 'number' && m.hdl > 0) {
    const monoK = m.monocytes > 50 ? m.monocytes / 1000 : m.monocytes;
    const mhr = (monoK / m.hdl) * 100;
    ratios.push({
      key: 'mhr',
      label: 'MHR (Monocyte/HDL ×100)',
      value: Number(mhr.toFixed(2)),
      unit: 'index',
      reference: '< 1.2',
      interpretation: mhr < 1.2 ? 'Favorable vascular profile' : 'Monitor cardiovascular inflammation',
    });
  }

  const uc = safeDiv(m.urea, m.creatinine);
  if (uc !== null) {
    ratios.push({
      key: 'urea_creatinine',
      label: 'Urea / Creatinine',
      value: Number(uc.toFixed(1)),
      unit: 'ratio',
      reference: '20–40',
      interpretation: uc >= 20 && uc <= 45 ? 'Balanced hydration & protein turnover' : 'Check hydration / protein intake',
    });
  }

  if (typeof m.creatinine === 'number' && m.creatinine > 0) {
    const egfr = computeCkdEpi2021Egfr(m.creatinine, ageYears, sex);
    if (egfr !== null) {
      ratios.push({
        key: 'egfr',
        label: 'eGFR (CKD-EPI 2021)',
        value: egfr,
        unit: 'mL/min/1.73m²',
        reference: '>= 90',
        interpretation: egfr >= 90 ? 'Normal filtration (note: high muscle mass lowers Cr-based eGFR)' : 'Discuss with clinician if persistent',
      });
    }
  }

  const deRitis = safeDiv(m.ast, m.alt);
  if (deRitis !== null) {
    ratios.push({
      key: 'de_ritis',
      label: 'De Ritis (AST / ALT)',
      value: Number(deRitis.toFixed(2)),
      unit: 'ratio',
      reference: '0.8–1.2',
      interpretation: deRitis <= 1.5 ? 'Typical hepatocellular ratio' : 'Elevated AST/ALT (can rise post-intense lifting)',
    });
  }

  if (typeof m.totalCholesterol === 'number' && typeof m.hdl === 'number') {
    const nonHdl = m.totalCholesterol - m.hdl;
    if (nonHdl > 0) {
      ratios.push({
        key: 'non_hdl',
        label: 'Non-HDL Cholesterol',
        value: Math.round(nonHdl),
        unit: 'mg/dL',
        reference: '< 130',
        interpretation: nonHdl < 130 ? 'Optimal atherogenic particle load' : 'Above optimal target (<130 mg/dL)',
      });
    }
  }

  const castelli1 = safeDiv(m.totalCholesterol, m.hdl);
  if (castelli1 !== null) {
    ratios.push({
      key: 'castelli_1',
      label: 'Castelli I (TC / HDL)',
      value: Number(castelli1.toFixed(2)),
      unit: 'ratio',
      reference: '< 4.5',
      interpretation: castelli1 < 4.5 ? 'Favorable lipid ratio' : 'Elevated atherogenic ratio',
    });
  }

  const castelli2 = safeDiv(m.ldl, m.hdl);
  if (castelli2 !== null) {
    ratios.push({
      key: 'castelli_2',
      label: 'Castelli II (LDL / HDL)',
      value: Number(castelli2.toFixed(2)),
      unit: 'ratio',
      reference: '< 3.0',
      interpretation: castelli2 < 3.0 ? 'Favorable LDL/HDL balance' : 'Elevated LDL relative to HDL',
    });
  }

  const tgHdl = safeDiv(m.triglycerides, m.hdl);
  if (tgHdl !== null) {
    ratios.push({
      key: 'tg_hdl',
      label: 'TG / HDL Ratio',
      value: Number(tgHdl.toFixed(2)),
      unit: 'ratio',
      reference: '< 2.0',
      interpretation: tgHdl < 2.0 ? 'High insulin sensitivity proxy' : 'Monitor carbohydrate / triglyceride balance',
    });

    const tgMmol = m.triglycerides / 88.57;
    const hdlMmol = m.hdl / 38.67;
    if (tgMmol > 0 && hdlMmol > 0) {
      const iap = Math.log10(tgMmol / hdlMmol);
      ratios.push({
        key: 'iap',
        label: 'AIP / IAP (log10 TG/HDL mmol)',
        value: Number(iap.toFixed(3)),
        unit: 'index',
        reference: '< 0.11',
        interpretation: iap < 0.11 ? 'Low atherogenic risk' : iap <= 0.21 ? 'Intermediate risk' : 'High atherogenic index',
      });
    }
  }

  if (typeof m.glucose === 'number' && typeof m.insulin === 'number' && m.glucose > 0 && m.insulin > 0) {
    const homaIr = (m.glucose * m.insulin) / 405;
    ratios.push({
      key: 'homa_ir',
      label: 'HOMA-IR',
      value: Number(homaIr.toFixed(2)),
      unit: 'index',
      reference: '< 2.0',
      interpretation: homaIr < 2.0 ? 'Optimal insulin sensitivity' : 'Elevated insulin resistance index',
    });
  }

  const tshT4 = safeDiv(m.tsh, m.freeT4);
  if (tshT4 !== null) {
    ratios.push({
      key: 'tsh_ft4',
      label: 'TSH / Free T4',
      value: Number(tshT4.toFixed(2)),
      unit: 'ratio',
      reference: '0.5–3.5',
      interpretation: tshT4 <= 3.5 ? 'Balanced pituitary-thyroid axis' : 'Monitor thyroid trend',
    });
  }

  return ratios;
}

export function getBiomarkerMeta(key: string): BiomarkerDefinition {
  const found = BIOMARKER_CATALOG.find((b) => b.key === key);
  if (found) return found;
  const isUrine = key.startsWith('urine_');
  const cleanLabel = key
    .replace(/^urine_/, 'Urina ')
    .replace(/^raw_/, '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
  return {
    key,
    label: cleanLabel,
    unit: '',
    category: isUrine ? 'Urina Tipo I' : 'Inflamatório',
  };
}

export function getBiomarkerLabel(key: string): { label: string; unit: string } {
  const meta = getBiomarkerMeta(key);
  return { label: meta.label, unit: meta.unit };
}
