// Everything the game says about the parts of a cell. The eight CLASSES are what the robot learns
// to tell apart; the others are bonus finds the scanner can name.

export type KindId = 'nucleus' | 'mito' | 'rougher' | 'smoother' | 'golgi' | 'lysosome' | 'centriole' | 'vacuole' | 'ribosome' | 'motor' | 'membrane';

export interface Kind {
  id: KindId;
  name: string;
  /** As it reads in a sentence: "It was ___". */
  phrase: string;
  /** Used in "3 more ___ in the shot". */
  plural: string;
  /** CSS colour of its chip in the HUD (matches the voxel model). */
  colour: string;
  /** Nickname: what it does in three or four words. */
  job: string;
  /** Shown the first time it is photographed. */
  fact: string;
  /** What to look for, without naming it. */
  look: string;
}

export const KINDS: Record<KindId, Kind> = {
  nucleus: {
    id: 'nucleus', name: 'Nucleus', phrase: 'the nucleus', plural: 'nuclei', colour: '#8a5cd0', job: 'The control center',
    fact: 'The nucleus holds the cell’s DNA: the instructions for everything the cell makes and does. The bright ball inside it, the nucleolus, builds ribosomes.',
    look: 'A giant purple ball dotted with pores.',
  },
  mito: {
    id: 'mito', name: 'Mitochondrion', phrase: 'a mitochondrion', plural: 'mitochondria', colour: '#e8642c', job: 'The power plant',
    fact: 'Mitochondria turn sugar and oxygen into energy the cell can spend, called ATP. The folds inside give them more room to work.',
    look: 'An orange bean with folded shelves inside.',
  },
  rougher: {
    id: 'rougher', name: 'Rough ER', phrase: 'rough ER', plural: 'rough ER sheets', colour: '#3d6fd8', job: 'The protein factory',
    fact: 'The rough endoplasmic reticulum is a stack of folded sheets studded with ribosomes (the dots). Proteins are built here, then sent on their way.',
    look: 'Blue folded sheets covered in dark dots.',
  },
  smoother: {
    id: 'smoother', name: 'Smooth ER', phrase: 'smooth ER', plural: 'smooth ER tubes', colour: '#2fc4b2', job: 'The fat maker',
    fact: 'The smooth endoplasmic reticulum is a web of tubes with no ribosomes on it. It makes fats (lipids) and helps break down poisons.',
    look: 'A tangle of smooth turquoise tubes.',
  },
  golgi: {
    id: 'golgi', name: 'Golgi apparatus', phrase: 'the Golgi apparatus', plural: 'Golgi stacks', colour: '#f2b632', job: 'The post office',
    fact: 'The Golgi apparatus finishes proteins, packs them into little bubbles called vesicles, and ships them where they are needed.',
    look: 'A stack of golden pancakes with bubbles budding off.',
  },
  lysosome: {
    id: 'lysosome', name: 'Lysosome', phrase: 'a lysosome', plural: 'lysosomes', colour: '#8fd14f', job: 'The recycling crew',
    fact: 'Lysosomes are bags of enzymes. They break down worn-out cell parts and waste so the pieces can be used again.',
    look: 'A small speckled green ball.',
  },
  centriole: {
    id: 'centriole', name: 'Centrioles', phrase: 'centrioles', plural: 'centrioles', colour: '#f06aa8', job: 'The cell-division helpers',
    fact: 'Centrioles are a pair of tiny barrels made of tubes, set at right angles. They help organize the cell when it divides in two.',
    look: 'Two pink barrels in an L shape.',
  },
  vacuole: {
    id: 'vacuole', name: 'Vacuole', phrase: 'a vacuole', plural: 'vacuoles', colour: '#9fd8ff', job: 'The storage bubble',
    fact: 'A vacuole is a storage bubble. It holds water, food or waste until the cell needs it or can get rid of it.',
    look: 'A see-through blue bubble with bits floating inside.',
  },
  ribosome: {
    id: 'ribosome', name: 'Ribosomes', phrase: 'ribosomes', plural: 'ribosomes', colour: '#b98a55', job: 'The protein builders',
    fact: 'Ribosomes read a message from the nucleus and link amino acids together to build a protein. Here a whole row of them is reading one message.',
    look: 'Tiny tan blobs on a string.',
  },
  motor: {
    id: 'motor', name: 'Motor protein', phrase: 'a motor protein', plural: 'motor proteins', colour: '#ff8fd0', job: 'The delivery walker',
    fact: 'A motor protein really does walk! It steps along a track of the cell’s skeleton, hauling a bubble of cargo to where it is needed.',
    look: 'Two little feet carrying a bubble along a pale track.',
  },
  membrane: {
    id: 'membrane', name: 'Cell membrane', phrase: 'the cell membrane', plural: 'membranes', colour: '#f2b84b', job: 'The cell’s skin',
    fact: 'The cell membrane wraps the whole cell. It decides what gets in and what stays out. We came in through one of its gates, a channel protein.',
    look: 'The golden wall around everything.',
  },
};

/** The parts the robot is tested on, in the order the lab shows them. */
export const CLASSES: KindId[] = ['nucleus', 'mito', 'rougher', 'smoother', 'golgi', 'lysosome', 'centriole', 'vacuole'];
export const isClass = (k: KindId | null): boolean => !!k && CLASSES.includes(k);
