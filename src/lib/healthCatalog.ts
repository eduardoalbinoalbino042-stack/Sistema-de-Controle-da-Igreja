export type ExamRating = 'otimo' | 'bom' | 'regular' | 'abaixo' | 'alto';

export interface ExamDefinition {
  key: string;
  name: string;
  category: string;
  unit: string;
  referenceText: string;
  normalMin: number;
  normalMax: number;
  /** Direction where moving numerically is generally considered better */
  direction: 'range' | 'lower' | 'higher';
  /** Custom classifier returning exact rating & guidance */
  evaluate: (value: number) => { rating: ExamRating; label: string; tip: string };
}

export interface RatingMeta {
  rating: ExamRating;
  label: string;
  tip: string;
  badgeClass: string;
  textClass: string;
  dotClass: string;
  barColor: string;
}

export const RATING_STYLES: Record<ExamRating, { badgeClass: string; textClass: string; dotClass: string; barColor: string }> = {
  otimo: {
    badgeClass: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30',
    textClass: 'text-emerald-600 dark:text-emerald-400',
    dotClass: 'bg-emerald-500',
    barColor: '#10b981',
  },
  bom: {
    badgeClass: 'bg-blue-500/12 text-blue-700 dark:text-blue-300 border-blue-200/80 dark:border-blue-500/30',
    textClass: 'text-blue-600 dark:text-blue-400',
    dotClass: 'bg-blue-500',
    barColor: '#3b82f6',
  },
  regular: {
    badgeClass: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30',
    textClass: 'text-amber-600 dark:text-amber-400',
    dotClass: 'bg-amber-500',
    barColor: '#f59e0b',
  },
  abaixo: {
    badgeClass: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-200/80 dark:border-sky-500/30',
    textClass: 'text-sky-600 dark:text-sky-400',
    dotClass: 'bg-sky-500',
    barColor: '#0ea5e9',
  },
  alto: {
    badgeClass: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-500/30',
    textClass: 'text-rose-600 dark:text-rose-400',
    dotClass: 'bg-rose-500',
    barColor: '#f43f5e',
  },
};

export const RELATIONSHIPS = [
  'Eu',
  'Pai',
  'Mãe',
  'Irmão(ã)',
  'Cônjuge',
  'Filho(a)',
  'Avô(ó)',
  'Tio(a)',
  'Vizinho(a)',
  'Amigo(a)',
  'Outro',
];

export const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

const makeRangeEval = (
  low: number,
  optLow: number,
  optHigh: number,
  high: number,
  warnHigh?: number
) => {
  return (v: number): { rating: ExamRating; label: string; tip: string } => {
    if (v < low) return { rating: 'abaixo', label: 'Abaixo do normal', tip: 'Valor inferior à faixa de referência.' };
    if (v >= optLow && v <= optHigh) return { rating: 'otimo', label: 'Ótimo', tip: 'Dentro da faixa ideal.' };
    if (v >= low && v <= high) return { rating: 'bom', label: 'Bom', tip: 'Dentro da faixa normal esperada.' };
    if (warnHigh !== undefined && v > high && v <= warnHigh) {
      return { rating: 'regular', label: 'Regular', tip: 'Levemente acima — vale acompanhar.' };
    }
    return { rating: 'alto', label: 'Acima do normal', tip: 'Acima da faixa recomendada.' };
  };
};

