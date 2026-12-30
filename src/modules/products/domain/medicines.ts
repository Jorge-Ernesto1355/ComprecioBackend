/**
 * Medicinas: sustancia, dosis, presentación y piezas deben coincidir. Dos dosis distintas nunca
 * se unen ni se sugieren como iguales, y si falta un dato no se supone.
 */
const SUBSTANCES = new Set(
  (
    'PARACETAMOL IBUPROFENO NAPROXENO DICLOFENACO KETOROLACO AMOXICILINA AMPICILINA AZITROMICINA CEFALEXINA ' +
    'CIPROFLOXACINO OMEPRAZOL PANTOPRAZOL RANITIDINA LORATADINA CETIRIZINA CLORFENAMINA DESLORATADINA ' +
    'METFORMINA GLIBENCLAMIDA LOSARTAN ENALAPRIL CAPTOPRIL AMLODIPINO TELMISARTAN METOPROLOL ATORVASTATINA ' +
    'PRAVASTATINA BEZAFIBRATO SALBUTAMOL AMBROXOL DEXTROMETORFANO BUTILHIOSCINA LOPERAMIDA METRONIDAZOL ' +
    'ALBENDAZOL NITAZOXANIDA CLONAZEPAM SERTRALINA FLUOXETINA LEVOTIROXINA PREDNISONA DEXAMETASONA ' +
    'MELOXICAM TRAMADOL ACICLOVIR FLUCONAZOL SILDENAFIL ASPIRINA TEMPRA TYLENOL ADVIL AFLAX BUSCAPINA'
  ).split(' '),
);

const DOSE = /^\d+(\.\d+)?(MG|MCG|UI)$/;
const FORM = /^(TABLETA|CAPSULA|JARABE|SUSPENSION|GOTA|AMPOLLETA|SUPOSITORIO|OVULO|INYECTABLE)$/;

export const isMedicine = (key: string) =>
  key.split(' ').some((word) => SUBSTANCES.has(word) || DOSE.test(word));

const pick = (key: string, wanted: RegExp) =>
  key
    .split(' ')
    .filter((word) => wanted.test(word))
    .sort()
    .join(' ');

/** Dosis, piezas o mililitros, y presentación. */
const label = (key: string) => ({
  dose: pick(key, DOSE),
  amount: pick(key, /^\d+(\.\d+)?(PZ|ML|G)$/),
  form: pick(key, FORM),
});

/** Sin dosis o sin cuántas trae, no se sabe cuál es. */
export function lacksLabel(key: string): boolean {
  const { dose, amount } = label(key);
  return isMedicine(key) && (!dose || !amount);
}

/** Solo si los tres datos vienen escritos y son iguales. */
export function sameMedicine(a: string, b: string): boolean {
  const [x, y] = [label(a), label(b)];
  return !!x.dose && !!x.amount && x.dose === y.dose && x.amount === y.amount && x.form === y.form;
}
