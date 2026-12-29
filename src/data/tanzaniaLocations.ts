import type { CouncilKind } from '../utils/text';

/**
 * Comprehensive Tanzania administrative reference data (all 31 Regions, Districts,
 * and key Wards) used to power modern cascading searchable dropdowns.
 * Users can also type and confirm any custom District, Ward, or School name.
 */
export interface TanzaniaDistrictEntry {
  name: string;
  councilType?: CouncilKind;
}

export const TANZANIA_REGIONS_DATA: Record<string, TanzaniaDistrictEntry[]> = {
  ARUSHA: [
    { name: 'ARUSHA JIJI', councilType: 'MANISPAA' },
    { name: 'ARUSHA', councilType: 'WILAYA' },
    { name: 'KARATU', councilType: 'WILAYA' },
    { name: 'LONGIDO', councilType: 'WILAYA' },
    { name: 'MERU', councilType: 'WILAYA' },
    { name: 'MONDULI', councilType: 'WILAYA' },
    { name: 'NGORONGORO', councilType: 'WILAYA' },
  ],
  'DAR ES SALAAM': [
    { name: 'ILALA', councilType: 'MANISPAA' },
    { name: 'KIGAMBONI', councilType: 'MANISPAA' },
    { name: 'KINONDONI', councilType: 'MANISPAA' },
    { name: 'TEMEKE', councilType: 'MANISPAA' },
    { name: 'UBUNGO', councilType: 'MANISPAA' },
  ],
  DODOMA: [
    { name: 'BAHI', councilType: 'WILAYA' },
    { name: 'CHAMWINO', councilType: 'WILAYA' },
    { name: 'CHEMBA', councilType: 'WILAYA' },
    { name: 'DODOMA JIJI', councilType: 'MANISPAA' },
    { name: 'KONDOA', councilType: 'WILAYA' },
    { name: 'KONDOA MJI', councilType: 'MANISPAA' },
    { name: 'KONGWA', councilType: 'WILAYA' },
    { name: 'MPWAPWA', councilType: 'WILAYA' },
  ],
  GEITA: [
    { name: 'BUKOMBE', councilType: 'WILAYA' },
    { name: 'CHATO', councilType: 'WILAYA' },
    { name: 'GEITA', councilType: 'WILAYA' },
    { name: 'GEITA MJI', councilType: 'MANISPAA' },
    { name: 'MBOGWE', councilType: 'WILAYA' },
    { name: 'NYANG’HWALE', councilType: 'WILAYA' },
  ],
  IRINGA: [
    { name: 'IRINGA', councilType: 'WILAYA' },
    { name: 'IRINGA MJINI', councilType: 'MANISPAA' },
    { name: 'KILOLO', councilType: 'WILAYA' },
    { name: 'MAFINGA MJI', councilType: 'MANISPAA' },
    { name: 'MUFINDI', councilType: 'WILAYA' },
  ],
  KAGERA: [
    { name: 'BIHARAMULO', councilType: 'WILAYA' },
    { name: 'BUKOBA', councilType: 'WILAYA' },
    { name: 'BUKOBA MJINI', councilType: 'MANISPAA' },
    { name: 'KARAGWE', councilType: 'WILAYA' },
    { name: 'KYERWA', councilType: 'WILAYA' },
    { name: 'MISSENYI', councilType: 'WILAYA' },
    { name: 'MULEBA', councilType: 'WILAYA' },
    { name: 'NGARA', councilType: 'WILAYA' },
  ],
  KATAVI: [
    { name: 'MLELE', councilType: 'WILAYA' },
    { name: 'MPANDA', councilType: 'WILAYA' },
    { name: 'MPANDA MJINI', councilType: 'MANISPAA' },
    { name: 'NSIMBO', councilType: 'WILAYA' },
    { name: 'TANGANYIKA', councilType: 'WILAYA' },
  ],
  KIGOMA: [
    { name: 'BUHIGWE', councilType: 'WILAYA' },
    { name: 'KAKONKO', councilType: 'WILAYA' },
    { name: 'KASULU', councilType: 'WILAYA' },
    { name: 'KASULU MJI', councilType: 'MANISPAA' },
    { name: 'KIBONDO', councilType: 'WILAYA' },
    { name: 'KIGOMA', councilType: 'WILAYA' },
    { name: 'KIGOMA UJIJI', councilType: 'MANISPAA' },
    { name: 'UVINZA', councilType: 'WILAYA' },
  ],
  KILIMANJARO: [
    { name: 'HAI', councilType: 'WILAYA' },
    { name: 'MOSHI', councilType: 'WILAYA' },
    { name: 'MOSHI MJINI', councilType: 'MANISPAA' },
    { name: 'MWANGA', councilType: 'WILAYA' },
    { name: 'ROMBO', councilType: 'WILAYA' },
    { name: 'SAME', councilType: 'WILAYA' },
    { name: 'SIHA', councilType: 'WILAYA' },
  ],
  LINDI: [
    { name: 'KILWA', councilType: 'WILAYA' },
    { name: 'LINDI', councilType: 'WILAYA' },
    { name: 'LINDI MJINI', councilType: 'MANISPAA' },
    { name: 'LIWALE', councilType: 'WILAYA' },
    { name: 'MTAMA', councilType: 'WILAYA' },
    { name: 'NACHINGWEA', councilType: 'WILAYA' },
    { name: 'RUANGWA', councilType: 'WILAYA' },
  ],
  MANYARA: [
    { name: 'BABATI', councilType: 'WILAYA' },
    { name: 'BABATI MJI', councilType: 'MANISPAA' },
    { name: 'HANANG', councilType: 'WILAYA' },
    { name: 'KITETO', councilType: 'WILAYA' },
    { name: 'MBULU', councilType: 'WILAYA' },
    { name: 'MBULU MJI', councilType: 'MANISPAA' },
    { name: 'SIMANJIRO', councilType: 'WILAYA' },
  ],
  MARA: [
    { name: 'BUNDA', councilType: 'WILAYA' },
    { name: 'BUNDA MJI', councilType: 'MANISPAA' },
    { name: 'BUTIAMA', councilType: 'WILAYA' },
    { name: 'MUSOMA', councilType: 'WILAYA' },
    { name: 'MUSOMA MJINI', councilType: 'MANISPAA' },
    { name: 'RORYA', councilType: 'WILAYA' },
    { name: 'SERENGETI', councilType: 'WILAYA' },
    { name: 'TARIME', councilType: 'WILAYA' },
    { name: 'TARIME MJI', councilType: 'MANISPAA' },
  ],
  MBEYA: [
    { name: 'BUSOKELO', councilType: 'WILAYA' },
    { name: 'CHUNYA', councilType: 'WILAYA' },
    { name: 'KYELA', councilType: 'WILAYA' },
    { name: 'MBARALI', councilType: 'WILAYA' },
    { name: 'MBEYA', councilType: 'WILAYA' },
    { name: 'MBEYA JIJI', councilType: 'MANISPAA' },
    { name: 'RUNGWE', councilType: 'WILAYA' },
  ],
  MOROGORO: [
    { name: 'GAIRO', councilType: 'WILAYA' },
    { name: 'IFAKARA MJI', councilType: 'MANISPAA' },
    { name: 'KILOMBERO', councilType: 'WILAYA' },
    { name: 'KILOSA', councilType: 'WILAYA' },
    { name: 'MALINYI', councilType: 'WILAYA' },
    { name: 'MLIMBA', councilType: 'WILAYA' },
    { name: 'MOROGORO', councilType: 'WILAYA' },
    { name: 'MOROGORO MJINI', councilType: 'MANISPAA' },
    { name: 'MVOMERO', councilType: 'WILAYA' },
    { name: 'ULANGA', councilType: 'WILAYA' },
  ],
  MTWARA: [
    { name: 'MASASI', councilType: 'WILAYA' },
    { name: 'MASASI MJI', councilType: 'MANISPAA' },
    { name: 'MTWARA', councilType: 'WILAYA' },
    { name: 'MTWARA MIKINDANI', councilType: 'MANISPAA' },
    { name: 'NANYAMBA MJI', councilType: 'MANISPAA' },
    { name: 'NANYUMBU', councilType: 'WILAYA' },
    { name: 'NEWALA', councilType: 'WILAYA' },
    { name: 'NEWALA MJI', councilType: 'MANISPAA' },
    { name: 'TANDAHIMBA', councilType: 'WILAYA' },
  ],
  MWANZA: [
    { name: 'BUCHOSA', councilType: 'WILAYA' },
    { name: 'ILEMELA', councilType: 'MANISPAA' },
    { name: 'KWIMBA', councilType: 'WILAYA' },
    { name: 'MAGU', councilType: 'WILAYA' },
    { name: 'MISUNGWI', councilType: 'WILAYA' },
    { name: 'NYAMAGANA', councilType: 'MANISPAA' },
    { name: 'SENGEREMA', councilType: 'WILAYA' },
    { name: 'UKEREWE', councilType: 'WILAYA' },
  ],
  NJOMBE: [
    { name: 'LUDEWA', councilType: 'WILAYA' },
    { name: 'MAKAMBAKO MJI', councilType: 'MANISPAA' },
    { name: 'MAKETE', councilType: 'WILAYA' },
    { name: 'NJOMBE', councilType: 'WILAYA' },
    { name: 'NJOMBE MJI', councilType: 'MANISPAA' },
    { name: 'WANGING’OMBE', councilType: 'WILAYA' },
  ],
  PWANI: [
    { name: 'BAGAMOYO', councilType: 'WILAYA' },
    { name: 'CHALINZE', councilType: 'WILAYA' },
    { name: 'KIBAHA', councilType: 'WILAYA' },
    { name: 'KIBAHA MJI', councilType: 'MANISPAA' },
    { name: 'KIBITI', councilType: 'WILAYA' },
    { name: 'KISARAWE', councilType: 'WILAYA' },
    { name: 'MAFIA', councilType: 'WILAYA' },
    { name: 'MKURANGA', councilType: 'WILAYA' },
    { name: 'RUFIJI', councilType: 'WILAYA' },
  ],
  RUKWA: [
    { name: 'KALAMBO', councilType: 'WILAYA' },
    { name: 'NKASI', councilType: 'WILAYA' },
    { name: 'SUMBAWANGA', councilType: 'WILAYA' },
    { name: 'SUMBAWANGA MJINI', councilType: 'MANISPAA' },
  ],
  RUVUMA: [
    { name: 'MADABA', councilType: 'WILAYA' },
    { name: 'MBINGA', councilType: 'WILAYA' },
    { name: 'MBINGA MJI', councilType: 'MANISPAA' },
    { name: 'NAMTUMBO', councilType: 'WILAYA' },
    { name: 'NYASA', councilType: 'WILAYA' },
    { name: 'SONGEA', councilType: 'WILAYA' },
    { name: 'SONGEA MJINI', councilType: 'MANISPAA' },
    { name: 'TUNDURU', councilType: 'WILAYA' },
  ],
  SHINYANGA: [
    { name: 'KAHAMA', councilType: 'MANISPAA' },
    { name: 'KISHAPU', councilType: 'WILAYA' },
    { name: 'MSALALA', councilType: 'WILAYA' },
    { name: 'SHINYANGA', councilType: 'WILAYA' },
    { name: 'SHINYANGA MJINI', councilType: 'MANISPAA' },
    { name: 'USHETU', councilType: 'WILAYA' },
  ],
  SIMIYU: [
    { name: 'BARIADI', councilType: 'WILAYA' },
    { name: 'BARIADI MJI', councilType: 'MANISPAA' },
    { name: 'BUSEGA', councilType: 'WILAYA' },
    { name: 'ITILIMA', councilType: 'WILAYA' },
    { name: 'MASWA', councilType: 'WILAYA' },
    { name: 'MEATU', councilType: 'WILAYA' },
  ],
  SINGIDA: [
    { name: 'IKUNGI', councilType: 'WILAYA' },
    { name: 'IRAMBA', councilType: 'WILAYA' },
    { name: 'ITIGI', councilType: 'WILAYA' },
    { name: 'MANYONI', councilType: 'WILAYA' },
    { name: 'MKALAMA', councilType: 'WILAYA' },
    { name: 'SINGIDA', councilType: 'WILAYA' },
    { name: 'SINGIDA MJINI', councilType: 'MANISPAA' },
  ],
  SONGWE: [
    { name: 'ILEJE', councilType: 'WILAYA' },
    { name: 'MBOZI', councilType: 'WILAYA' },
    { name: 'MOMBA', councilType: 'WILAYA' },
    { name: 'SONGWE', councilType: 'WILAYA' },
    { name: 'TUNDUMA MJI', councilType: 'MANISPAA' },
  ],
  TABORA: [
    { name: 'IGUNGA', councilType: 'WILAYA' },
    { name: 'KALIUA', councilType: 'WILAYA' },
    { name: 'NZEGA', councilType: 'WILAYA' },
    { name: 'NZEGA MJI', councilType: 'MANISPAA' },
    { name: 'SIKONGE', councilType: 'WILAYA' },
    { name: 'TABORA MJINI', councilType: 'MANISPAA' },
    { name: 'URAMBO', councilType: 'WILAYA' },
    { name: 'UYUI', councilType: 'WILAYA' },
  ],
  TANGA: [
    { name: 'BUMBULI', councilType: 'WILAYA' },
    { name: 'HANDENI', councilType: 'WILAYA' },
    { name: 'HANDENI MJI', councilType: 'MANISPAA' },
    { name: 'KILINDI', councilType: 'WILAYA' },
    { name: 'KOROGWE', councilType: 'WILAYA' },
    { name: 'KOROGWE MJI', councilType: 'MANISPAA' },
    { name: 'LUSHOTO', councilType: 'WILAYA' },
    { name: 'MKINGA', councilType: 'WILAYA' },
    { name: 'MUHEZA', councilType: 'WILAYA' },
    { name: 'PANGANI', councilType: 'WILAYA' },
    { name: 'TANGA JIJI', councilType: 'MANISPAA' },
  ],
  'KASKAZINI PEMBA': [
    { name: 'MICHEWENI', councilType: 'WILAYA' },
    { name: 'WETE', councilType: 'WILAYA' },
  ],
  'KASKAZINI UNGUJA': [
    { name: 'KASKAZINI A', councilType: 'WILAYA' },
    { name: 'KASKAZINI B', councilType: 'WILAYA' },
  ],
  'KUSINI PEMBA': [
    { name: 'CHAKE CHAKE', councilType: 'WILAYA' },
    { name: 'MKOANI', councilType: 'WILAYA' },
  ],
  'KUSINI UNGUJA': [
    { name: 'KATI', councilType: 'WILAYA' },
    { name: 'KUSINI', councilType: 'WILAYA' },
  ],
  'MJINI MAGHARIBI': [
    { name: 'MAGHARIBI A', councilType: 'WILAYA' },
    { name: 'MAGHARIBI B', councilType: 'WILAYA' },
    { name: 'MJINI', councilType: 'MANISPAA' },
  ],
};