export const EXAM_CATALOG: ExamDefinition[] = [
  // Glicemia / Diabetes
  {
    key: 'glicemia_jejum',
    name: 'Glicemia em Jejum',
    category: 'Glicemia / Diabetes',
    unit: 'mg/dL',
    referenceText: 'Ideal: 70 – 90 | Normal: até 99 | Atenção: 100 – 125',
    normalMin: 70,
    normalMax: 99,
    direction: 'lower',
    evaluate: (v) => {
      if (v < 70) return { rating: 'abaixo', label: 'Abaixo do normal', tip: 'Hipoglicemia — atenção aos sintomas.' };
      if (v <= 90) return { rating: 'otimo', label: 'Ótimo', tip: 'Excelente controle glicêmico.' };
      if (v <= 99) return { rating: 'bom', label: 'Bom', tip: 'Dentro da normalidade.' };
      if (v <= 125) return { rating: 'regular', label: 'Regular', tip: 'Faixa de pré-diabetes / atenção.' };
      return { rating: 'alto', label: 'Acima do normal', tip: 'Faixa elevada — consulte seu médico.' };
    },
  },
  {
    key: 'hba1c',
    name: 'Hemoglobina Glicada (HbA1c)',
    category: 'Glicemia / Diabetes',
    unit: '%',
    referenceText: 'Ideal: até 5,3% | Normal: até 5,6% | Atenção: 5,7 – 6,4%',
    normalMin: 4.0,
    normalMax: 5.6,
    direction: 'lower',
    evaluate: (v) => {
      if (v < 4.0) return { rating: 'abaixo', label: 'Abaixo do normal', tip: 'Valor abaixo da referência habitual.' };
      if (v <= 5.3) return { rating: 'otimo', label: 'Ótimo', tip: 'Ótima média de glicose nos últimos 3 meses.' };
      if (v <= 5.6) return { rating: 'bom', label: 'Bom', tip: 'Média glicêmica normal.' };
      if (v <= 6.4) return { rating: 'regular', label: 'Regular', tip: 'Faixa de pré-diabetes / atenção.' };
      return { rating: 'alto', label: 'Acima do normal', tip: 'Glicada elevada — avalie com seu médico.' };
    },
  },
  {
    key: 'glicemia_pos',
    name: 'Glicemia Pós-Prandial (2h)',
    category: 'Glicemia / Diabetes',
    unit: 'mg/dL',
    referenceText: 'Ideal: até 120 | Normal: até 139 | Atenção: 140 – 199',
    normalMin: 70,
    normalMax: 139,
    direction: 'lower',
    evaluate: (v) => {
      if (v < 70) return { rating: 'abaixo', label: 'Abaixo do normal', tip: 'Valor abaixo do normal após refeição.' };
      if (v <= 120) return { rating: 'otimo', label: 'Ótimo', tip: 'Excelente resposta após alimentação.' };
      if (v <= 139) return { rating: 'bom', label: 'Bom', tip: 'Dentro da faixa normal.' };
      if (v <= 199) return { rating: 'regular', label: 'Regular', tip: 'Tolerância diminuída — acompanhe.' };
      return { rating: 'alto', label: 'Acima do normal', tip: 'Elevado após refeição.' };
    },
  },

  // Colesterol & Lipídios
  {
    key: 'colesterol_total',
    name: 'Colesterol Total',
    category: 'Colesterol e Lipídios',
    unit: 'mg/dL',
    referenceText: 'Ótimo: até 170 | Bom: até 190 | Regular: 191 – 239',
    normalMin: 120,
    normalMax: 190,
    direction: 'lower',
    evaluate: (v) => {
      if (v < 120) return { rating: 'abaixo', label: 'Abaixo do normal', tip: 'Abaixo da faixa habitual.' };
      if (v <= 170) return { rating: 'otimo', label: 'Ótimo', tip: 'Nível excelente.' };
      if (v <= 190) return { rating: 'bom', label: 'Bom', tip: 'Dentro do desejável.' };
      if (v <= 239) return { rating: 'regular', label: 'Regular', tip: 'Limítrofe — atenção à alimentação.' };
      return { rating: 'alto', label: 'Acima do normal', tip: 'Colesterol alto.' };
    },
  },
  {
    key: 'ldl',
    name: 'Colesterol LDL (Ruim)',
    category: 'Colesterol e Lipídios',
    unit: 'mg/dL',
    referenceText: 'Ótimo: < 100 | Bom: 100 – 129 | Regular: 130 – 159',
    normalMin: 40,
    normalMax: 129,
    direction: 'lower',
    evaluate: (v) => {
      if (v < 40) return { rating: 'abaixo', label: 'Abaixo do normal', tip: 'Muito baixo — confira com médico.' };
      if (v < 100) return { rating: 'otimo', label: 'Ótimo', tip: 'LDL em faixa excelente.' };
      if (v <= 129) return { rating: 'bom', label: 'Bom', tip: 'Próximo do ideal.' };
      if (v <= 159) return { rating: 'regular', label: 'Regular', tip: 'Limítrofe — acompanhe.' };
      return { rating: 'alto', label: 'Acima do normal', tip: 'LDL elevado.' };
    },
  },
  {
    key: 'hdl',
    name: 'Colesterol HDL (Bom)',
    category: 'Colesterol e Lipídios',
    unit: 'mg/dL',
    referenceText: 'Abaixo: < 40 | Regular: 40 – 49 | Bom: 50 – 59 | Ótimo: ≥ 60',
    normalMin: 40,
    normalMax: 120,
    direction: 'higher',
    evaluate: (v) => {
      if (v < 40) return { rating: 'abaixo', label: 'Abaixo do normal', tip: 'HDL baixo — exercícios ajudam a elevar.' };
      if (v <= 49) return { rating: 'regular', label: 'Regular', tip: 'Razoável — pode melhorar.' };
      if (v <= 59) return { rating: 'bom', label: 'Bom', tip: 'Bom nível de proteção.' };
      return { rating: 'otimo', label: 'Ótimo', tip: 'Excelente nível de HDL.' };
    },
  },
  {
    key: 'triglicerideos',
    name: 'Triglicerídeos',
    category: 'Colesterol e Lipídios',
    unit: 'mg/dL',
    referenceText: 'Ótimo: < 120 | Bom: 120 – 149 | Regular: 150 – 199',
    normalMin: 40,
    normalMax: 149,
    direction: 'lower',
    evaluate: (v) => {
      if (v < 40) return { rating: 'abaixo', label: 'Abaixo do normal', tip: 'Abaixo do esperado.' };
      if (v < 120) return { rating: 'otimo', label: 'Ótimo', tip: 'Excelente controle.' };
      if (v <= 149) return { rating: 'bom', label: 'Bom', tip: 'Normal em jejum.' };
      if (v <= 199) return { rating: 'regular', label: 'Regular', tip: 'Limítrofe — atenção a açúcares e gorduras.' };
      return { rating: 'alto', label: 'Acima do normal', tip: 'Triglicerídeos elevados.' };
    },
  },

  // Pressão & Coração
  {
    key: 'pressao_sistolica',
    name: 'Pressão Arterial (Máxima)',
    category: 'Pressão e Coração',
    unit: 'mmHg',
    referenceText: 'Ótimo: 110 – 120 | Bom: até 129 | Regular: 130 – 139',
    normalMin: 90,
    normalMax: 129,
    direction: 'lower',
    evaluate: (v) => {
      if (v < 90) return { rating: 'abaixo', label: 'Abaixo do normal', tip: 'Pressão baixa.' };
      if (v <= 120) return { rating: 'otimo', label: 'Ótimo', tip: 'Pressão arterial ótima.' };
      if (v <= 129) return { rating: 'bom', label: 'Bom', tip: 'Normal / controlada.' };
      if (v <= 139) return { rating: 'regular', label: 'Regular', tip: 'Pré-hipertensão — monitore.' };
      return { rating: 'alto', label: 'Acima do normal', tip: 'Pressão elevada.' };
    },
  },
  {
    key: 'pressao_diastolica',
    name: 'Pressão Arterial (Mínima)',
    category: 'Pressão e Coração',
    unit: 'mmHg',
    referenceText: 'Ótimo: 70 – 80 | Bom: até 84 | Regular: 85 – 89',
    normalMin: 60,
    normalMax: 84,
    direction: 'lower',
    evaluate: (v) => {
      if (v < 60) return { rating: 'abaixo', label: 'Abaixo do normal', tip: 'Mínima baixa.' };
      if (v <= 80) return { rating: 'otimo', label: 'Ótimo', tip: 'Ótima pressão diastólica.' };
      if (v <= 84) return { rating: 'bom', label: 'Bom', tip: 'Normal.' };
      if (v <= 89) return { rating: 'regular', label: 'Regular', tip: 'Atenção — acompanhe medições.' };
      return { rating: 'alto', label: 'Acima do normal', tip: 'Pressão mínima elevada.' };
    },
  },
  {
    key: 'freq_cardiaca',
    name: 'Frequência Cardíaca (Repouso)',
    category: 'Pressão e Coração',
    unit: 'bpm',
    referenceText: 'Ótimo: 60 – 75 | Bom: 55 – 90 | Regular: 91 – 100',
    normalMin: 55,
    normalMax: 95,
    direction: 'range',
    evaluate: makeRangeEval(50, 60, 75, 95, 105),
  },

  // Vitaminas & Minerais
  {
    key: 'vitamina_d',
    name: 'Vitamina D (25-OH)',
    category: 'Vitaminas e Minerais',
    unit: 'ng/mL',
    referenceText: 'Abaixo: < 20 | Regular: 20 – 29 | Bom: 30 – 39 | Ótimo: 40 – 60',
    normalMin: 30,
    normalMax: 80,
    direction: 'higher',
    evaluate: (v) => {
      if (v < 20) return { rating: 'abaixo', label: 'Abaixo do normal', tip: 'Deficiência de vitamina D.' };
      if (v < 30) return { rating: 'regular', label: 'Regular', tip: 'Insuficiência leve.' };
      if (v < 40) return { rating: 'bom', label: 'Bom', tip: 'Nível adequado.' };
      if (v <= 60) return { rating: 'otimo', label: 'Ótimo', tip: 'Faixa excelente.' };
      if (v <= 100) return { rating: 'bom', label: 'Bom', tip: 'Dentro do limite seguro.' };
      return { rating: 'alto', label: 'Acima do normal', tip: 'Excesso de vitamina D.' };
    },
  },
  {
    key: 'vitamina_b12',
    name: 'Vitamina B12',
    category: 'Vitaminas e Minerais',
    unit: 'pg/mL',
    referenceText: 'Abaixo: < 200 | Regular: 200 – 299 | Ótimo: 400 – 800',
    normalMin: 300,
    normalMax: 900,
    direction: 'higher',
    evaluate: (v) => {
      if (v < 200) return { rating: 'abaixo', label: 'Abaixo do normal', tip: 'B12 baixa — avalie reposição.' };
      if (v < 300) return { rating: 'regular', label: 'Regular', tip: 'Limítrofe — vale acompanhar.' };
      if (v < 400) return { rating: 'bom', label: 'Bom', tip: 'Adequada.' };
      if (v <= 800) return { rating: 'otimo', label: 'Ótimo', tip: 'Excelente nível de B12.' };
      return { rating: 'bom', label: 'Bom', tip: 'Acima da média habitual.' };
    },
  },
  {
    key: 'ferritina',
    name: 'Ferritina',
    category: 'Vitaminas e Minerais',
    unit: 'ng/mL',
    referenceText: 'Normal geral: 30 – 300 ng/mL',
    normalMin: 30,
    normalMax: 300,
    direction: 'range',
    evaluate: makeRangeEval(30, 60, 180, 300, 400),
  },

  // Sangue, Rim, Fígado & Tireoide
  {
    key: 'hemoglobina',
    name: 'Hemoglobina',
    category: 'Sangue, Rim e Fígado',
    unit: 'g/dL',
    referenceText: 'Normal geral: 12,0 – 17,0 g/dL',
    normalMin: 12.0,
    normalMax: 17.0,
    direction: 'range',
    evaluate: makeRangeEval(12.0, 13.0, 16.0, 17.0, 18.0),
  },
  {
    key: 'creatinina',
    name: 'Creatinina',
    category: 'Sangue, Rim e Fígado',
    unit: 'mg/dL',
    referenceText: 'Normal geral: 0,6 – 1,2 mg/dL',
    normalMin: 0.6,
    normalMax: 1.2,
    direction: 'range',
    evaluate: makeRangeEval(0.6, 0.7, 1.0, 1.2, 1.5),
  },
  {
    key: 'ureia',
    name: 'Ureia',
    category: 'Sangue, Rim e Fígado',
    unit: 'mg/dL',
    referenceText: 'Normal geral: 15 – 45 mg/dL',
    normalMin: 15,
    normalMax: 45,
    direction: 'range',
    evaluate: makeRangeEval(15, 20, 38, 45, 55),
  },
  {
    key: 'acido_urico',
    name: 'Ácido Úrico',
    category: 'Sangue, Rim e Fígado',
    unit: 'mg/dL',
    referenceText: 'Normal geral: 2,5 – 7,0 mg/dL',
    normalMin: 2.5,
    normalMax: 7.0,
    direction: 'lower',
    evaluate: makeRangeEval(2.5, 3.5, 5.8, 7.0, 8.0),
  },
  {
    key: 'tgo',
    name: 'TGO (AST)',
    category: 'Sangue, Rim e Fígado',
    unit: 'U/L',
    referenceText: 'Normal geral: até 40 U/L',
    normalMin: 10,
    normalMax: 40,
    direction: 'lower',
    evaluate: makeRangeEval(10, 10, 30, 40, 55),
  },
  {
    key: 'tgp',
    name: 'TGP (ALT)',
    category: 'Sangue, Rim e Fígado',
    unit: 'U/L',
    referenceText: 'Normal geral: até 41 U/L',
    normalMin: 7,
    normalMax: 41,
    direction: 'lower',
    evaluate: makeRangeEval(7, 7, 30, 41, 56),
  },
  {
    key: 'tsh',
    name: 'TSH (Tireoide)',
    category: 'Sangue, Rim e Fígado',
    unit: 'mUI/L',
    referenceText: 'Ótimo: 0,8 – 2,5 | Normal: 0,4 – 4,5 mUI/L',
    normalMin: 0.4,
    normalMax: 4.5,
    direction: 'range',
    evaluate: makeRangeEval(0.4, 0.8, 2.5, 4.5, 6.0),
  },

  // Medidas
  {
    key: 'peso',
    name: 'Peso Corporal',
    category: 'Medidas Corporais',
    unit: 'kg',
    referenceText: 'Use faixa personalizada se desejar uma meta de peso.',
    normalMin: 45,
    normalMax: 120,
    direction: 'range',
    evaluate: () => ({ rating: 'bom', label: 'Registrado', tip: 'Acompanhe a evolução no gráfico.' }),
  },
  {
    key: 'imc',
    name: 'IMC',
    category: 'Medidas Corporais',
    unit: 'kg/m²',
    referenceText: 'Abaixo: < 18,5 | Ótimo: 18,5 – 24,9 | Regular: 25 – 29,9',
    normalMin: 18.5,
    normalMax: 24.9,
    direction: 'range',
    evaluate: (v) => {
      if (v < 18.5) return { rating: 'abaixo', label: 'Abaixo do normal', tip: 'Abaixo do peso ideal.' };
      if (v <= 24.9) return { rating: 'otimo', label: 'Ótimo', tip: 'Peso adequado para a altura.' };
      if (v <= 29.9) return { rating: 'regular', label: 'Regular', tip: 'Faixa de sobrepeso.' };
      return { rating: 'alto', label: 'Acima do normal', tip: 'Faixa elevada — acompanhe com profissional.' };
    },
  },
];

