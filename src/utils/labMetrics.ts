import { LabPanel } from '../types';

export interface BiomarkerDefinition {
  key: string;
  label: string;
  unit: string;
  category: 'Lipids' | 'Metabolic' | 'Hematology' | 'Renal & Hepatic' | 'Thyroid & Hormones' | 'Vitamins & Minerals';
  refLow?: number;
  refHigh?: number;
}

export const BIOMARKER_CATALOG: BiomarkerDefinition[] = [
  // Metabolic
  { key: 'glucose', label: 'Fasting Glucose', unit: 'mg/dL', category: 'Metabolic', refLow: 70, refHigh: 99 },
  { key: 'hba1c', label: 'HbA1c', unit: '%', category: 'Metabolic', refLow: 4.0, refHigh: 5.6 },
  { key: 'insulin', label: 'Fasting Insulin', unit: 'µU/mL', category: 'Metabolic', refLow: 2.0, refHigh: 12.0 },
  // Lipids
  { key: 'totalCholesterol', label: 'Total Cholesterol', unit: 'mg/dL', category: 'Lipids', refHigh: 190 },
  { key: 'hdl', label: 'HDL Cholesterol', unit: 'mg/dL', category: 'Lipids', refLow: 40 },
  { key: 'ldl', label: 'LDL Cholesterol', unit: 'mg/dL', category: 'Lipids', refHigh: 130 },
  { key: 'triglycerides', label: 'Triglycerides', unit: 'mg/dL', category: 'Lipids', refHigh: 150 },
  { key: 'apoB', label: 'ApoB', unit: 'mg/dL', category: 'Lipids', refHigh: 90 },
  // Renal & Hepatic
  { key: 'creatinine', label: 'Creatinine', unit: 'mg/dL', category: 'Renal & Hepatic', refLow: 0.7, refHigh: 1.3 },
  { key: 'urea', label: 'Urea', unit: 'mg/dL', category: 'Renal & Hepatic', refLow: 15, refHigh: 45 },
  { key: 'ast', label: 'AST (TGO)', unit: 'U/L', category: 'Renal & Hepatic', refHigh: 40 },
  { key: 'alt', label: 'ALT (TGP)', unit: 'U/L', category: 'Renal & Hepatic', refHigh: 41 },
  { key: 'ggt', label: 'GGT', unit: 'U/L', category: 'Renal & Hepatic', refHigh: 60 },
  { key: 'uricAcid', label: 'Uric Acid', unit: 'mg/dL', category: 'Renal & Hepatic', refLow: 3.4, refHigh: 7.0 },
  // Hematology
  { key: 'hemoglobin', label: 'Hemoglobin', unit: 'g/dL', category: 'Hematology', refLow: 13.5, refHigh: 17.5 },
  { key: 'hematocrit', label: 'Hematocrit', unit: '%', category: 'Hematology', refLow: 40, refHigh: 52 },
  { key: 'neutrophils', label: 'Neutrophils', unit: '/µL', category: 'Hematology', refLow: 1800, refHigh: 7700 },
  { key: 'lymphocytes', label: 'Lymphocytes', unit: '/µL', category: 'Hematology', refLow: 1000, refHigh: 4000 },
  { key: 'monocytes', label: 'Monocytes', unit: '/µL', category: 'Hematology', refLow: 200, refHigh: 900 },
  { key: 'platelets', label: 'Platelets', unit: '×10³/µL', category: 'Hematology', refLow: 150, refHigh: 450 },
  { key: 'crp', label: 'hs-CRP', unit: 'mg/L', category: 'Hematology', refHigh: 3.0 },
  // Thyroid & Hormones
  { key: 'tsh', label: 'TSH', unit: 'µUI/mL', category: 'Thyroid & Hormones', refLow: 0.4, refHigh: 4.5 },
  { key: 'freeT4', label: 'Free T4', unit: 'ng/dL', category: 'Thyroid & Hormones', refLow: 0.8, refHigh: 1.8 },
  { key: 'testosterone', label: 'Total Testosterone', unit: 'ng/dL', category: 'Thyroid & Hormones', refLow: 300, refHigh: 950 },
  { key: 'cortisol', label: 'Morning Cortisol', unit: 'µg/dL', category: 'Thyroid & Hormones', refLow: 6.2, refHigh: 19.4 },
  // Vitamins & Minerals
  { key: 'vitaminD', label: 'Vitamin D (25-OH)', unit: 'ng/mL', category: 'Vitamins & Minerals', refLow: 30, refHigh: 80 },
  { key: 'vitaminB12', label: 'Vitamin B12', unit: 'pg/mL', category: 'Vitamins & Minerals', refLow: 300, refHigh: 900 },
  { key: 'ferritin', label: 'Ferritin', unit: 'ng/mL', category: 'Vitamins & Minerals', refLow: 30, refHigh: 300 },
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

/**
 * Computes CKD-EPI 2021 (race-free) eGFR in mL/min/1.73m².
 */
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

/**
 * Auto-computes clinically validated derived ratios from raw lab panel markers
 * (replicating and extending the user's legacy lab spreadsheet formulas).
 */
export function computeDerivedLabRatios(
  panel: LabPanel,
  ageYears: number = 30,
  sex: 'male' | 'female' = 'male'
): DerivedClinicalRatio[] {
  const m = panel.markers || {};
  const ratios: DerivedClinicalRatio[] = [];

  // 1. NLR = Neutrophils / Lymphocytes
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

  // 2. PLR = Platelets (normalized to /uL if entered as x10^3) / Lymphocytes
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

    // 3. SII = Platelets (x10^3/uL) * Neutrophils / Lymphocytes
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

  // 4. MHR = Monocytes (x10^3/uL) / HDL (mg/dL)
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

  // 5. U/C = Urea / Creatinine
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

  // 6. CKD-EPI 2021 eGFR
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

  // 7. De Ritis = AST / ALT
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

  // 8. Non-HDL = Total Cholesterol - HDL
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

  // 9. Castelli I = Total Cholesterol / HDL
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

  // 10. Castelli II = LDL / HDL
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

  // 11. TG / HDL & IAP = log10(TG_mmol / HDL_mmol)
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

  // 12. HOMA-IR = (Glucose mg/dL * Insulin uU/mL) / 405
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

  // 13. TSH / Free T4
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

export function getBiomarkerLabel(key: string): { label: string; unit: string } {
  const found = BIOMARKER_CATALOG.find((b) => b.key === key);
  if (found) return { label: found.label, unit: found.unit };
  return { label: key, unit: '' };
}