/**
 * Common official wards per district (users can also search & add any other ward directly).
 */
export const TANZANIA_WARDS_BY_DISTRICT: Record<string, string[]> = {
  ILALA: ['BUGURUNI', 'CHANIKA', 'GEREZANI', 'GONGOLAMBOTO', 'ILALA', 'JANGWANI', 'KARIAAKOO', 'KIPATA', 'KIPAWA', 'KISUTU', 'KITUNDA', 'KIVUKONI', 'KIVULE', 'KIWALANI', 'MCHIKICHINI', 'MSONGOLA', 'PUGU', 'SEGEREA', 'TABATA', 'UKONGA', 'UPANGA MAGHARIBI', 'UPANGA MASHARIKI', 'VINGUNGUTI'],
  KINONDONI: ['BUNJU', 'HANANASIF', 'KAWE', 'KIGOGO', 'KIJITONYAMA', 'KINONDONI', 'KUNDUCHI', 'MABWEPANDE', 'MAGOMENI', 'MAKUMBUSHO', 'MBWENI', 'MIKOCHENI', 'MSASANI', 'MWANANYAMALA', 'MZIMUNI', 'NDUGUMBI', 'TANDALE', 'WAZO'],
  TEMEKE: ['AZIMIO', 'BUZA', 'CHAMAZI', 'CHANG’OMBE', 'CHARAMBE', 'KEKO', 'KIBURUGWA', 'KILAKALA', 'KURASINI', 'MAKANGARAWE', 'MBAGALA', 'MBAGALA KUU', 'MTONI', 'SANDALI', 'TANDIKA', 'TEMEKE', 'TOANGOMA', 'YOMBO VITUKA'],
  UBUNGO: ['Goba', 'KIBAMBA', 'KIMARA', 'KWEMBE', 'MABIBO', 'MAKUBURI', 'MAKURUMULA', 'MANZESE', 'MBEZI', 'MSIGANI', 'SARANGA', 'SINZA', 'UBUNGO'].map((w) => w.toUpperCase()),
  KIGAMBONI: ['KIGAMBONI', 'KIMBIJI', 'KISARAWE II', 'MJIMWEMA', 'PEMBA MNAZI', 'SOMANGILA', 'TUNGU', 'VIJIBWENI'],
  'MOROGORO MJINI': ['BIGWA', 'BWERU', 'CHAMWINO', 'KICHANGANI', 'KIHONDA', 'KILAKALA', 'KINGO', 'KINGOLWIRA', 'KIZINGA', 'LUHONGO', 'MAGADU', 'MAFIGA', 'MAZIMBU', 'MBUYUNI', 'MINDHU', 'MJIMKUU', 'MJIMPYA', 'MKUNDI', 'MWEMBESONGO', 'MWENGE', 'SABASABA', 'SULTAN AREA', 'TUBUYU', 'ULUGURU'],
  MOROGORO: ['BUNGO', 'BWAWANI', 'GWATA', 'KIBOGWA', 'KIBUKO', 'KINOLE', 'KIROKA', 'KISAKI', 'KISEMU', 'KOLERO', 'KUYUNI', 'LUHARA', 'MATOMBO', 'MIKESE', 'MKAMBARANI', 'MKUYUNI', 'MNG’OLOMBWA', 'MTOMBOZI', 'NGERENGERE', 'SELEMBA', 'SINGISA', 'TAWA', 'TEGETERO', 'TOMONDO', 'TUNUNGUO'],
  'DODOMA JIJI': ['CHAHWA', 'CHAMWINO', 'DODOMA MAKULU', 'HAZINA', 'HOMBOZA', 'IGUNDU', 'IPAGALA', 'IYUMBU', 'KIKUYU KASKAZINI', 'KIKUYU KUSINI', 'KILIMANI', 'KIWANJA CHA NDEGE', 'KIZOTA', 'MADUKANI', 'MAJENGO', 'MAKUTUPORA', 'MBALAWALA', 'MIYUJI', 'MPUNGUZI', 'MSALATO', 'MTUMBA', 'NDOGOWE', 'NKUHUNGU', 'NZUGUNI', 'TAMBUKARELI', 'UHURU', 'VIWANDANI', 'ZUZU'],
  'ARUSHA JIJI': ['BARA', 'ELERA', 'ENGUTOTO', 'KALOLENI', 'KATI', 'KIMANDOLU', 'LEMARA', 'LEVOLOSI', 'MOSHONO', 'MURRIET', 'NGARENARO', 'OLORIEN', 'OSUNYAI JR', 'SAKINA', 'SEKEI', 'SINONI', 'SOKON I', 'SOMBETINI', 'TERRAT', 'THEMI', 'UNGA LIMITED'],
  NYAMAGANA: ['BUHONGWA', 'BUTIMBA', 'IGOGO', 'IGOMA', 'ISAMIILO', 'KISHIRI', 'LUCHELELE', 'LWANIMA', 'MAHITIA', 'MBATINI', 'MIRONGO', 'MKOLANI', 'MPATIE', 'NYAMAGANA', 'NYEGEZI', 'PAMBA'],
  ILEMELA: ['BUGOGWA', 'BUSWELU', 'IBUNGILO', 'ILEMELA', 'KAWEKAMO', 'KAHAMA', 'KIRUMBA', 'KISEKE', 'KITANGIRI', 'MECCO', 'NYAKATO', 'NYAMANORO', 'PASIANSI', 'SANGABUYE', 'SHIBULA'],
  'MBEYA JIJI': ['GHANA', 'IDUDA', 'IGANZO', 'IGAWILO', 'ILEMI', 'ILOMBA', 'ISANGA', 'ISYESYE', 'ITAGANO', 'ITENDE', 'ITIJI', 'IWAMBI', 'IYELA', 'IYUNGA', 'KALOBE', 'MAANGA', 'MAENDELEO', 'MAJENGO', 'MWAKIBETE', 'MWANSANGA', 'MWANSEKWA', 'NSALAGA', 'NSONDE', 'RUANDA', 'SISIMBA', 'SOKOMATOLA'],
  'TANGA JIJI': ['CENTRAL', 'CHUMBAGENI', 'DUGA', 'KIOMONI', 'KIRARE', 'MABANDA', 'MABOKWENI', 'MAJENGO', 'MAKORORA', 'MARUNGU', 'MAWENI', 'MSAMBWENI', 'MWANZANGE', 'MWANZANI', 'MZIZIMA', 'NGAMIANI KASKAZINI', 'NGAMIANI KATI', 'NGAMIANI KUSINI', 'PONGWE', 'TANGASISI', 'TONGONI', 'USAGARA'],
  'MOSHI MJINI': ['BOMA MBUZI', 'BONDENI', 'KALOLENI', 'KARANGA', 'KIBORLONI', 'KILIMANJARO', 'KIUSA', 'KORONGONI', 'LONGUO B', 'MAJENGO', 'MAWENZI', 'MFUMUNI', 'MJI MPYA', 'MSARANGA', 'NJORO', 'PASUA', 'RAU', 'SOWETO'],
  'IRINGA MJINI': ['GANGILONGA', 'ILALA', 'ISAKALILO', 'KITANZINI', 'KITWIRU', 'KIWESA', 'KWAKILOSA', 'MAKORONGONI', 'MKIMBIZI', 'MKWAWA', 'MLANDEGE', 'MSHINDO', 'MTWIVILA', 'MWANGATA', 'NDULI', 'RUHUA'],
  'SONGEA MJINI': ['BOMBA MBILI', 'LILAMBO', 'LIZABONI', 'MAJENGO', 'MAJIMAJI', 'MATARAWE', 'MATOGORO', 'MFARAMSA', 'MISUFUNI', 'MJIMWEMA', 'MLETELA', 'MSAMALA', 'MSHANGANO', 'MWENGEMSHINDO', 'NDILIMALITEMBO', 'RUHUVI', 'RUVUMA', 'SEEDFARM', 'SUBIRA', 'TANGA'],
  'MTWARA MIKINDANI': ['CHIKONGOLA', 'CHUNO', 'JANGWANI', 'KISUNGULE', 'LIKOMBE', 'MAGENGENI', 'MAGOMENI', 'MAJENGO', 'MITENGO', 'MTWARA MJINI', 'NAINDWA', 'RAHALE', 'RELI', 'SHANGANI', 'UFUKONI', 'VIGAENI'],
  'TABORA MJINI': ['CHEMCHEM', 'GONGONI', 'IFUCHA', 'IKOMWA', 'IPULI', 'ISEVYA', 'ITETEMIA', 'KAKOLA', 'KANYENYE', 'KILOLENI', 'KITETE', 'MALOLO', 'MAPAMBANO', 'MBIJI', 'MISHAMO', 'MPELA', 'MWINYI', 'NG’AMBO', 'Ndevelwa'.toUpperCase(), 'TAMBUKARELI', 'TONGONI', 'UYUI'],
  'SHINYANGA MJINI': ['CHAMAGUHA', 'CHIBE', 'IBADAKULI', 'IBINZAMATA', 'Kambarage'.toUpperCase(), 'KITANGILI', 'KIZUMBI', 'KOLANDOTO', 'LUBAGA', 'MJINI', 'MWAMALILI', 'MWAWASA', 'NDALA', 'NDEMBEZI', 'NGOKOLO', 'OLD SHINYANGA'],
  'BUKOBA MJINI': ['BAKUNBA', 'BILELE', 'BUHEMBWE', 'HAMUGEMBE', 'Ijuganyundo'.toUpperCase(), 'KAGOROGORO', 'KAHORORO', 'KASHAI', 'KIBETA', 'KITENDAGURO', 'MIEMBENI', 'NSHAMBYA', 'NYANGA', 'RUGAZINA', 'RWAMISHE'],
  'MUSOMA MJINI': ['BUABWA', 'BWERI', 'IRINGO', 'KAMUNYONGE', 'KIGERA', 'KITAIJI', 'MAKOKO', 'MKENDO', 'MWIGOBERO', 'MWISENGE', 'NYAKATO', 'NYAMATARE', 'NYASHO', 'RUWANGI'],
  'KIGOMA UJIJI': ['BANGWE', 'BUHANDA', 'BUSINDE', 'BUZEBA', 'GUNGU', 'KAGERA', 'KASIMBU', 'KASINGIRIMA', 'KATUBUKA', 'KIBIRIZI', 'KIGOMA', 'KIPAMPA', 'KITONGONI', 'MACHINJIONI', 'MAJENGO', 'MWANGA KASKAZINI', 'MWANGA KUSINI', 'RUBUGA', 'RUSIMBI'],
  'KIBAHA MJI': ['KIBAHA', 'KONGOWE', 'MAILIMOJA', 'MISUGUSUGU', 'MSANGANI', 'PANGANI', 'PICHA YA NDEGE', 'SOFU', 'TANGINI', 'TUMBI', 'VISIGA'],
  BAGAMOYO: ['DUNDA', 'FUKAYOSI', 'KERENGE', 'KIROMO', 'KISUTU', 'MAGOMENI', 'MAKURUNGE', 'MAPINGA', 'NIANJEMA', 'YOMBO', 'ZINGA'],
  CHALINZE: ['BILINGE', 'BWILINGU', 'KIBINDU', 'KIWANGWA', 'LUGOBA', 'MANDERA', 'MBWEWE', 'MKANGE', 'MSATA', 'MSOGA', 'PERA', 'TALAWANDA', 'UBENA', 'VIGWAZA'],
  'SINGIDA MJINI': ['IPEMBE', 'KINDA', 'KISAKI', 'MANDewa'.toUpperCase(), 'MINGA', 'MISUNA', 'MITUNDURUNI', 'MTAMAA', 'MUNGUMAJI', 'MWANKOKO', 'UHAMAKA', 'UNYAMIKUMBI', 'UNYIANGA', 'UTEMI'],
  'LINDI MJINI': ['CHIKONJI', 'JAMHURI', 'KITUMBI', 'MACHINGA', 'MATOPENI', 'MIKENDO', 'MINGOYO', 'MITANDI', 'MNAZIMMOJA', 'MSINJAHILI', 'MTANDA', 'MWENGE', 'NCHINGA', 'NDORO', 'NG’APA', 'RAHALE', 'RASBURA', 'TANDANGONGO', 'WAILES'],
  'SUMBAWANGA MJINI': ['CHANJI', 'IZIA', 'KASENSE', 'KATANDALA', 'KIZWITE', 'MAJENGO', 'MALANGALI', 'MATANGA', 'MAZWI', 'MILANZI', 'MOMOKA', 'NTENDO', 'OLD SUMBAWANGA', 'PITO', 'SENGA'],
  'KAHAMA': ['BUSOKA', 'IYENZE', 'KAGONGWA', 'KAHAMA MJINI', 'KILAGO', 'KINAGA', 'MAJANGO', 'MALUNGA', 'MHANDU', 'MHONGOLO', 'MNAZIMMOJA', 'MWENDAKULIMA', 'NYASUBI', 'NYIHOGO', 'WENDELE', 'ZONGOMELA'],
  'GEITA MJI': ['BOMBAMBILI', 'BULELA', 'BUNGO', 'IHANAMILO', 'KALANGALALA', 'KANYALA', 'KASAMWA', 'MGUSU', 'MTARUNGU', 'NYANKUMBU', 'SHILOLELI'],
  KILOSA: ['BEREGA', 'CHAZUNGWA', 'DUMILA', 'KIDAWE', 'KILOSA', 'KIMAMBA', 'KISANGA', 'LUMUMA', 'MABWEREBWERE', 'MAGOLE', 'MAGOMENI', 'MAGUBIKE', 'MALOLO', 'MASANZE', 'MKUMI', 'MSOWERO', 'MTUMBATU', 'MVUMI', 'PARAKUIYO', 'RUDEWA', 'RUHEMBE', 'TINDIGA', 'ULAYA', 'ZOMBO'],
  MVOMERO: ['BUNDUNDI', 'DIONGOYA', 'DOMA', 'HEMBETI', 'HOMBOZA', 'KANGA', 'KIBATI', 'KIKEO', 'LANGALI', 'LUBALA', 'MASKATI', 'MELELA', 'MGETA', 'MHONDA', 'Mkindo'.toUpperCase(), 'MLALI', 'MTIBWA', 'MVOMERO', 'MZUMBE', 'NYANDIRA', 'SUNGURA', 'TCHINDO'],
  KILOMBERO: ['CHISANO', 'CHITA', 'IDETE', 'IFAKARA', 'KIBAONI', 'KIDATU', 'KISAWASAWA', 'LUMEMO', 'MANG’ULA', 'MBINGU', 'MCHOMBE', 'MKULA', 'MLABANI', 'MNGETA', 'MSOLWA', 'NAMAWALA', 'SANJE', 'SIGNALI', 'UCHINDILE'],
};