export const EXAM_CATEGORIES = Array.from(new Set(EXAM_CATALOG.map((e) => e.category)));

export function getExamDefinition(key: string): ExamDefinition | undefined {
  return EXAM_CATALOG.find((e) => e.key === key);
}

export function classifyExamResult(
  examKey: string,
  value: number,
  customMin?: number | null,
  customMax?: number | null
): RatingMeta & { referenceText: string; normalMin?: number; normalMax?: number } {
  const def = getExamDefinition(examKey);

  // If user configured custom reference range, evaluate against it
  if (
    typeof customMin === 'number' &&
    typeof customMax === 'number' &&
    !isNaN(customMin) &&
    !isNaN(customMax) &&
    customMax > customMin
  ) {
    const span = customMax - customMin;
    const innerLow = customMin + span * 0.15;
    const innerHigh = customMax - span * 0.15;
    let rating: ExamRating = 'bom';
    let label = 'Bom';
    let tip = 'Dentro da faixa personalizada.';

    if (value < customMin) {
      rating = 'abaixo';
      label = 'Abaixo do normal';
      tip = `Abaixo do mínimo definido (${customMin}).`;
    } else if (value > customMax) {
      rating = value <= customMax + span * 0.2 ? 'regular' : 'alto';
      label = rating === 'regular' ? 'Regular' : 'Acima do normal';
      tip = `Acima do máximo definido (${customMax}).`;
    } else if (value >= innerLow && value <= innerHigh) {
      rating = 'otimo';
      label = 'Ótimo';
      tip = 'No centro da sua faixa personalizada.';
    }

    return {
      rating,
      label,
      tip,
      ...RATING_STYLES[rating],
      referenceText: `Faixa personalizada: ${customMin} – ${customMax}`,
      normalMin: customMin,
      normalMax: customMax,
    };
  }

  if (def) {
    const res = def.evaluate(value);
    return {
      ...res,
      ...RATING_STYLES[res.rating],
      referenceText: def.referenceText,
      normalMin: def.normalMin,
      normalMax: def.normalMax,
    };
  }

  return {
    rating: 'bom',
    label: 'Registrado',
    tip: 'Adicione valores mínimo e máximo para classificação automática.',
    ...RATING_STYLES.bom,
    referenceText: 'Sem parâmetro definido',
  };
}
