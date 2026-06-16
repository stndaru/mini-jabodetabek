// KRL Commuter Line — Jabodetabek (Greater Jakarta) network data.
//
// Coordinates are [lng, lat] (GeoJSON order) and are approximate, hand-curated
// from public knowledge of station locations. They are accurate enough for a
// visual schedule-driven simulation in the spirit of Mini Tokyo 3D, but are not
// survey-grade. Interchange stations are defined once and reused across lines.

export interface Station {
  id: string;
  name: string;
  coord: [number, number]; // [lng, lat]
}

export interface Line {
  id: string;
  name: string;
  color: string;
  /** Ordered station ids from one terminus to the other. */
  stations: string[];
}

// --- Stations -------------------------------------------------------------
// One entry per physical station; shared between lines where they interchange.
export const STATIONS: Record<string, Station> = {
  // Bogor Line corridor
  jakartakota: { id: "jakartakota", name: "Jakarta Kota", coord: [106.8136, -6.1376] },
  jayakarta: { id: "jayakarta", name: "Jayakarta", coord: [106.8175, -6.1437] },
  manggabesar: { id: "manggabesar", name: "Mangga Besar", coord: [106.8232, -6.149] },
  sawahbesar: { id: "sawahbesar", name: "Sawah Besar", coord: [106.8294, -6.1606] },
  juanda: { id: "juanda", name: "Juanda", coord: [106.8307, -6.1666] },
  gondangdia: { id: "gondangdia", name: "Gondangdia", coord: [106.832, -6.1862] },
  cikini: { id: "cikini", name: "Cikini", coord: [106.841, -6.1985] },
  manggarai: { id: "manggarai", name: "Manggarai", coord: [106.8503, -6.2098] },
  tebet: { id: "tebet", name: "Tebet", coord: [106.858, -6.2261] },
  cawang: { id: "cawang", name: "Cawang", coord: [106.8623, -6.2426] },
  durenkalibata: { id: "durenkalibata", name: "Duren Kalibata", coord: [106.8556, -6.2562] },
  pasarminggubaru: { id: "pasarminggubaru", name: "Pasar Minggu Baru", coord: [106.85, -6.2641] },
  pasarminggu: { id: "pasarminggu", name: "Pasar Minggu", coord: [106.8442, -6.284] },
  tanjungbarat: { id: "tanjungbarat", name: "Tanjung Barat", coord: [106.8345, -6.3072] },
  lentengagung: { id: "lentengagung", name: "Lenteng Agung", coord: [106.8345, -6.3318] },
  univpancasila: { id: "univpancasila", name: "Universitas Pancasila", coord: [106.8344, -6.338] },
  univindonesia: { id: "univindonesia", name: "Universitas Indonesia", coord: [106.8318, -6.3608] },
  pondokcina: { id: "pondokcina", name: "Pondok Cina", coord: [106.8324, -6.369] },
  depokbaru: { id: "depokbaru", name: "Depok Baru", coord: [106.8221, -6.3914] },
  depok: { id: "depok", name: "Depok", coord: [106.819, -6.4002] },
  citayam: { id: "citayam", name: "Citayam", coord: [106.809, -6.447] },
  bojonggede: { id: "bojonggede", name: "Bojonggede", coord: [106.796, -6.479] },
  cilebut: { id: "cilebut", name: "Cilebut", coord: [106.7935, -6.5295] },
  bogor: { id: "bogor", name: "Bogor", coord: [106.7905, -6.5556] },
  // Nambo branch
  pondokrajeg: { id: "pondokrajeg", name: "Pondok Rajeg", coord: [106.832, -6.4665] },
  cibinong: { id: "cibinong", name: "Cibinong", coord: [106.854, -6.4838] },
  nambo: { id: "nambo", name: "Nambo", coord: [106.8865, -6.4905] },

  // Cikarang Line corridor (east)
  cikarang: { id: "cikarang", name: "Cikarang", coord: [107.152, -6.2566] },
  telagamurni: { id: "telagamurni", name: "Telaga Murni", coord: [107.11, -6.262] },
  cibitung: { id: "cibitung", name: "Cibitung", coord: [107.086, -6.264] },
  tambun: { id: "tambun", name: "Tambun", coord: [107.053, -6.2618] },
  bekasitimur: { id: "bekasitimur", name: "Bekasi Timur", coord: [107.006, -6.251] },
  bekasi: { id: "bekasi", name: "Bekasi", coord: [106.999, -6.2355] },
  kranji: { id: "kranji", name: "Kranji", coord: [106.968, -6.224] },
  cakung: { id: "cakung", name: "Cakung", coord: [106.943, -6.215] },
  klenderbaru: { id: "klenderbaru", name: "Klender Baru", coord: [106.93, -6.22] },
  buaran: { id: "buaran", name: "Buaran", coord: [106.923, -6.222] },
  klender: { id: "klender", name: "Klender", coord: [106.899, -6.216] },
  jatinegara: { id: "jatinegara", name: "Jatinegara", coord: [106.8705, -6.215] },
  matraman: { id: "matraman", name: "Matraman", coord: [106.8556, -6.2016] },
  // Central loop (shared by Cikarang services)
  sudirman: { id: "sudirman", name: "Sudirman", coord: [106.8232, -6.2014] },
  sudirmanbaru: { id: "sudirmanbaru", name: "Sudirman Baru", coord: [106.8205, -6.2008] },
  karet: { id: "karet", name: "Karet", coord: [106.817, -6.197] },
  tanahabang: { id: "tanahabang", name: "Tanah Abang", coord: [106.8108, -6.1862] },
  duri: { id: "duri", name: "Duri", coord: [106.793, -6.17] },
  angke: { id: "angke", name: "Angke", coord: [106.796, -6.1455] },
  kampungbandan: { id: "kampungbandan", name: "Kampung Bandan", coord: [106.817, -6.137] },
  // Pasar Senen side of the Cikarang loop (Jatinegara <-> Kampung Bandan)
  pondokjati: { id: "pondokjati", name: "Pondok Jati", coord: [106.8642, -6.2076] },
  kramat: { id: "kramat", name: "Kramat", coord: [106.8545, -6.1898] },
  gangsentiong: { id: "gangsentiong", name: "Gang Sentiong", coord: [106.8489, -6.1817] },
  pasarsenen: { id: "pasarsenen", name: "Pasar Senen", coord: [106.844, -6.1745] },
  kemayoran: { id: "kemayoran", name: "Kemayoran", coord: [106.8508, -6.1626] },
  rajawali: { id: "rajawali", name: "Rajawali", coord: [106.8327, -6.1437] },

  // Rangkasbitung Line corridor (southwest)
  palmerah: { id: "palmerah", name: "Palmerah", coord: [106.7975, -6.208] },
  kebayoran: { id: "kebayoran", name: "Kebayoran", coord: [106.7835, -6.239] },
  pondokranji: { id: "pondokranji", name: "Pondok Ranji", coord: [106.747, -6.2755] },
  jurangmangu: { id: "jurangmangu", name: "Jurangmangu", coord: [106.735, -6.284] },
  sudimara: { id: "sudimara", name: "Sudimara", coord: [106.722, -6.2895] },
  rawabuntu: { id: "rawabuntu", name: "Rawa Buntu", coord: [106.671, -6.3145] },
  serpong: { id: "serpong", name: "Serpong", coord: [106.662, -6.317] },
  cisauk: { id: "cisauk", name: "Cisauk", coord: [106.641, -6.326] },
  cicayur: { id: "cicayur", name: "Cicayur", coord: [106.617, -6.332] },
  parungpanjang: { id: "parungpanjang", name: "Parung Panjang", coord: [106.579, -6.345] },
  cilejit: { id: "cilejit", name: "Cilejit", coord: [106.545, -6.356] },
  daru: { id: "daru", name: "Daru", coord: [106.518, -6.362] },
  tenjo: { id: "tenjo", name: "Tenjo", coord: [106.464, -6.334] },
  tigaraksa: { id: "tigaraksa", name: "Tigaraksa", coord: [106.464, -6.358] },
  cikoya: { id: "cikoya", name: "Cikoya", coord: [106.45, -6.365] },
  maja: { id: "maja", name: "Maja", coord: [106.429, -6.366] },
  citeras: { id: "citeras", name: "Citeras", coord: [106.37, -6.37] },
  rangkasbitung: { id: "rangkasbitung", name: "Rangkasbitung", coord: [106.253, -6.365] },
  jatake: { id: "jatake", name: "Jatake", coord: [106.5975, -6.3385] },

  // Tangerang Line corridor (west)
  grogol: { id: "grogol", name: "Grogol", coord: [106.789, -6.165] },
  pesing: { id: "pesing", name: "Pesing", coord: [106.766, -6.162] },
  tamankota: { id: "tamankota", name: "Taman Kota", coord: [106.753, -6.16] },
  bojongindah: { id: "bojongindah", name: "Bojong Indah", coord: [106.734, -6.161] },
  rawabuaya: { id: "rawabuaya", name: "Rawa Buaya", coord: [106.72, -6.161] },
  kalideres: { id: "kalideres", name: "Kalideres", coord: [106.703, -6.161] },
  poris: { id: "poris", name: "Poris", coord: [106.672, -6.173] },
  batuceper: { id: "batuceper", name: "Batu Ceper", coord: [106.647, -6.184] },
  tanahtinggi: { id: "tanahtinggi", name: "Tanah Tinggi", coord: [106.636, -6.186] },
  tangerang: { id: "tangerang", name: "Tangerang", coord: [106.628, -6.192] },

  // Tanjung Priok Line (north)
  ancol: { id: "ancol", name: "Ancol", coord: [106.833, -6.127] },
  tanjungpriok: { id: "tanjungpriok", name: "Tanjung Priok", coord: [106.88, -6.105] },
};