export const TANZANIA_REGIONS: string[] = Object.keys(TANZANIA_REGIONS_DATA).sort();

export function getDistrictEntriesForRegion(region?: string): TanzaniaDistrictEntry[] {
  const key = (region || '').trim().toUpperCase();
  if (!key) return [];
  return TANZANIA_REGIONS_DATA[key] || [];
}

export function getDistrictNamesForRegion(region?: string): string[] {
  return getDistrictEntriesForRegion(region).map((d) => d.name);
}

export function inferCouncilTypeForDistrict(
  region: string | undefined,
  district: string | undefined
): CouncilKind {
  const dClean = (district || '').trim().toUpperCase();
  if (!dClean) return 'WILAYA';
  const entries = getDistrictEntriesForRegion(region);
  const exact = entries.find((e) => e.name === dClean);
  if (exact?.councilType) return exact.councilType;
  if (/\b(MANISPAA|MUNICIPAL|JIJI|CITY|MJINI|MJI|MIKINDANI|UJIJI)\b/.test(dClean)) {
    return 'MANISPAA';
  }
  return 'WILAYA';
}

export function getWardsForDistrict(district?: string, extraWards: string[] = []): string[] {
  const dClean = (district || '')
    .trim()
    .toUpperCase()
    .replace(/^HALMASHAURI\s+YA\s+(?:WILAYA|MANISPAA)\s+(?:YA\s+)?/i, '')
    .trim();
  const preset = TANZANIA_WARDS_BY_DISTRICT[dClean] || [];
  const merged = new Set<string>();
  for (const w of [...preset, ...extraWards]) {
    const clean = (w || '').trim().toUpperCase();
    if (clean) merged.add(clean);
  }
  return Array.from(merged).sort();
}

