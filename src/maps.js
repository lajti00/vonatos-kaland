// ---------------------------------------------------------------
// Pályák. Mindegyik egy irányított sínhálózat (gráf):
//  - defs: élek (x, z) pontokon át. A csomópontoknál az első/utolsó két
//    pont egyenes szakasz, így a csatlakozó élek iránya megegyezik.
//  - nodes: csomópontok; 2 kimenet = váltó.
//  - stations: él + az él hosszának hányad része.
//  - bumps: hullámvasút módban egy él adott pontján plusz magasság (híd).
// ---------------------------------------------------------------
export const MAPS = {
  volgy: {
    name: 'Völgy',
    icon: '🏞️',
    defs: {
      AB1: { from: 'A', to: 'B', pts: [[-40, -90], [-30, -90], [20, -125], [90, -120], [135, -75], [150, -30], [150, -10], [150, 0]] },
      AB2: { from: 'A', to: 'B', pts: [[-40, -90], [-30, -90], [20, -80], [80, -70], [125, -50], [146, -25], [150, -10], [150, 0]] },
      BC: { from: 'B', to: 'C', pts: [[150, 0], [150, 10], [150, 60], [125, 108], [65, 130], [10, 130], [0, 130]] },
      CD1: { from: 'C', to: 'D', pts: [[0, 130], [-10, 130], [-70, 155], [-140, 150], [-188, 105], [-192, 45], [-168, 5], [-152, -25], [-150, -30], [-150, -40]] },
      CD2: { from: 'C', to: 'D', pts: [[0, 130], [-10, 130], [-55, 112], [-105, 75], [-135, 35], [-148, 0], [-150, -30], [-150, -40]] },
      DA: { from: 'D', to: 'A', pts: [[-150, -40], [-150, -50], [-138, -78], [-100, -93], [-50, -90], [-40, -90]] },
    },
    nodes: {
      A: { out: ['AB1', 'AB2'], sel: 1 },
      B: { out: ['BC'], sel: 0 },
      C: { out: ['CD1', 'CD2'], sel: 0 },
      D: { out: ['DA'], sel: 0 },
    },
    lake: { x: 5, z: 22, r: 36 },
    stations: [
      { name: 'Hegyalja', color: '#9b5de5', edge: 'DA', frac: 0.5 },
      { name: 'Cseresznye', color: '#ff5fa2', edge: 'AB2', frac: 0.42 },
      { name: 'Napfény', color: '#ffd23f', edge: 'BC', frac: 0.2 },
      { name: 'Erdőszél', color: '#3fbf4a', edge: 'CD1', frac: 0.38 },
    ],
    forest: 'Erdőszél',
    bumps: [],
    loops: 1, // extrém módban ennyi hurok kerül a legegyenesebb szabad szakaszokra
    tunnels: 2, // ennyi alagút (ha elfér: hosszú, enyhe kanyar, más sín nincs a közelben)
  },

  // Nyolcas alakú pálya: a két hurok középen keresztezi egymást.
  // Mindkét hurokban van egy váltó egy hosszabb, külső kerülőúttal.
  nyolcas: {
    name: 'Nyolcas-tó',
    icon: '♾️',
    defs: {
      C1: { from: 'E2', to: 'W1', pts: [[110, 75], [100, 75], [60, 60], [0, 0], [-60, -60], [-90, -75], [-100, -75]] },
      C2: { from: 'W2', to: 'E1', pts: [[-110, 75], [-100, 75], [-60, 60], [0, 0], [60, -60], [90, -75], [100, -75]] },
      EIN: { from: 'E1', to: 'E2', pts: [[100, -75], [110, -75], [150, -60], [178, 0], [150, 60], [120, 75], [110, 75]] },
      EOUT: { from: 'E1', to: 'E2', pts: [[100, -75], [110, -75], [170, -118], [240, -80], [262, 0], [228, 85], [160, 105], [120, 75], [110, 75]] },
      WIN: { from: 'W1', to: 'W2', pts: [[-100, -75], [-110, -75], [-150, -60], [-178, 0], [-150, 60], [-120, 75], [-110, 75]] },
      WOUT: { from: 'W1', to: 'W2', pts: [[-100, -75], [-110, -75], [-170, -118], [-240, -80], [-262, 0], [-228, 85], [-160, 105], [-120, 75], [-110, 75]] },
    },
    nodes: {
      E1: { out: ['EIN', 'EOUT'], sel: 0 },
      E2: { out: ['C1'], sel: 0 },
      W1: { out: ['WIN', 'WOUT'], sel: 1 },
      W2: { out: ['C2'], sel: 0 },
    },
    lake: { x: 128, z: 0, r: 26 },
    stations: [
      { name: 'Malom', color: '#9b5de5', edge: 'C1', frac: 0.16 },
      { name: 'Kikötő', color: '#ff5fa2', edge: 'EIN', frac: 0.5 },
      { name: 'Virágos', color: '#ffd23f', edge: 'C2', frac: 0.84 },
      { name: 'Fenyves', color: '#3fbf4a', edge: 'WOUT', frac: 0.5 },
    ],
    forest: 'Fenyves',
    loops: 2,
    tunnels: 2,
    // a középső kereszteződésnél a C1 ág híddal megy át a C2 fölött
    bumps: [{ edge: 'C1', x: 0, z: 0, h: 9, r: 75 }],
  },
};