// --- Lines ----------------------------------------------------------------
// Each line is modelled as a single linear corridor (terminus to terminus);
// trains run out-and-back along it. The central Cikarang loop is approximated
// as a linear Cikarang <-> Kampung Bandan corridor for simplicity.
export const LINES: Line[] = [
  {
    id: "bogor",
    name: "Bogor Line",
    color: "#d32f2f",
    stations: [
      "jakartakota", "jayakarta", "manggabesar", "sawahbesar", "juanda",
      "gondangdia", "cikini", "manggarai", "tebet", "cawang", "durenkalibata",
      "pasarminggubaru", "pasarminggu", "tanjungbarat", "lentengagung",
      "univpancasila", "univindonesia", "pondokcina", "depokbaru", "depok",
      "citayam", "bojonggede", "cilebut", "bogor",
    ],
  },
  {
    id: "nambo",
    name: "Nambo Line",
    color: "#f9a825",
    stations: [
      "jakartakota", "jayakarta", "manggabesar", "sawahbesar", "juanda",
      "gondangdia", "cikini", "manggarai", "tebet", "cawang", "durenkalibata",
      "pasarminggubaru", "pasarminggu", "tanjungbarat", "lentengagung",
      "univpancasila", "univindonesia", "pondokcina", "depokbaru", "depok",
      "citayam", "pondokrajeg", "cibinong", "nambo",
    ],
  },
  {
    id: "cikarang",
    name: "Cikarang Line",
    color: "#1565c0",
    stations: [
      "cikarang", "telagamurni", "cibitung", "tambun", "bekasitimur", "bekasi",
      "kranji", "cakung", "klenderbaru", "buaran", "klender", "jatinegara",
      "matraman", "manggarai", "sudirman", "sudirmanbaru", "karet", "tanahabang",
      "duri", "angke", "kampungbandan",
    ],
  },
  {
    id: "cikarangpse",
    name: "Cikarang Line",
    color: "#1565c0",
    stations: [
      "cikarang", "telagamurni", "cibitung", "tambun", "bekasitimur", "bekasi",
      "kranji", "cakung", "klenderbaru", "buaran", "klender", "jatinegara",
      "pondokjati", "kramat", "gangsentiong", "pasarsenen", "kemayoran",
      "rajawali", "kampungbandan",
    ],
  },
  {
    id: "rangkasbitung",
    name: "Rangkasbitung Line",
    color: "#2e7d32",
    stations: [
      "tanahabang", "palmerah", "kebayoran", "pondokranji", "jurangmangu",
      "sudimara", "rawabuntu", "serpong", "cisauk", "cicayur", "jatake",
      "parungpanjang", "cilejit", "daru", "tenjo", "tigaraksa", "cikoya", "maja",
      "citeras", "rangkasbitung",
    ],
  },
  {
    id: "tangerang",
    name: "Tangerang Line",
    color: "#6d4c41",
    stations: [
      "duri", "grogol", "pesing", "tamankota", "bojongindah", "rawabuaya",
      "kalideres", "poris", "batuceper", "tanahtinggi", "tangerang",
    ],
  },
  {
    id: "tanjungpriok",
    name: "Tanjung Priok Line",
    color: "#ec407a",
    stations: [
      "jakartakota", "kampungbandan", "ancol", "tanjungpriok",
    ],
  },
];

export const LINE_BY_ID = Object.fromEntries(LINES.map((l) => [l.id, l]));