/* ==========================================================================
   FULL TANZANIA DATASET LOADERS (served lazily from /public/data/*)
   - 31 Regions, 197 Councils/Districts, 4,500+ Wards & Shehias
   - 17,584 Primary Schools across all 26 Mainland regions (with PS codes)
   ========================================================================== */

export interface FullTanzaniaDistrict {
  name: string;
  councilType: CouncilKind;
  wards: string[];
}

export interface FullTanzaniaRegion {
  slug: string;
  hasSchoolsFile: boolean;
  districts: FullTanzaniaDistrict[];
}

export type TanzaniaLocationsMap = Record<string, FullTanzaniaRegion>;
/** Compact tuple: [schoolName, nectaPsCodeOrEmpty] */
export type SchoolTuple = [string, string];
export type RegionSchoolsMap = Record<string, SchoolTuple[]>;

let cachedLocationsPromise: Promise<TanzaniaLocationsMap | null> | null = null;
const cachedRegionSchools = new Map<string, Promise<RegionSchoolsMap>>();

function normalizeDistrictKey(district?: string): string {
  return (district || '')
    .trim()
    .toUpperCase()
    .replace(/^HALMASHAURI\s+YA\s+(?:WILAYA|MANISPAA)\s+(?:YA\s+)?/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function loadAllTanzaniaLocations(): Promise<TanzaniaLocationsMap | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (!cachedLocationsPromise) {
    cachedLocationsPromise = fetch('/data/tanzania-locations.json', { cache: 'force-cache' })
      .then((res) => (res.ok ? (res.json() as Promise<TanzaniaLocationsMap>) : null))
      .catch(() => {
        cachedLocationsPromise = null;
        return null;
      });
  }
  return cachedLocationsPromise;
}

export function loadSchoolsForRegion(
  region: string | undefined,
  locationsMap: TanzaniaLocationsMap | null
): Promise<RegionSchoolsMap> {
  const rKey = (region || '').trim().toUpperCase();
  if (!rKey || !locationsMap || typeof window === 'undefined') {
    return Promise.resolve({});
  }
  const regionMeta = locationsMap[rKey];
  if (!regionMeta || !regionMeta.hasSchoolsFile || !regionMeta.slug) {
    return Promise.resolve({});
  }
  const existing = cachedRegionSchools.get(regionMeta.slug);
  if (existing) return existing;

  const promise = fetch(`/data/schools/${regionMeta.slug}.json`, { cache: 'force-cache' })
    .then((res) => (res.ok ? (res.json() as Promise<RegionSchoolsMap>) : {}))
    .catch(() => {
      cachedRegionSchools.delete(regionMeta.slug);
      return {};
    });
  cachedRegionSchools.set(regionMeta.slug, promise);
  return promise;
}

export function getDistrictNamesFromMap(
  locationsMap: TanzaniaLocationsMap | null,
  region?: string
): string[] {
  const rKey = (region || '').trim().toUpperCase();
  if (locationsMap && rKey && locationsMap[rKey]) {
    return locationsMap[rKey].districts.map((d) => d.name);
  }
  return getDistrictNamesForRegion(region);
}

export function inferCouncilTypeFromMap(
  locationsMap: TanzaniaLocationsMap | null,
  region: string | undefined,
  district: string | undefined
): CouncilKind {
  const rKey = (region || '').trim().toUpperCase();
  const dClean = normalizeDistrictKey(district);
  if (locationsMap && rKey && dClean && locationsMap[rKey]) {
    const exact = locationsMap[rKey].districts.find((d) => d.name === dClean);
    if (exact?.councilType) return exact.councilType;
  }
  if (/\b(MC|CC|TC|MANISPAA|MUNICIPAL|JIJI|CITY|CBD|MJINI|MJI|TOWN|TOWNSHIP)\b/.test(dClean)) {
    return 'MANISPAA';
  }
  return inferCouncilTypeForDistrict(region, dClean);
}

export function getWardsFromMap(
  locationsMap: TanzaniaLocationsMap | null,
  region: string | undefined,
  district: string | undefined,
  extraWards: string[] = []
): string[] {
  const rKey = (region || '').trim().toUpperCase();
  const dClean = normalizeDistrictKey(district);
  const merged = new Set<string>();

  if (locationsMap && rKey && locationsMap[rKey]) {
    const rData = locationsMap[rKey];
    if (dClean) {
      const exact = rData.districts.find((d) => d.name === dClean);
      if (exact) {
        exact.wards.forEach((w) => merged.add(w));
      } else {
        const stripped = dClean.replace(/\s+(DC|TC|MC|CC)$/i, '').trim();
        rData.districts
          .filter((d) => d.name.replace(/\s+(DC|TC|MC|CC)$/i, '').trim() === stripped)
          .forEach((d) => d.wards.forEach((w) => merged.add(w)));
      }
    } else {
      // No district selected yet: show ALL wards in the selected region
      rData.districts.forEach((d) => d.wards.forEach((w) => merged.add(w)));
    }
  }

  for (const w of [...getWardsForDistrict(dClean, extraWards)]) {
    if (w) merged.add(w);
  }
  return Array.from(merged).sort();
}

export function getSchoolTuplesForLocation(
  regionSchools: RegionSchoolsMap,
  district?: string
): SchoolTuple[] {
  const dClean = normalizeDistrictKey(district);
  if (dClean && regionSchools[dClean]) {
    return regionSchools[dClean];
  }
  if (dClean) {
    const stripped = dClean.replace(/\s+(DC|TC|MC|CC)$/i, '').trim();
    const matched: SchoolTuple[] = [];
    for (const [k, list] of Object.entries(regionSchools)) {
      if (k === dClean || k.replace(/\s+(DC|TC|MC|CC)$/i, '').trim() === stripped) {
        matched.push(...list);
      }
    }
    if (matched.length > 0) return matched;
  }
  // No district chosen yet: return all schools in the selected region
  const all: SchoolTuple[] = [];
  for (const list of Object.values(regionSchools)) {
    all.push(...list);
  }
  return all;
}

