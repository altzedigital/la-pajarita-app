import React, { useState, useEffect, useMemo } from 'react';
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  onAuthStateChanged,
  signOut
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  addDoc
} from 'firebase/firestore';
import {
  Package,
  FileText,
  Users,
  ShoppingCart,
  History,
  Plus,
  Trash2,
  Printer,
  Download,
  Search,
  CheckCircle2,
  LogOut,
  Edit3,
  BookmarkCheck,
  Eye,
  EyeOff,
  RefreshCw,
  X
} from 'lucide-react';

// ============================================================================
// CONFIGURACIÓN DE FIREBASE Y GOOGLE SHEET
// ============================================================================
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "TU_API_KEY",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "TU_AUTH_DOMAIN",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "TU_PROJECT_ID",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "TU_STORAGE_BUCKET",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "TU_MESSAGING_ID",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "TU_APP_ID"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const ALLOWED_DOMAIN = '@la-pajarita.com.mx';

const ADMIN_EMAILS = [
  'contacto@la-pajarita.com.mx',
  'eduardo@la-pajarita.com.mx'
];

const GOOGLE_SHEET_CSV_URL =
  'https://docs.google.com/spreadsheets/d/1v7a6LjGNM3inrzPQYPHem-o15zxAXWupAxt06hJUTQ0/gviz/tq?tqx=out:csv&gid=465139852';

const GOOGLE_SCRIPT_WEBHOOK_URL = 'PEGA_AQUI_TU_URL_DE_APPS_SCRIPT';

// Coloca el archivo adjunto en /public/logo-la-pajarita.png
const LOGO_LA_PAJARITA_URL = '/logo-la-pajarita.png';

const MODALIDADES_IMPRESION = [
  { id: 'sin_impresion', label: 'Sin impresión (Precio base)', short: 'Sin impresión' },
  { id: 'espana_30', label: 'Impresión España (+30% p/servilleta)', short: 'España +30%' },
  { id: 'espana_25', label: 'Impresión España (+25% p/servilleta)', short: 'España +25%' },
  { id: 'mexico_1t', label: 'Impresión México 1 Tinta (+$0.70 p/servilleta)', short: 'México 1 Tinta' },
  { id: 'mexico_2t', label: 'Impresión México 2 Tintas (+$1.00 p/servilleta)', short: 'México 2 Tintas' }
];

const INITIAL_EJECUTIVOS = [
  {
    id: 'ej_1',
    nombre: 'Marjose Arzate',
    firmaUrl: 'https://drive.google.com/file/d/16-T1_3u8Q7i_m9Q40G85P3H2V2S34lB2/view?usp=sharing'
  },
  {
    id: 'ej_2',
    nombre: 'Ileana Fernández',
    firmaUrl: 'https://drive.google.com/file/d/15qF8K38F6L_9i_3q49P78G2R2D2V14lA1/view?usp=sharing'
  },
  {
    id: 'ej_3',
    nombre: 'Erika Vázquez',
    firmaUrl: 'https://drive.google.com/file/d/17-R2_4v9R8j_n0R51H96Q4I3W3T45mC3/view?usp=sharing'
  }
];

const INITIAL_CLIENTS = [
  {
    id: 'cli_1',
    nombre: 'CLIENTE DIRECTO GENERAL',
    tipo: 'Cliente Directo',
    descuento: 0,
    correo: '',
    contacto: '',
    direccion: 'CIUDAD DE MÉXICO'
  }
];

const NOTAS_COTIZACION_DEFAULT = `Contamos con inventario en México de las servilletas cotizadas.
Pedidos mínimos de 1 caja.
*ESTOS PRECIOS NO INCLUYEN IVA, PODRÁN VARIAR SEGÚN TIPO DE CAMBIO Y VOLUMEN
Precios más IVA.
TIEMPO DE ENTREGA: Por Definir.
POLÍTICA DE COMPRA: 50% Anticipo
ENVÍOS: Entrega en CDMX sin costo, una sola ubicación en pedidos mayores a 10 cajas. Entrega de paquetes en cajas cerradas.
No incluye ningún tipo de personalización no especificada.
Cotización válida por 15 días hábiles.
La existencias para entrega inmediata pueden variar.`;

// ============================================================================
// UTILIDADES
// ============================================================================
const toUpper = (val) => String(val || '').toUpperCase();

const isAllowedCompanyEmail = (email) =>
  String(email || '').trim().toLowerCase().endsWith(ALLOWED_DOMAIN);

const formatCurrency = (val, decimals = 2) => {
  const num = Number(val) || 0;
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  }).format(num);
};

const formatEuro = (val) => {
  const num = Number(val) || 0;
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(num);
};

const toDirectDriveImg = (url) => {
  if (!url) return '';
  const match = String(url).match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (match && match[1]) {
    return `https://lh3.googleusercontent.com/d/${match[1]}=w1000`;
  }
  return url;
};

const parseCleanNumber = (raw) => {
  if (raw === null || raw === undefined) return 0;
  const str = String(raw).trim();
  if (!str || str.includes('#') || str.toUpperCase().includes('NO HAY')) return 0;
  const cleaned = str.replace(/[$€%,\s]/g, '');
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
};

const parseCSVRows = (csvText) => {
  const rows = [];
  let currentRow = [];
  let currentVal = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentVal += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentVal += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        currentRow.push(currentVal);
        currentVal = '';
      } else if (ch === '\n' || (ch === '\r' && next === '\n')) {
        currentRow.push(currentVal);
        rows.push(currentRow);
        currentRow = [];
        currentVal = '';
        if (ch === '\r') i++;
      } else {
        currentVal += ch;
      }
    }
  }
  if (currentVal.length > 0 || currentRow.length > 0) {
    currentRow.push(currentVal);
    rows.push(currentRow);
  }
  return rows;
};

const mapSheetRowToProduct = (cols) => {
  const sku = String(cols[0] || '').trim();
  if (!sku || sku === 'STOCK' || sku === 'SKU') return null;

  const titulo = String(cols[1] || '').trim();
  const producto = String(cols[2] || '').trim();
  const material = String(cols[3] || '').trim();
  const coleccion = String(cols[4] || '').trim();
  const color = String(cols[5] || '').trim();
  const medida = String(cols[6] || '').trim();
  const plegado = String(cols[7] || '').trim();

  const uPq = parseCleanNumber(cols[8]);
  const pCaja = parseCleanNumber(cols[9]);
  const totalProdCaja = parseCleanNumber(cols[10]) || uPq * pCaja;
  const cPalet = parseCleanNumber(cols[11]);
  const pvp = parseCleanNumber(cols[12]);
  const precioUnidad =
    parseCleanNumber(cols[13]) || (totalProdCaja > 0 ? pvp / totalProdCaja : 0);
  const precioPaq =
    parseCleanNumber(cols[14]) || (pCaja > 0 ? pvp / pCaja : pvp);

  const costoEuros = parseCleanNumber(cols[15]);
  const costoPesos = parseCleanNumber(cols[16]);
  const tipoCambioCompra = parseCleanNumber(cols[17]);
  const descuentoProveedor = parseCleanNumber(cols[18]);
  const costoAdquisicion = parseCleanNumber(cols[19]);
  const valorTotalStock = parseCleanNumber(cols[20]);

  const stock = parseCleanNumber(cols[21]);
  const bodega = String(cols[22] || '').trim();
  const fotoUrl = String(cols[23] || '').trim();
  const codigoBarrasPaquete = String(cols[24] || '').trim();
  const codigoBarrasCaja = String(cols[25] || '').trim();

  return {
    id: sku.replace(/\//g, '_'),
    sku,
    titulo,
    descripcion: titulo,
    producto,
    material,
    coleccion,
    color,
    medida,
    plegado,
    uPq,
    pCaja,
    totalProdCaja,
    cPalet,
    pvp,
    costoCaja: pvp,
    precioUnidad,
    precioPaq,
    costoEuros,
    costoPesos,
    tipoCambioCompra,
    descuentoProveedor,
    costoAdquisicion,
    valorTotalStock,
    stock,
    bodega,
    fotoUrl,
    codigoBarrasPaquete,
    codigoBarrasCaja
  };
};

const formatStructuredAddress = (addr) => {
  if (!addr || typeof addr !== 'object') return '';
  const parts = [
    addr.calle ? `${addr.calle} ${addr.numExt || ''}`.trim() : '',
    addr.numInt ? `INT. ${addr.numInt}` : '',
    addr.colonia ? `COL. ${addr.colonia}` : '',
    addr.cp ? `CP ${addr.cp}` : '',
    addr.municipio || '',
    addr.estado || ''
  ].filter(Boolean);
  return toUpper(parts.join(', '));
};

const exportToCSV = (filename, rows) => {
  if (!rows || !rows.length) return;
  const headers = Object.keys(rows[0]);
  const csvContent = [
    headers.join(','),
    ...rows.map((r) =>
      headers
        .map((h) => {
          const val = r[h] === null || r[h] === undefined ? '' : String(r[h]);
          return `"${val.replace(/"/g, '""')}"`;
        })
        .join(',')
    )
  ].join('\n');

  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

const calcLineCotizacion = (prod, unidadVenta, cantidad, modalidadId) => {
  if (!prod) {
    return {
      totalUds: 0,
      precioUnitarioPieza: 0,
      precioNormalUnidad: 0,
      importeNormal: 0
    };
  }

  const uPq = Number(prod.uPq) || 1;
  const pCaja = Number(prod.pCaja) || 1;
  const totalProdCaja = Number(prod.totalProdCaja) || uPq * pCaja;
  const pvpCaja = Number(prod.pvp ?? prod.costoCaja) || 0;

  const baseUnitario =
    Number(prod.precioUnidad) > 0
      ? Number(prod.precioUnidad)
      : totalProdCaja > 0
      ? pvpCaja / totalProdCaja
      : 0;

  let precioUnitarioFinal = baseUnitario;
  if (modalidadId === 'espana_30') {
    precioUnitarioFinal = baseUnitario * 1.3;
  } else if (modalidadId === 'espana_25') {
    precioUnitarioFinal = baseUnitario * 1.25;
  } else if (modalidadId === 'mexico_1t') {
    precioUnitarioFinal = baseUnitario + 0.7;
  } else if (modalidadId === 'mexico_2t') {
    precioUnitarioFinal = baseUnitario + 1.0;
  }

  const piezasPorPresentacion = unidadVenta === 'paquete' ? uPq : totalProdCaja;
  const totalUds = piezasPorPresentacion * cantidad;
  const precioPresentacion = precioUnitarioFinal * piezasPorPresentacion;
  const importeNormal = precioUnitarioFinal * totalUds;

  return {
    totalUds,
    precioUnitarioPieza: precioUnitarioFinal,
    precioNormalUnidad: precioPresentacion,
    importeNormal
  };
};

// ============================================================================
// COMPONENTE PRINCIPAL
// ============================================================================
export default function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register'
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginName, setLoginName] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginInfo, setLoginInfo] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const isAdmin = useMemo(() => {
    return ADMIN_EMAILS.includes(user?.email?.toLowerCase() || '');
  }, [user]);

  const [activeTab, setActiveTab] = useState('inventario');
  const [inventory, setInventory] = useState([]);
  const [sheetSyncing, setSheetSyncing] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState('');
  const [clients, setClients] = useState([]);
  const [ejecutivos, setEjecutivos] = useState([]);
  const [orders, setOrders] = useState([]);
  const [quotesRecord, setQuotesRecord] = useState([]);

  // Filtros
  const [searchTerm, setSearchTerm] = useState('');
  const [filterProducto, setFilterProducto] = useState('Todos');
  const [filterMaterial, setFilterMaterial] = useState('Todos');
  const [filterColeccion, setFilterColeccion] = useState('Todos');
  const [filterColor, setFilterColor] = useState('Todos');
  const [filterBodega, setFilterBodega] = useState('Todos');

  // Cotizador
  const [cotSubTab, setCotSubTab] = useState('editor');
  const [cotClientId, setCotClientId] = useState('');
  const [cotClienteManual, setCotClienteManual] = useState('');
  const [cotContactoManual, setCotContactoManual] = useState('');
  const [cotTelefonoManual, setCotTelefonoManual] = useState('');
  const [cotCorreoManual, setCotCorreoManual] = useState('');
  const [cotDireccionManual, setCotDireccionManual] = useState('');
  const [cotImpresion, setCotImpresion] = useState('sin_impresion');
  const [cotEjecutivoId, setCotEjecutivoId] = useState('ej_1');
  const [cotFolio, setCotFolio] = useState(1001);
  const [cotFecha, setCotFecha] = useState(new Date().toISOString().split('T')[0]);
  const [cotEnvio, setCotEnvio] = useState(0);
  const [cotNotas, setCotNotas] = useState(NOTAS_COTIZACION_DEFAULT);
  const [cotItems, setCotItems] = useState([
    { sku: '', unidadVenta: 'caja', cantidad: 1, impresion: null, fotoRef: '' }
  ]);
  const [showCotSubtotal] = useState(true);
  const [showCotEnvio] = useState(true);
  const [showCotIva] = useState(true);
  const [showCotTotal] = useState(true);
  const [selectedQuoteModal, setSelectedQuoteModal] = useState(null);
  const [printMode, setPrintMode] = useState('active');

  // Solicitud de Pedido
  const [editingOrderId, setEditingOrderId] = useState(null);
  const [originalOrderPartidas, setOriginalOrderPartidas] = useState([]);
  const [ordClientId, setOrdClientId] = useState('');
  const [ordDireccionEnvio, setOrdDireccionEnvio] = useState('');
  const [ordRecoge, setOrdRecoge] = useState('NO');
  const [ordEjecutivo, setOrdEjecutivo] = useState('Marjose Arzate');
  const [ordFolio, setOrdFolio] = useState(194);
  const [ordFecha, setOrdFecha] = useState(new Date().toISOString().split('T')[0]);
  const [ordEnvio, setOrdEnvio] = useState(0);
  const [ordNotas, setOrdNotas] = useState('');
  const [ordShowPrices, setOrdShowPrices] = useState(true);
  const [ordItems, setOrdItems] = useState([
    { sku: '', tipo: 'Cajas', cantidad: 1, customDesc: null }
  ]);
  const [selectedSavedOrderPrint, setSelectedSavedOrderPrint] = useState(null);

  // Modales
  const [editingOrderMeta, setEditingOrderMeta] = useState(null);
  const [editComentarios, setEditComentarios] = useState('');
  const [editFacturado, setEditFacturado] = useState('No');
  const [editNumFactura, setEditNumFactura] = useState('');
  const [editPagado, setEditPagado] = useState('No');
  const [editNumComplemento, setEditNumComplemento] = useState('');

  const [showClientModal, setShowClientModal] = useState(false);
  const [editingClientId, setEditingClientId] = useState(null);
  const [newClient, setNewClient] = useState({
    nombre: '',
    tipo: 'Distribuidor',
    descuento: 0,
    correo: '',
    contacto: '',
    direccion: ''
  });

  // ============================================================================
  // AUTH Y SUSCRIPCIONES FIRESTORE
  // ============================================================================
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      if (u && !isAllowedCompanyEmail(u.email)) {
        signOut(auth);
        setLoginError(`Solo se permiten correos ${ALLOWED_DOMAIN}.`);
        setUser(null);
      } else {
        setUser(u);
      }
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  const syncInventoryFromGoogleSheet = async (silent = false) => {
    setSheetSyncing(true);
    try {
      const res = await fetch(`${GOOGLE_SHEET_CSV_URL}&t=${Date.now()}`);
      if (!res.ok) throw new Error('No se pudo leer el Google Sheet');
      const csvText = await res.text();
      const rows = parseCSVRows(csvText);
      const parsedItems = rows.map(mapSheetRowToProduct).filter(Boolean);

      if (parsedItems.length > 0) {
        setInventory(parsedItems);
        setLastSyncTime(new Date().toLocaleTimeString('es-MX'));
        for (const item of parsedItems) {
          await setDoc(doc(db, 'inventario', item.id), item, { merge: true });
        }
        if (!silent) {
          alert(`Inventario sincronizado: ${parsedItems.length} productos actualizados desde Google Sheets.`);
        }
      }
    } catch (err) {
      console.error('Error sincronizando Google Sheet:', err);
      if (!silent) {
        alert(
          'No se pudo conectar directamente con el Google Sheet. Verifica que esté compartido como "Cualquier persona con el enlace: Lector".'
        );
      }
    } finally {
      setSheetSyncing(false);
    }
  };

  useEffect(() => {
    if (!user) return;

    syncInventoryFromGoogleSheet(true);

    const unsubInv = onSnapshot(collection(db, 'inventario'), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      if (list.length > 0) {
        list.sort((a, b) => String(a.sku).localeCompare(String(b.sku)));
        setInventory(list);
      }
    });

    const unsubCli = onSnapshot(collection(db, 'clientes'), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      if (list.length === 0) {
        INITIAL_CLIENTS.forEach((c) => setDoc(doc(db, 'clientes', c.id), c));
      } else {
        setClients(list);
      }
    });

    const unsubEj = onSnapshot(collection(db, 'ejecutivos'), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      if (list.length === 0) {
        INITIAL_EJECUTIVOS.forEach((e) => setDoc(doc(db, 'ejecutivos', e.id), e));
      } else {
        setEjecutivos(list);
      }
    });

    const unsubOrd = onSnapshot(collection(db, 'pedidos'), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => Number(b.folio || 0) - Number(a.folio || 0));
      setOrders(list);
      if (!editingOrderId && list.length > 0) {
        const maxFolio = Math.max(...list.map((o) => Number(o.folio) || 0), 193);
        setOrdFolio(maxFolio + 1);
      }
    });

    const unsubCot = onSnapshot(collection(db, 'cotizaciones'), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => Number(b.folio || 0) - Number(a.folio || 0));
      setQuotesRecord(list);
      if (list.length > 0) {
        const maxCot = Math.max(...list.map((q) => Number(q.folio) || 0), 1004);
        setCotFolio(maxCot + 1);
      }
    });

    return () => {
      unsubInv();
      unsubCli();
      unsubEj();
      unsubOrd();
      unsubCot();
    };
  }, [user]);

  // ============================================================================
  // FILTROS
  // ============================================================================
  const filterOptions = useMemo(() => {
    const getUnique = (key) => {
      const set = new Set(
        inventory.map((i) => String(i[key] || '').trim()).filter(Boolean)
      );
      return ['Todos', ...Array.from(set).sort()];
    };
    return {
      productos: getUnique('producto'),
      materiales: getUnique('material'),
      colecciones: getUnique('coleccion'),
      colores: getUnique('color'),
      bodegas: getUnique('bodega')
    };
  }, [inventory]);

  const filteredInventory = useMemo(() => {
    return inventory.filter((item) => {
      const q = searchTerm.toLowerCase().trim();
      const matchSearch =
        !q ||
        String(item.sku || '').toLowerCase().includes(q) ||
        String(item.titulo || item.descripcion || '').toLowerCase().includes(q) ||
        String(item.codigoBarrasPaquete || '').toLowerCase().includes(q) ||
        String(item.codigoBarrasCaja || '').toLowerCase().includes(q);

      const matchProd = filterProducto === 'Todos' || item.producto === filterProducto;
      const matchMat = filterMaterial === 'Todos' || item.material === filterMaterial;
      const matchCol = filterColeccion === 'Todos' || item.coleccion === filterColeccion;
      const matchColor = filterColor === 'Todos' || item.color === filterColor;
      const matchBod = filterBodega === 'Todos' || item.bodega === filterBodega;

      return matchSearch && matchProd && matchMat && matchCol && matchColor && matchBod;
    });
  }, [inventory, searchTerm, filterProducto, filterMaterial, filterColeccion, filterColor, filterBodega]);

  // ============================================================================
  // HANDLERS DE AUTH (LOGIN + REGISTRO @la-pajarita.com.mx)
  // ============================================================================
  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setLoginError('');
    setLoginInfo('');

    const cleanEmail = loginEmail.trim().toLowerCase();
    if (!isAllowedCompanyEmail(cleanEmail)) {
      setLoginError(`Solo se permiten correos corporativos terminados en ${ALLOWED_DOMAIN}.`);
      return;
    }

    setAuthSubmitting(true);
    try {
      if (authMode === 'register') {
        if (loginPass.length < 6) {
          setLoginError('La contraseña debe tener al menos 6 caracteres.');
          setAuthSubmitting(false);
          return;
        }
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, loginPass);
        await setDoc(doc(db, 'usuarios', cred.user.uid), {
          email: cleanEmail,
          nombre: toUpper(loginName.trim() || cleanEmail.split('@')[0]),
          rol: ADMIN_EMAILS.includes(cleanEmail) ? 'admin' : 'vendedor',
          createdAt: new Date().toISOString()
        });
        try {
          await sendEmailVerification(cred.user);
        } catch (verifyErr) {
          console.warn('No se pudo enviar correo de verificación:', verifyErr);
        }
        setLoginInfo('Cuenta creada correctamente. Ya puedes usar la plataforma.');
      } else {
        await signInWithEmailAndPassword(auth, cleanEmail, loginPass);
      }
    } catch (err) {
      if (err?.code === 'auth/email-already-in-use') {
        setLoginError('Ese correo ya está registrado. Cambia a "Iniciar sesión".');
      } else if (err?.code === 'auth/invalid-credential' || err?.code === 'auth/wrong-password' || err?.code === 'auth/user-not-found') {
        setLoginError('Correo o contraseña incorrectos.');
      } else if (err?.code === 'auth/weak-password') {
        setLoginError('La contraseña debe tener al menos 6 caracteres.');
      } else {
        setLoginError('No se pudo completar la operación. Verifica tus datos.');
      }
    } finally {
      setAuthSubmitting(false);
    }
  };

  const adjustStock = async (item, delta) => {
    if (!isAdmin) return;
    const nextStock = Math.max(0, (Number(item.stock) || 0) + delta);
    const nextValor = nextStock * (Number(item.costoAdquisicion) || 0);
    await updateDoc(doc(db, 'inventario', item.id), {
      stock: nextStock,
      valorTotalStock: nextValor
    });
  };

  // ============================================================================
  // COTIZADOR
  // ============================================================================
  const selectedCotClient = useMemo(
    () => clients.find((c) => c.id === cotClientId) || null,
    [clients, cotClientId]
  );

  const ejecutivoActual = useMemo(
    () => ejecutivos.find((e) => e.id === cotEjecutivoId) || ejecutivos[0] || null,
    [ejecutivos, cotEjecutivoId]
  );

  const handleSelectCotClient = (id) => {
    setCotClientId(id);
    const cli = clients.find((c) => c.id === id);
    if (cli) {
      setCotClienteManual(toUpper(cli.nombre));
      setCotContactoManual(toUpper(cli.contacto || ''));
      setCotCorreoManual(cli.correo || '');
      const dir = formatStructuredAddress(cli.direccionEnvio) || toUpper(cli.direccion || '');
      setCotDireccionManual(dir);
    }
  };

  const cotSubtotalBruto = useMemo(() => {
    return cotItems.reduce((sum, row) => {
      const prod = inventory.find((p) => p.sku === row.sku);
      const calc = calcLineCotizacion(
        prod,
        row.unidadVenta,
        Number(row.cantidad) || 0,
        row.impresion || cotImpresion
      );
      return sum + calc.importeNormal;
    }, 0);
  }, [cotItems, inventory, cotImpresion]);

  const cotDescPct = Number(selectedCotClient?.descuento || 0);
  const cotSubtotalNeto = cotSubtotalBruto * (1 - cotDescPct / 100);
  const cotEnvioNum = Number(cotEnvio) || 0;
  const cotIva = (cotSubtotalNeto + cotEnvioNum) * 0.16;
  const cotTotalGeneral = cotSubtotalNeto + cotEnvioNum + cotIva;

  const handlePrintCotizacion = async () => {
    setPrintMode('active');
    const validPartidas = cotItems
      .filter((r) => r.sku)
      .map((r) => {
        const prod = inventory.find((p) => p.sku === r.sku);
        const modId = r.impresion || cotImpresion;
        const modObj = MODALIDADES_IMPRESION.find((m) => m.id === modId);
        const calc = calcLineCotizacion(prod, r.unidadVenta, Number(r.cantidad) || 0, modId);
        return {
          sku: r.sku,
          descripcion: prod?.titulo || prod?.descripcion || '',
          unidadVenta: r.unidadVenta,
          cantidad: Number(r.cantidad) || 0,
          uPq: prod?.uPq || 0,
          pCaja: prod?.pCaja || 0,
          totalUds: calc.totalUds,
          precioUnitarioPieza: calc.precioUnitarioPieza,
          precioNormalUnidad: calc.precioNormalUnidad,
          impresion: modId,
          impresionLabel: modObj?.short || 'Sin impresión',
          importeNormal: calc.importeNormal,
          fotoRef: r.fotoRef || prod?.fotoUrl || ''
        };
      });

    if (validPartidas.length > 0) {
      await addDoc(collection(db, 'cotizaciones'), {
        folio: Number(cotFolio),
        fecha: cotFecha,
        cliente: cotClienteManual || 'CLIENTE GENERAL',
        contacto: cotContactoManual,
        telefono: cotTelefonoManual,
        correo: cotCorreoManual,
        direccion: cotDireccionManual,
        ejecutivo: ejecutivoActual?.nombre || '',
        firmaUrl: ejecutivoActual?.firmaUrl || '',
        notas: cotNotas,
        partidas: validPartidas,
        subtotal: cotSubtotalNeto,
        envio: cotEnvioNum,
        iva: cotIva,
        total: cotTotalGeneral,
        createdAt: new Date().toISOString()
      });
    }

    setTimeout(() => window.print(), 200);
  };

  const handleLoadQuoteToEditor = (q) => {
    setCotFolio(q.folio);
    setCotFecha(q.fecha || new Date().toISOString().split('T')[0]);
    setCotClienteManual(q.cliente || '');
    setCotContactoManual(q.contacto || '');
    setCotTelefonoManual(q.telefono || '');
    setCotCorreoManual(q.correo || '');
    setCotDireccionManual(q.direccion || '');
    setCotEnvio(q.envio || 0);
    setCotNotas(q.notas || NOTAS_COTIZACION_DEFAULT);
    if (Array.isArray(q.partidas) && q.partidas.length > 0) {
      setCotItems(
        q.partidas.map((p) => ({
          sku: p.sku,
          unidadVenta: p.unidadVenta || 'caja',
          cantidad: p.cantidad || 1,
          impresion: p.impresion || 'sin_impresion',
          fotoRef: p.fotoRef || ''
        }))
      );
    }
    setSelectedQuoteModal(null);
    setCotSubTab('editor');
  };

  // ============================================================================
  // SOLICITUD DE PEDIDO
  // ============================================================================
  const selectedOrdClient = useMemo(
    () => clients.find((c) => c.id === ordClientId) || null,
    [clients, ordClientId]
  );

  const handleSelectOrdClient = (id) => {
    setOrdClientId(id);
    const cli = clients.find((c) => c.id === id);
    if (cli) {
      const dir = formatStructuredAddress(cli.direccionEnvio) || toUpper(cli.direccion || '');
      setOrdDireccionEnvio(dir);
    } else {
      setOrdDireccionEnvio('');
    }
  };

  const ordSubtotal = useMemo(() => {
    return ordItems.reduce((sum, row) => {
      const prod = inventory.find((p) => p.sku === row.sku);
      if (!prod) return sum;
      const descPct =
        row.customDesc !== null ? Number(row.customDesc) : Number(selectedOrdClient?.descuento || 0);
      const basePrice =
        row.tipo === 'Paquetes'
          ? Number(prod.precioPaq) || 0
          : Number(prod.pvp ?? prod.costoCaja) || 0;
      const finalPrice = basePrice * (1 - descPct / 100);
      return sum + finalPrice * (Number(row.cantidad) || 0);
    }, 0);
  }, [ordItems, inventory, selectedOrdClient]);

  const ordEnvioNum = Number(ordEnvio) || 0;
  const ordIva = (ordSubtotal + ordEnvioNum) * 0.16;
  const ordTotal = ordSubtotal + ordEnvioNum + ordIva;

  const resetOrderForm = () => {
    setEditingOrderId(null);
    setOriginalOrderPartidas([]);
    setOrdClientId('');
    setOrdDireccionEnvio('');
    setOrdRecoge('NO');
    setOrdEnvio(0);
    setOrdNotas('');
    setOrdItems([{ sku: '', tipo: 'Cajas', cantidad: 1, customDesc: null }]);
    const maxFolio = Math.max(...orders.map((o) => Number(o.folio) || 0), 193);
    setOrdFolio(maxFolio + 1);
  };

  const handleStartEditOrder = (ord) => {
    setEditingOrderId(ord.id);
    setOriginalOrderPartidas(Array.isArray(ord.partidas) ? ord.partidas : []);
    setOrdFolio(ord.folio);
    setOrdFecha(ord.fecha || new Date().toISOString().split('T')[0]);
    const matchedClient = clients.find(
      (c) => c.id === ord.clientId || toUpper(c.nombre) === toUpper(ord.cliente)
    );
    setOrdClientId(matchedClient?.id || '');
    setOrdDireccionEnvio(ord.direccion || '');
    setOrdRecoge(ord.recogeBodega === 'SÍ' || ord.recogeBodega === 'SI' ? 'SI' : 'NO');
    setOrdEjecutivo(ord.ejecutivo || 'Marjose Arzate');
    setOrdEnvio(Number(ord.envio) || 0);
    setOrdNotas(ord.comentarios || '');
    setOrdItems(
      (ord.partidas || []).map((p) => ({
        sku: p.sku,
        tipo: p.tipo || 'Cajas',
        cantidad: Number(p.cajas ?? p.cantidad) || 1,
        customDesc: p.descuentoPct ?? 0
      }))
    );
    setActiveTab('pedido');
  };

  const syncOrderToGoogleSheet = async (orderPayload, accion = 'NUEVO', partidasAnteriores = []) => {
    if (!GOOGLE_SCRIPT_WEBHOOK_URL || GOOGLE_SCRIPT_WEBHOOK_URL.includes('PEGA_AQUI')) {
      return;
    }
    try {
      await fetch(GOOGLE_SCRIPT_WEBHOOK_URL, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accion,
          folio: orderPayload.folio,
          fecha: orderPayload.fecha,
          cliente: orderPayload.cliente,
          ejecutivo: orderPayload.ejecutivo,
          comentarios: orderPayload.comentarios,
          partidas: orderPayload.partidas,
          partidasAnteriores
        })
      });
    } catch (err) {
      console.error('Error actualizando Google Sheet:', err);
    }
  };

  const handleConfirmOrder = async () => {
    if (!ordClientId && !editingOrderId) {
      alert('Por favor selecciona un Cliente / Distribuidor.');
      return;
    }
    const validRows = ordItems.filter((r) => r.sku);
    if (validRows.length === 0) {
      alert('Agrega al menos un producto al pedido.');
      return;
    }

    const partidas = validRows.map((r) => {
      const prod = inventory.find((p) => p.sku === r.sku);
      const descPct =
        r.customDesc !== null ? Number(r.customDesc) : Number(selectedOrdClient?.descuento || 0);
      const basePrice =
        r.tipo === 'Paquetes'
          ? Number(prod?.precioPaq) || 0
          : Number(prod?.pvp ?? prod?.costoCaja) || 0;
      const precioFinal = basePrice * (1 - descPct / 100);
      const cant = Number(r.cantidad) || 0;
      return {
        sku: r.sku,
        descripcion: prod?.titulo || prod?.descripcion || '',
        uPq: prod?.uPq || 0,
        pCaja: prod?.pCaja || 0,
        tipo: r.tipo || 'Cajas',
        cajas: cant,
        cantidad: cant,
        precioBase: basePrice,
        descuentoPct: descPct,
        precioFinal,
        subtotal: precioFinal * cant
      };
    });

    const payload = {
      folio: Number(ordFolio),
      fecha: ordFecha,
      clientId: ordClientId,
      cliente: selectedOrdClient?.nombre || 'CLIENTE DIRECTO',
      direccion: ordDireccionEnvio,
      recogeBodega: ordRecoge === 'SI' ? 'SÍ' : 'NO',
      ejecutivo: ordEjecutivo,
      partidas,
      subtotal: ordSubtotal,
      envio: ordEnvioNum,
      iva: ordIva,
      total: ordTotal,
      comentarios: ordNotas,
      ocultarPrecios: !ordShowPrices,
      updatedAt: new Date().toISOString()
    };

    if (editingOrderId) {
      for (const oldP of originalOrderPartidas) {
        const invItem = inventory.find((i) => i.sku === oldP.sku);
        if (invItem && (oldP.tipo || 'Cajas') === 'Cajas') {
          await updateDoc(doc(db, 'inventario', invItem.id), {
            stock: (Number(invItem.stock) || 0) + (Number(oldP.cajas ?? oldP.cantidad) || 0)
          });
        }
      }
      await updateDoc(doc(db, 'pedidos', editingOrderId), payload);
      alert(`Pedido #${ordFolio} actualizado correctamente.`);
    } else {
      await addDoc(collection(db, 'pedidos'), {
        ...payload,
        facturado: 'No',
        numFactura: '',
        pagado: 'No',
        numComplemento: '',
        createdAt: new Date().toISOString()
      });
      alert(`Pedido #${ordFolio} registrado y descontado de inventario.`);
    }

    for (const p of partidas) {
      const invItem = inventory.find((i) => i.sku === p.sku);
      if (invItem && p.tipo === 'Cajas') {
        const currentStock = Number(invItem.stock) || 0;
        const deltaOld = editingOrderId
          ? Number(originalOrderPartidas.find((op) => op.sku === p.sku)?.cajas || 0)
          : 0;
        await updateDoc(doc(db, 'inventario', invItem.id), {
          stock: Math.max(0, currentStock + deltaOld - p.cajas)
        });
      }
    }

    await syncOrderToGoogleSheet(
      payload,
      editingOrderId ? 'EDICION' : 'NUEVO',
      editingOrderId ? originalOrderPartidas : []
    );

    resetOrderForm();
  };

  const handlePrintActiveOrder = () => {
    setPrintMode('active');
    setTimeout(() => window.print(), 150);
  };

  const handleReprintSavedOrder = (ord) => {
    setSelectedSavedOrderPrint(ord);
    setPrintMode('saved_order');
    setTimeout(() => window.print(), 150);
  };

  const handleReprintSavedQuote = (q) => {
    setSelectedQuoteModal(q);
    setPrintMode('saved_quote');
    setTimeout(() => window.print(), 150);
  };

  // ============================================================================
  // PLANTILLAS DE IMPRESIÓN
  // ============================================================================
  const renderUnifiedOrderPrintSheet = (data, hidePrices) => (
    <div className="bg-white text-black p-6 max-w-5xl mx-auto space-y-5">
      <div className="flex justify-between items-start border-b-2 border-[#2B5A45] pb-4">
        <div className="flex items-center gap-3">
          <img
            src={toDirectDriveImg(LOGO_LA_PAJARITA_URL)}
            alt="La Pajarita"
            className="h-14 object-contain"
            referrerPolicy="no-referrer"
          />
          <div>
            <h1 className="text-xl font-bold text-black">Solicitud de Pedido</h1>
            <p className="text-xs text-gray-600">La Pajarita México</p>
          </div>
        </div>
        <div className="text-right">
          <span className="text-xs text-gray-500 block">Folio de pedido</span>
          <span className="text-2xl font-bold text-black">#{data.folio}</span>
          <span className="text-xs text-black block mt-0.5">Fecha: {data.fecha}</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-y-1.5 text-xs text-black">
        <div><strong>Cliente / Distribuidor:</strong> {data.cliente}</div>
        <div><strong>Ejecutivo:</strong> {data.ejecutivo}</div>
        <div className="col-span-2 uppercase">
          <strong>Dirección:</strong> {data.direccion || 'SIN DIRECCIÓN ESPECIFICADA'}
        </div>
        <div className="col-span-2">
          <strong>Entrega:</strong> {data.recogeBodega === 'SÍ' || data.recogeBodega === 'SI' ? 'Recoge en Bodega' : 'Envío'}
        </div>
      </div>

      <table className="w-full text-xs border-collapse border border-gray-300">
        <thead>
          <tr style={{ backgroundColor: '#2B5A45' }} className="text-white uppercase text-[10px]">
            <th className="p-2 text-left border border-gray-300">SKU</th>
            <th className="p-2 text-left border border-gray-300">DESCRIPCIÓN</th>
            <th className="p-2 text-center border border-gray-300">U/PQ</th>
            <th className="p-2 text-center border border-gray-300">P/CAJA</th>
            <th className="p-2 text-center border border-gray-300">TIPO</th>
            <th className="p-2 text-center border border-gray-300">CANTIDAD</th>
            {!hidePrices && <th className="p-2 text-right border border-gray-300">PRECIO</th>}
            {!hidePrices && <th className="p-2 text-center border border-gray-300">% DESC.</th>}
            {!hidePrices && <th className="p-2 text-right border border-gray-300">SUBTOTAL</th>}
          </tr>
        </thead>
        <tbody>
          {(data.partidas || []).map((p, idx) => (
            <tr key={idx}>
              <td className="p-2 font-mono font-bold border border-gray-300">{p.sku}</td>
              <td className="p-2 border border-gray-300">{p.descripcion}</td>
              <td className="p-2 text-center border border-gray-300">{p.uPq || 0}</td>
              <td className="p-2 text-center border border-gray-300">{p.pCaja || 0}</td>
              <td className="p-2 text-center border border-gray-300">{p.tipo || 'Cajas'}</td>
              <td className="p-2 text-center font-bold border border-gray-300">{p.cajas ?? p.cantidad}</td>
              {!hidePrices && <td className="p-2 text-right border border-gray-300">{formatCurrency(p.precioFinal ?? p.precioBase ?? 0)}</td>}
              {!hidePrices && <td className="p-2 text-center border border-gray-300">{p.descuentoPct ?? 0}%</td>}
              {!hidePrices && <td className="p-2 text-right font-bold border border-gray-300">{formatCurrency(p.subtotal || 0)}</td>}
            </tr>
          ))}
        </tbody>
      </table>

      {data.comentarios && (
        <div className="text-xs border border-gray-300 rounded p-2.5">
          <strong>Notas:</strong> {data.comentarios}
        </div>
      )}

      {!hidePrices && (
        <div className="w-72 ml-auto space-y-1.5 text-xs pt-2">
          <div className="flex justify-between"><span>Subtotal productos:</span><span className="font-semibold">{formatCurrency(data.subtotal || 0)}</span></div>
          <div className="flex justify-between"><span>Envío:</span><span className="font-semibold">{formatCurrency(data.envio || 0)}</span></div>
          <div className="flex justify-between"><span>IVA (16%):</span><span className="font-semibold">{formatCurrency(data.iva || 0)}</span></div>
          <div className="flex justify-between text-base font-bold border-t-2 border-black pt-1.5"><span>Total:</span><span>{formatCurrency(data.total || 0)}</span></div>
        </div>
      )}
    </div>
  );

  const renderUnifiedQuotePrintSheet = (q) => (
    <div className="bg-white text-black p-6 max-w-5xl mx-auto space-y-5">
      <div className="flex justify-between items-start border-b border-gray-300 pb-4 gap-6">
        <img
          src={toDirectDriveImg(LOGO_LA_PAJARITA_URL)}
          alt="La Pajarita"
          className="h-14 object-contain"
          referrerPolicy="no-referrer"
        />
        <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 flex-1 text-xs">
          <div><span className="block text-[9px] font-bold uppercase text-gray-600">NOMBRE CLIENTE</span><span className="font-bold uppercase">{q.cliente}</span></div>
          <div><span className="block text-[9px] font-bold uppercase text-gray-600">NOMBRE DE CONTACTO</span><span className="uppercase">{q.contacto || '-'}</span></div>
          <div><span className="block text-[9px] font-bold uppercase text-gray-600">TELÉFONO</span><span>{q.telefono || '-'}</span></div>
          <div><span className="block text-[9px] font-bold uppercase text-gray-600">CORREO</span><span>{q.correo || '-'}</span></div>
          <div className="col-span-2"><span className="block text-[9px] font-bold uppercase text-gray-600">DIRECCIÓN DE ENVÍO</span><span className="uppercase">{q.direccion || '-'}</span></div>
        </div>
        <div className="text-right shrink-0">
          <span style={{ backgroundColor: '#2B5A45' }} className="inline-block text-white text-xs font-bold px-3 py-1 uppercase">COTIZACIÓN</span>
          <p className="text-xs font-bold mt-1">Folio: #{q.folio}</p>
          <p className="text-xs mt-1">Fecha: {q.fecha}</p>
        </div>
      </div>

      <table className="w-full text-[11px] border-collapse border border-gray-300">
        <thead>
          <tr style={{ backgroundColor: '#2B5A45' }} className="text-white uppercase text-[10px]">
            <th className="p-2 text-left border border-gray-300">SKU</th>
            <th className="p-2 text-left border border-gray-300">PRODUCTO</th>
            <th className="p-2 text-center border border-gray-300">PRESENTACIÓN</th>
            <th className="p-2 text-center border border-gray-300">CANT.</th>
            <th className="p-2 text-center border border-gray-300">TOTAL UDS</th>
            <th className="p-2 text-right border border-gray-300">PRECIO UNIT.</th>
            <th className="p-2 text-right border border-gray-300">PRECIO PAQ/CAJA</th>
            <th className="p-2 text-center border border-gray-300">IMPRESIÓN</th>
            <th className="p-2 text-right border border-gray-300">IMPORTE</th>
          </tr>
        </thead>
        <tbody>
          {(q.partidas || []).map((p, idx) => (
            <tr key={idx}>
              <td className="p-1.5 font-mono font-bold border border-gray-300">{p.sku}</td>
              <td className="p-1.5 border border-gray-300">{p.descripcion}</td>
              <td className="p-1.5 text-center border border-gray-300 capitalize">{p.unidadVenta}</td>
              <td className="p-1.5 text-center border border-gray-300">{p.cantidad}</td>
              <td className="p-1.5 text-center border border-gray-300">{(p.totalUds || 0).toLocaleString('es-MX')}</td>
              <td className="p-1.5 text-right border border-gray-300">{formatCurrency(p.precioUnitarioPieza, 4)}</td>
              <td className="p-1.5 text-right border border-gray-300">{formatCurrency(p.precioNormalUnidad)}</td>
              <td className="p-1.5 text-center border border-gray-300">{p.impresionLabel}</td>
              <td className="p-1.5 text-right font-bold border border-gray-300">{formatCurrency(p.importeNormal)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="flex justify-between items-start gap-6 pt-2">
        <div className="flex-1 space-y-3">
          <div className="text-[10px] whitespace-pre-line leading-relaxed">{q.notas}</div>
          {q.firmaUrl && (
            <img src={toDirectDriveImg(q.firmaUrl)} alt="Firma" className="h-20 object-contain" referrerPolicy="no-referrer" />
          )}
        </div>
        <div className="w-64 shrink-0">
          <table className="w-full text-xs border border-gray-300">
            <tbody>
              <tr className="border-b border-gray-300"><td className="p-2 font-bold">SUBTOTAL</td><td className="p-2 text-right font-semibold">{formatCurrency(q.subtotal)}</td></tr>
              <tr className="border-b border-gray-300"><td className="p-2 font-bold">ENVÍO</td><td className="p-2 text-right font-semibold">{formatCurrency(q.envio)}</td></tr>
              <tr className="border-b border-gray-300"><td className="p-2 font-bold">IVA (16%)</td><td className="p-2 text-right font-semibold">{formatCurrency(q.iva)}</td></tr>
              <tr style={{ backgroundColor: '#2B5A45' }} className="text-white"><td className="p-2 font-bold">TOTAL GENERAL</td><td className="p-2 text-right font-bold">{formatCurrency(q.total)}</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );

  // ============================================================================
  // PANTALLA DE INICIO (LOGIN + REGISTRO RESTRINGIDO A @la-pajarita.com.mx)
  // ============================================================================
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 text-black font-semibold">
        Cargando...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100 p-4">
        <form
          onSubmit={handleAuthSubmit}
          className="bg-white p-8 rounded-2xl shadow-lg max-w-md w-full space-y-5 border border-gray-200"
        >
          {/* Logo centrado arriba sin texto */}
          <div className="flex justify-center pt-1 pb-2">
            <img
              src={LOGO_LA_PAJARITA_URL}
              alt="Logo La Pajarita"
              className="h-24 w-auto object-contain mx-auto"
            />
          </div>

          <div className="grid grid-cols-2 gap-1 bg-gray-100 p-1 rounded-xl text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setLoginError('');
                setLoginInfo('');
              }}
              className={`py-2 rounded-lg transition ${
                authMode === 'login' ? 'bg-white text-[#2B5A45] shadow-sm' : 'text-gray-600'
              }`}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('register');
                setLoginError('');
                setLoginInfo('');
              }}
              className={`py-2 rounded-lg transition ${
                authMode === 'register' ? 'bg-white text-[#2B5A45] shadow-sm' : 'text-gray-600'
              }`}
            >
              Crear registro
            </button>
          </div>

          {loginError && (
            <div className="bg-red-50 text-red-700 text-xs p-3 rounded-lg border border-red-200">
              {loginError}
            </div>
          )}

          {loginInfo && (
            <div className="bg-emerald-50 text-emerald-800 text-xs p-3 rounded-lg border border-emerald-200">
              {loginInfo}
            </div>
          )}

          {authMode === 'register' && (
            <div>
              <label className="block text-xs font-bold text-black mb-1">Nombre completo</label>
              <input
                type="text"
                required
                placeholder="Ej. Juan Pérez"
                value={loginName}
                onChange={(e) => setLoginName(e.target.value)}
                className="w-full border border-gray-300 rounded-lg p-2.5 text-sm text-black bg-white"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-black mb-1">
              Correo corporativo ({ALLOWED_DOMAIN})
            </label>
            <input
              type="email"
              required
              placeholder={`nombre${ALLOWED_DOMAIN}`}
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
              className="w-full border border-gray-300 rounded-lg p-2.5 text-sm text-black bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-black mb-1">Contraseña</label>
            <input
              type="password"
              required
              placeholder="Mínimo 6 caracteres"
              value={loginPass}
              onChange={(e) => setLoginPass(e.target.value)}
              className="w-full border border-gray-300 rounded-lg p-2.5 text-sm text-black bg-white"
            />
          </div>

          <button
            type="submit"
            disabled={authSubmitting}
            style={{ backgroundColor: '#2B5A45' }}
            className="w-full text-white py-2.5 rounded-lg font-bold text-sm hover:opacity-95 disabled:opacity-50"
          >
            {authSubmitting
              ? 'Procesando...'
              : authMode === 'register'
              ? 'Registrarme'
              : 'Entrar'}
          </button>

          <p className="text-[11px] text-center text-gray-500">
            Acceso exclusivo para correos <strong>{ALLOWED_DOMAIN}</strong>.
          </p>
        </form>
      </div>
    );
  }

  // ============================================================================
  // RENDER PRINCIPAL
  // ============================================================================
  return (
    <div className="min-h-screen bg-gray-50 text-black">
      <style>{`
        @media print {
          body * { visibility: hidden; }
          #print-area, #print-area * { visibility: visible; }
          #print-area {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            background: #ffffff !important;
          }
          .no-print { display: none !important; }
        }
      `}</style>

      <div id="print-area" className="hidden print:block">
        {printMode === 'saved_quote' && selectedQuoteModal && renderUnifiedQuotePrintSheet(selectedQuoteModal)}
        {printMode === 'saved_order' &&
          selectedSavedOrderPrint &&
          renderUnifiedOrderPrintSheet(
            selectedSavedOrderPrint,
            Boolean(selectedSavedOrderPrint.ocultarPrecios)
          )}
        {printMode === 'active' && activeTab === 'pedido' &&
          renderUnifiedOrderPrintSheet(
            {
              folio: ordFolio,
              fecha: ordFecha,
              cliente: selectedOrdClient?.nombre || 'CLIENTE DIRECTO',
              direccion: ordDireccionEnvio,
              recogeBodega: ordRecoge === 'SI' ? 'SÍ' : 'NO',
              ejecutivo: ordEjecutivo,
              comentarios: ordNotas,
              subtotal: ordSubtotal,
              envio: ordEnvioNum,
              iva: ordIva,
              total: ordTotal,
              partidas: ordItems
                .filter((r) => r.sku)
                .map((r) => {
                  const prod = inventory.find((p) => p.sku === r.sku);
                  const descPct =
                    r.customDesc !== null
                      ? Number(r.customDesc)
                      : Number(selectedOrdClient?.descuento || 0);
                  const basePrice =
                    r.tipo === 'Paquetes'
                      ? Number(prod?.precioPaq) || 0
                      : Number(prod?.pvp ?? prod?.costoCaja) || 0;
                  const finalPrice = basePrice * (1 - descPct / 100);
                  const cant = Number(r.cantidad) || 0;
                  return {
                    sku: r.sku,
                    descripcion: prod?.titulo || prod?.descripcion || '',
                    uPq: prod?.uPq || 0,
                    pCaja: prod?.pCaja || 0,
                    tipo: r.tipo || 'Cajas',
                    cajas: cant,
                    precioFinal: finalPrice,
                    descuentoPct: descPct,
                    subtotal: finalPrice * cant
                  };
                })
            },
            !ordShowPrices
          )}
        {printMode === 'active' && activeTab === 'cotizador' &&
          renderUnifiedQuotePrintSheet({
            folio: cotFolio,
            fecha: cotFecha,
            cliente: cotClienteManual || 'CLIENTE GENERAL',
            contacto: cotContactoManual,
            telefono: cotTelefonoManual,
            correo: cotCorreoManual,
            direccion: cotDireccionManual,
            notas: cotNotas,
            firmaUrl: ejecutivoActual?.firmaUrl || '',
            subtotal: cotSubtotalNeto,
            envio: cotEnvioNum,
            iva: cotIva,
            total: cotTotalGeneral,
            partidas: cotItems
              .filter((r) => r.sku)
              .map((r) => {
                const prod = inventory.find((p) => p.sku === r.sku);
                const modId = r.impresion || cotImpresion;
                const modObj = MODALIDADES_IMPRESION.find((m) => m.id === modId);
                const calc = calcLineCotizacion(prod, r.unidadVenta, Number(r.cantidad) || 0, modId);
                return {
                  sku: r.sku,
                  descripcion: prod?.titulo || prod?.descripcion || '',
                  unidadVenta: r.unidadVenta,
                  cantidad: Number(r.cantidad) || 0,
                  totalUds: calc.totalUds,
                  precioUnitarioPieza: calc.precioUnitarioPieza,
                  precioNormalUnidad: calc.precioNormalUnidad,
                  impresionLabel: modObj?.short || 'Sin impresión',
                  importeNormal: calc.importeNormal
                };
              })
          })}
      </div>

      <header style={{ backgroundColor: '#2B5A45' }} className="no-print text-white shadow-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="bg-white p-1.5 rounded-lg">
              <img
                src={LOGO_LA_PAJARITA_URL}
                alt="La Pajarita"
                className="h-8 object-contain"
              />
            </div>
            <div>
              <p className="text-[11px] text-emerald-100">{user.email}</p>
            </div>
          </div>

          <nav className="flex flex-wrap items-center gap-1.5 text-xs">
            <button
              onClick={() => setActiveTab('inventario')}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold ${
                activeTab === 'inventario' ? 'bg-white text-[#2B5A45]' : 'bg-[#214635] text-white hover:bg-[#1b3a2c]'
              }`}
            >
              <Package className="w-4 h-4" /> Inventario
            </button>
            <button
              onClick={() => setActiveTab('cotizador')}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold ${
                activeTab === 'cotizador' ? 'bg-white text-[#2B5A45]' : 'bg-[#214635] text-white hover:bg-[#1b3a2c]'
              }`}
            >
              <FileText className="w-4 h-4" /> Cotizador
            </button>
            {isAdmin && (
              <>
                <button
                  onClick={() => setActiveTab('clientes')}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold ${
                    activeTab === 'clientes' ? 'bg-white text-[#2B5A45]' : 'bg-[#214635] text-white hover:bg-[#1b3a2c]'
                  }`}
                >
                  <Users className="w-4 h-4" /> Clientes
                </button>
                <button
                  onClick={() => setActiveTab('pedido')}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold ${
                    activeTab === 'pedido' ? 'bg-white text-[#2B5A45]' : 'bg-[#214635] text-white hover:bg-[#1b3a2c]'
                  }`}
                >
                  <ShoppingCart className="w-4 h-4" /> Solicitud Pedido
                </button>
                <button
                  onClick={() => setActiveTab('record')}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold ${
                    activeTab === 'record' ? 'bg-white text-[#2B5A45]' : 'bg-[#214635] text-white hover:bg-[#1b3a2c]'
                  }`}
                >
                  <History className="w-4 h-4" /> Récord Pedidos
                </button>
              </>
            )}
            <button
              onClick={() => signOut(auth)}
              className="flex items-center gap-1 px-3 py-2 rounded-lg bg-red-700 hover:bg-red-800 text-white font-semibold ml-1"
            >
              <LogOut className="w-3.5 h-3.5" /> Salir
            </button>
          </nav>
        </div>
      </header>

      <main className="no-print max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
        {activeTab === 'inventario' && (
          <div className="space-y-4">
            <div className="bg-white p-4 rounded-xl border border-gray-200 space-y-4">
              <div className="flex flex-wrap justify-between items-center gap-3">
                <div>
                  <h2 className="font-bold text-lg text-black">Control de Inventario Total V3</h2>
                  <p className="text-xs text-gray-600">
                    Sincronizado automáticamente con Google Sheets{' '}
                    {lastSyncTime && <span>• Última actualización: <strong>{lastSyncTime}</strong></span>}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => syncInventoryFromGoogleSheet(false)}
                    disabled={sheetSyncing}
                    style={{ backgroundColor: '#2B5A45' }}
                    className="flex items-center gap-1.5 text-white px-3.5 py-2 rounded-lg text-xs font-semibold hover:opacity-95 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-4 h-4 ${sheetSyncing ? 'animate-spin' : ''}`} />
                    {sheetSyncing ? 'Sincronizando...' : 'Actualizar desde Google Sheet'}
                  </button>
                  <button
                    onClick={() =>
                      exportToCSV(
                        'inventario_total_v3.csv',
                        filteredInventory.map((i) => ({
                          SKU: i.sku,
                          TITULO: i.titulo,
                          PRODUCTO: i.producto,
                          MATERIAL: i.material,
                          COLECCION: i.coleccion,
                          COLOR: i.color,
                          MEDIDA: i.medida,
                          PLEGADO: i.plegado,
                          CAJAS_EN_STOCK: i.stock,
                          BODEGA: i.bodega
                        }))
                      )
                    }
                    className="flex items-center gap-1.5 bg-white border border-gray-300 text-black px-3.5 py-2 rounded-lg text-xs font-semibold hover:bg-gray-50"
                  >
                    <Download className="w-4 h-4" /> Exportar CSV
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5 text-xs">
                <div className="lg:col-span-2 relative">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Buscar SKU, título o código de barras..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg pl-9 pr-3 py-2 bg-white text-black"
                  />
                </div>
                <select value={filterProducto} onChange={(e) => setFilterProducto(e.target.value)} className="border border-gray-300 rounded-lg p-2 bg-white text-black">
                  {filterOptions.productos.map((o) => <option key={o} value={o}>Prod: {o}</option>)}
                </select>
                <select value={filterMaterial} onChange={(e) => setFilterMaterial(e.target.value)} className="border border-gray-300 rounded-lg p-2 bg-white text-black">
                  {filterOptions.materiales.map((o) => <option key={o} value={o}>Mat: {o}</option>)}
                </select>
                <select value={filterColeccion} onChange={(e) => setFilterColeccion(e.target.value)} className="border border-gray-300 rounded-lg p-2 bg-white text-black">
                  {filterOptions.colecciones.map((o) => <option key={o} value={o}>Col: {o}</option>)}
                </select>
                <select value={filterColor} onChange={(e) => setFilterColor(e.target.value)} className="border border-gray-300 rounded-lg p-2 bg-white text-black">
                  {filterOptions.colores.map((o) => <option key={o} value={o}>Color: {o}</option>)}
                </select>
                <select value={filterBodega} onChange={(e) => setFilterBodega(e.target.value)} className="border border-gray-300 rounded-lg p-2 bg-white text-black">
                  {filterOptions.bodegas.map((o) => <option key={o} value={o}>Bodega: {o}</option>)}
                </select>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
              <table className="w-full text-xs text-left whitespace-nowrap">
                <thead style={{ backgroundColor: '#2B5A45' }} className="text-white uppercase text-[10px]">
                  <tr>
                    <th className="px-3 py-3">SKU</th>
                    <th className="px-3 py-3">TÍTULO</th>
                    <th className="px-3 py-3">PRODUCTO</th>
                    <th className="px-3 py-3">MATERIAL</th>
                    <th className="px-3 py-3">COLECCIÓN</th>
                    <th className="px-3 py-3">COLOR</th>
                    <th className="px-3 py-3 text-right">PVP (CAJA)</th>
                    <th className="px-3 py-3 text-right">PRECIO PAQUETE</th>
                    {isAdmin && (
                      <>
                        <th className="px-3 py-3 text-right bg-amber-900">COSTO EUROS (P)</th>
                        <th className="px-3 py-3 text-right bg-amber-900">COSTO ADQ. (T)</th>
                        <th className="px-3 py-3 text-right bg-amber-900">VALOR STOCK (U)</th>
                      </>
                    )}
                    <th className="px-3 py-3 text-center">CAJAS EN STOCK</th>
                    <th className="px-3 py-3">BODEGA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 bg-white text-black">
                  {filteredInventory.map((item) => (
                    <tr key={item.id} className="hover:bg-gray-50">
                      <td className="px-3 py-2.5 font-mono font-bold">{item.sku}</td>
                      <td className="px-3 py-2.5 max-w-xs truncate">{item.titulo}</td>
                      <td className="px-3 py-2.5">{item.producto}</td>
                      <td className="px-3 py-2.5">{item.material}</td>
                      <td className="px-3 py-2.5">{item.coleccion}</td>
                      <td className="px-3 py-2.5">{item.color}</td>
                      <td className="px-3 py-2.5 text-right font-bold">{formatCurrency(item.pvp)}</td>
                      <td className="px-3 py-2.5 text-right font-semibold">{formatCurrency(item.precioPaq)}</td>
                      {isAdmin && (
                        <>
                          <td className="px-3 py-2.5 text-right bg-amber-50/40">{formatEuro(item.costoEuros)}</td>
                          <td className="px-3 py-2.5 text-right bg-amber-50/40 font-semibold">{formatCurrency(item.costoAdquisicion)}</td>
                          <td className="px-3 py-2.5 text-right bg-amber-50/40 font-bold">{formatCurrency(item.valorTotalStock)}</td>
                        </>
                      )}
                      <td className="px-3 py-2.5 text-center">
                        {isAdmin ? (
                          <div className="flex items-center justify-center gap-1.5">
                            <button onClick={() => adjustStock(item, -1)} className="px-1.5 py-0.5 border border-gray-300 rounded">-</button>
                            <span className="font-bold min-w-[2rem] text-center">{item.stock}</span>
                            <button onClick={() => adjustStock(item, 1)} className="px-1.5 py-0.5 border border-gray-300 rounded">+</button>
                          </div>
                        ) : (
                          <span className="font-bold">{item.stock}</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-semibold">{item.bodega || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'cotizador' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 bg-white p-2 rounded-xl border border-gray-200 w-fit">
              <button
                onClick={() => setCotSubTab('editor')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                  cotSubTab === 'editor' ? 'bg-[#2B5A45] text-white' : 'text-black hover:bg-gray-100'
                }`}
              >
                Cotizador
              </button>
              <button
                onClick={() => setCotSubTab('record')}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                  cotSubTab === 'record' ? 'bg-[#2B5A45] text-white' : 'text-black hover:bg-gray-100'
                }`}
              >
                <BookmarkCheck className="w-3.5 h-3.5" /> Récord de Cotizaciones ({quotesRecord.length})
              </button>
            </div>

            {cotSubTab === 'record' ? (
              <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
                <h2 className="font-bold text-base">Récord de Cotizaciones Guardadas</h2>
                {quotesRecord.map((q) => (
                  <div
                    key={q.id}
                    onClick={() => setSelectedQuoteModal(q)}
                    className="border border-gray-200 hover:border-[#2B5A45] cursor-pointer rounded-xl p-3.5 text-xs flex justify-between items-center"
                  >
                    <div>
                      <span className="font-bold">Cotización #{q.folio}</span> — {q.cliente} ({q.fecha})
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleLoadQuoteToEditor(q);
                        }}
                        className="px-2.5 py-1 rounded bg-emerald-50 text-[#2B5A45] border border-emerald-200 font-semibold"
                      >
                        Editar
                      </button>
                      <span className="font-bold">{formatCurrency(q.total)}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-white p-4 sm:p-6 rounded-xl border border-gray-200 space-y-4">
                <div className="flex flex-wrap justify-between items-center gap-3 border-b border-gray-200 pb-3">
                  <div>
                    <h2 className="font-bold text-black">Configuración de Cotización</h2>
                    <p className="text-[11px] text-gray-600">Folio #{cotFolio} • {cotFecha}</p>
                  </div>
                  <button
                    onClick={handlePrintCotizacion}
                    style={{ backgroundColor: '#2B5A45' }}
                    className="flex items-center gap-1.5 text-white px-4 py-2 rounded-lg text-xs font-semibold"
                  >
                    <Printer className="w-4 h-4" /> Guardar e Imprimir
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <select value={cotClientId} onChange={(e) => handleSelectCotClient(e.target.value)} className="border border-gray-300 rounded-lg p-2 bg-white">
                    <option value="">-- Cliente Nuevo / Sin Descuento --</option>
                    {clients.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                  </select>
                  <select value={cotImpresion} onChange={(e) => setCotImpresion(e.target.value)} className="border border-gray-300 rounded-lg p-2 bg-white">
                    {MODALIDADES_IMPRESION.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                  </select>
                  <select value={cotEjecutivoId} onChange={(e) => setCotEjecutivoId(e.target.value)} className="border border-gray-300 rounded-lg p-2 bg-white">
                    {ejecutivos.map((ej) => <option key={ej.id} value={ej.id}>{ej.nombre}</option>)}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <input type="text" placeholder="NOMBRE CLIENTE" value={cotClienteManual} onChange={(e) => setCotClienteManual(toUpper(e.target.value))} className="border border-gray-300 rounded-lg p-2 uppercase" />
                  <input type="text" placeholder="DIRECCIÓN DE ENVÍO" value={cotDireccionManual} onChange={(e) => setCotDireccionManual(toUpper(e.target.value))} className="border border-gray-300 rounded-lg p-2 uppercase" />
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-[11px] border-collapse">
                    <thead>
                      <tr style={{ backgroundColor: '#2B5A45' }} className="text-white uppercase text-[10px]">
                        <th className="p-2 text-left">SKU</th>
                        <th className="p-2 text-left">Producto</th>
                        <th className="p-2 text-center">Presentación</th>
                        <th className="p-2 text-center">Cant.</th>
                        <th className="p-2 text-right">Total Importe</th>
                        <th className="p-2"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {cotItems.map((row, idx) => {
                        const prod = inventory.find((p) => p.sku === row.sku);
                        const calc = calcLineCotizacion(prod, row.unidadVenta, Number(row.cantidad) || 0, row.impresion || cotImpresion);
                        return (
                          <tr key={idx}>
                            <td className="p-1.5">
                              <select
                                value={row.sku}
                                onChange={(e) => {
                                  const up = [...cotItems];
                                  up[idx].sku = e.target.value;
                                  setCotItems(up);
                                }}
                                className="border border-gray-300 rounded p-1 font-mono bg-white"
                              >
                                <option value="">SKU...</option>
                                {inventory.map((p) => <option key={p.sku} value={p.sku}>{p.sku}</option>)}
                              </select>
                            </td>
                            <td className="p-1.5">{prod?.titulo || '-'}</td>
                            <td className="p-1.5 text-center">
                              <select
                                value={row.unidadVenta}
                                onChange={(e) => {
                                  const up = [...cotItems];
                                  up[idx].unidadVenta = e.target.value;
                                  setCotItems(up);
                                }}
                                className="border border-gray-300 rounded p-1 bg-white"
                              >
                                <option value="caja">Caja</option>
                                <option value="paquete">Paquete</option>
                              </select>
                            </td>
                            <td className="p-1.5 text-center">
                              <input
                                type="number"
                                min="1"
                                value={row.cantidad}
                                onChange={(e) => {
                                  const up = [...cotItems];
                                  up[idx].cantidad = e.target.value;
                                  setCotItems(up);
                                }}
                                className="border border-gray-300 rounded p-1 w-16 text-center"
                              />
                            </td>
                            <td className="p-1.5 text-right font-bold">{formatCurrency(calc.importeNormal)}</td>
                            <td className="p-1.5 text-center">
                              <button onClick={() => setCotItems(cotItems.filter((_, i) => i !== idx))} className="text-red-600">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <button
                  onClick={() => setCotItems([...cotItems, { sku: '', unidadVenta: 'caja', cantidad: 1, impresion: null, fotoRef: '' }])}
                  className="flex items-center gap-1 text-xs font-bold"
                >
                  <Plus className="w-3.5 h-3.5" /> Agregar renglón
                </button>

                <div className="flex justify-between items-end pt-3 border-t border-gray-200 text-xs">
                  <textarea rows="4" value={cotNotas} onChange={(e) => setCotNotas(e.target.value)} className="w-full max-w-xl border border-gray-300 rounded p-2 text-[10px]" />
                  <div className="w-64 space-y-1 ml-4">
                    {showCotSubtotal && <div className="flex justify-between"><span>SUBTOTAL</span><span>{formatCurrency(cotSubtotalNeto)}</span></div>}
                    {showCotEnvio && (
                      <div className="flex justify-between items-center">
                        <span>ENVÍO</span>
                        <input type="number" min="0" value={cotEnvio} onChange={(e) => setCotEnvio(e.target.value)} className="w-24 border border-gray-300 rounded px-1.5 py-0.5 text-right" />
                      </div>
                    )}
                    {showCotIva && <div className="flex justify-between"><span>IVA (16%)</span><span>{formatCurrency(cotIva)}</span></div>}
                    {showCotTotal && <div className="flex justify-between font-bold text-sm border-t border-black pt-1"><span>TOTAL</span><span>{formatCurrency(cotTotalGeneral)}</span></div>}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {isAdmin && activeTab === 'pedido' && (
          <div className="bg-white p-4 sm:p-6 rounded-xl border border-gray-200 max-w-6xl mx-auto space-y-5">
            {editingOrderId && (
              <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 flex justify-between items-center text-xs">
                <span className="font-bold text-amber-900">Editando Pedido #{ordFolio}</span>
                <button onClick={resetOrderForm} className="px-3 py-1 rounded bg-white border border-amber-400 font-semibold">
                  Cancelar edición
                </button>
              </div>
            )}

            <div className="flex flex-wrap justify-between items-center gap-3 border-b border-gray-200 pb-3">
              <h2 className="text-xl font-bold">Solicitud de Pedido #{ordFolio}</h2>
              <div className="flex gap-2">
                <button onClick={() => setOrdShowPrices(!ordShowPrices)} className="flex items-center gap-1 border border-gray-300 px-3 py-2 rounded-lg text-xs font-semibold">
                  {ordShowPrices ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  {ordShowPrices ? 'Ocultar Precios' : 'Mostrar Precios'}
                </button>
                <button onClick={handlePrintActiveOrder} className="flex items-center gap-1 border border-gray-300 px-3 py-2 rounded-lg text-xs font-semibold">
                  <Printer className="w-4 h-4" /> Imprimir
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <select value={ordClientId} onChange={(e) => handleSelectOrdClient(e.target.value)} className="border border-gray-300 rounded-lg p-2 bg-white">
                <option value="">-- Cliente / Distribuidor --</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
              <select value={ordRecoge} onChange={(e) => setOrdRecoge(e.target.value)} className="border border-gray-300 rounded-lg p-2 bg-white">
                <option value="NO">NO (Requiere envío)</option>
                <option value="SI">SÍ (Recoge cliente)</option>
              </select>
              <select value={ordEjecutivo} onChange={(e) => setOrdEjecutivo(e.target.value)} className="border border-gray-300 rounded-lg p-2 bg-white">
                {ejecutivos.map((ej) => <option key={ej.id} value={ej.nombre}>{ej.nombre}</option>)}
              </select>
              <input type="text" placeholder="DOMICILIO DE ENTREGA" value={ordDireccionEnvio} onChange={(e) => setOrdDireccionEnvio(toUpper(e.target.value))} className="md:col-span-3 border border-gray-300 rounded-lg p-2 uppercase" />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead style={{ backgroundColor: '#2B5A45' }} className="text-white uppercase text-[10px]">
                  <tr>
                    <th className="p-2 text-left">SKU</th>
                    <th className="p-2 text-left">Descripción</th>
                    <th className="p-2 text-center">Tipo</th>
                    <th className="p-2 text-center">Cantidad</th>
                    {ordShowPrices && <th className="p-2 text-right">Subtotal</th>}
                    <th className="p-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {ordItems.map((row, idx) => {
                    const prod = inventory.find((p) => p.sku === row.sku);
                    const descPct = row.customDesc !== null ? Number(row.customDesc) : Number(selectedOrdClient?.descuento || 0);
                    const basePrice = row.tipo === 'Paquetes' ? Number(prod?.precioPaq) || 0 : Number(prod?.pvp ?? prod?.costoCaja) || 0;
                    const finalPrice = basePrice * (1 - descPct / 100);
                    return (
                      <tr key={idx}>
                        <td className="p-2">
                          <select value={row.sku} onChange={(e) => { const up = [...ordItems]; up[idx].sku = e.target.value; setOrdItems(up); }} className="border border-gray-300 rounded p-1.5 font-mono bg-white">
                            <option value="">SKU...</option>
                            {inventory.map((p) => <option key={p.sku} value={p.sku}>{p.sku}</option>)}
                          </select>
                        </td>
                        <td className="p-2">{prod?.titulo || '-'}</td>
                        <td className="p-2 text-center">
                          <select value={row.tipo} onChange={(e) => { const up = [...ordItems]; up[idx].tipo = e.target.value; setOrdItems(up); }} className="border border-gray-300 rounded p-1 bg-white">
                            <option value="Cajas">Cajas</option>
                            <option value="Paquetes">Paquetes</option>
                          </select>
                        </td>
                        <td className="p-2 text-center">
                          <input type="number" min="1" value={row.cantidad} onChange={(e) => { const up = [...ordItems]; up[idx].cantidad = e.target.value; setOrdItems(up); }} className="border border-gray-300 rounded p-1 w-16 text-center" />
                        </td>
                        {ordShowPrices && <td className="p-2 text-right font-bold">{formatCurrency(finalPrice * (Number(row.cantidad) || 0))}</td>}
                        <td className="p-2 text-center">
                          <button onClick={() => setOrdItems(ordItems.filter((_, i) => i !== idx))} className="text-red-600"><Trash2 className="w-4 h-4" /></button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <button onClick={() => setOrdItems([...ordItems, { sku: '', tipo: 'Cajas', cantidad: 1, customDesc: null }])} className="flex items-center gap-1 text-xs font-bold">
              <Plus className="w-4 h-4" /> Agregar producto
            </button>

            <div className="flex flex-wrap justify-between items-end gap-4 pt-3 border-t border-gray-200">
              <button onClick={handleConfirmOrder} style={{ backgroundColor: '#2B5A45' }} className="flex items-center gap-2 text-white px-6 py-3 rounded-xl font-bold text-sm">
                <CheckCircle2 className="w-5 h-5" />
                {editingOrderId ? 'Guardar Cambios del Pedido' : 'Confirmar Pedido y Descontar Inventario'}
              </button>
              <div className="text-right text-sm space-y-1">
                {ordShowPrices && <div>Subtotal: <strong>{formatCurrency(ordSubtotal)}</strong></div>}
                {ordShowPrices && <div className="text-lg font-bold">Total: {formatCurrency(ordTotal)}</div>}
              </div>
            </div>
          </div>
        )}

        {isAdmin && activeTab === 'record' && (
          <div className="space-y-3">
            {orders.map((ord) => (
              <div
                key={ord.id}
                onClick={() => {
                  setEditingOrderMeta(ord);
                  setEditComentarios(ord.comentarios || '');
                  setEditFacturado(ord.facturado || 'No');
                  setEditNumFactura(ord.numFactura || '');
                  setEditPagado(ord.pagado || 'No');
                  setEditNumComplemento(ord.numComplemento || '');
                }}
                className="bg-white p-4 rounded-xl border border-gray-200 hover:border-[#2B5A45] cursor-pointer flex flex-wrap justify-between items-center gap-2 text-xs"
              >
                <div>
                  <span className="font-bold">Pedido #{ord.folio}</span> — {ord.cliente} ({ord.fecha})
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleStartEditOrder(ord);
                    }}
                    className="px-2.5 py-1 rounded bg-emerald-50 text-[#2B5A45] border border-emerald-200 font-semibold"
                  >
                    Editar Pedido
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleReprintSavedOrder(ord);
                    }}
                    className="px-2.5 py-1 rounded bg-gray-100 border border-gray-300 font-semibold"
                  >
                    Reimprimir
                  </button>
                  <button
                    type="button"
                    onClick={async (e) => {
                      e.stopPropagation();
                      if (window.confirm(`¿Eliminar Pedido #${ord.folio}?`)) {
                        await deleteDoc(doc(db, 'pedidos', ord.id));
                      }
                    }}
                    className="px-2.5 py-1 rounded bg-red-50 text-red-700 border border-red-200 font-semibold"
                  >
                    Eliminar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {isAdmin && activeTab === 'clientes' && (
          <div className="space-y-4">
            <div className="flex justify-between items-center bg-white p-4 rounded-xl border border-gray-200">
              <h2 className="font-bold text-lg">Clientes y Distribuidores</h2>
              <button
                onClick={() => {
                  setEditingClientId(null);
                  setNewClient({ nombre: '', tipo: 'Distribuidor', descuento: 0, correo: '', contacto: '', direccion: '' });
                  setShowClientModal(true);
                }}
                style={{ backgroundColor: '#2B5A45' }}
                className="flex items-center gap-1.5 text-white px-3.5 py-2 rounded-lg text-xs font-semibold"
              >
                <Plus className="w-4 h-4" /> Nuevo Cliente
              </button>
            </div>
            <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead style={{ backgroundColor: '#2B5A45' }} className="text-white uppercase">
                  <tr>
                    <th className="px-4 py-3">Razón Social</th>
                    <th className="px-4 py-3">Contacto / Correo</th>
                    <th className="px-4 py-3 text-center">% Desc</th>
                    <th className="px-4 py-3">Dirección</th>
                    <th className="px-4 py-3 text-center">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {clients.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-3 font-bold uppercase">{c.nombre}</td>
                      <td className="px-4 py-3">{c.contacto} • {c.correo}</td>
                      <td className="px-4 py-3 text-center font-bold">{c.descuento}%</td>
                      <td className="px-4 py-3 uppercase">{formatStructuredAddress(c.direccionEnvio) || c.direccion}</td>
                      <td className="px-4 py-3 text-center">
                        <button
                          onClick={() => {
                            setEditingClientId(c.id);
                            setNewClient({
                              nombre: c.nombre,
                              tipo: c.tipo || 'Distribuidor',
                              descuento: c.descuento || 0,
                              correo: c.correo || '',
                              contacto: c.contacto || '',
                              direccion: formatStructuredAddress(c.direccionEnvio) || c.direccion || ''
                            });
                            setShowClientModal(true);
                          }}
                          className="px-2.5 py-1 rounded bg-gray-100 hover:bg-gray-200 font-semibold"
                        >
                          Editar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {selectedQuoteModal && (
        <div className="no-print fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-xl overflow-hidden">
            <div className="flex justify-between items-center p-4 border-b border-gray-200">
              <h3 className="font-bold text-base">Cotización #{selectedQuoteModal.folio}</h3>
              <div className="flex gap-2">
                <button onClick={() => handleLoadQuoteToEditor(selectedQuoteModal)} className="px-3 py-1.5 rounded-lg bg-emerald-50 text-[#2B5A45] border border-emerald-200 text-xs font-semibold">Editar</button>
                <button onClick={() => handleReprintSavedQuote(selectedQuoteModal)} style={{ backgroundColor: '#2B5A45' }} className="px-3 py-1.5 rounded-lg text-white text-xs font-semibold">Imprimir</button>
                <button onClick={() => setSelectedQuoteModal(null)}><X className="w-5 h-5" /></button>
              </div>
            </div>
            <div className="p-4 overflow-y-auto flex-1">{renderUnifiedQuotePrintSheet(selectedQuoteModal)}</div>
          </div>
        </div>
      )}

      {editingOrderMeta && (
        <div className="no-print fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-xl overflow-hidden">
            <div className="flex justify-between items-center p-4 border-b border-gray-200">
              <h3 className="font-bold text-base">Pedido #{editingOrderMeta.folio}</h3>
              <button onClick={() => setEditingOrderMeta(null)}><X className="w-5 h-5" /></button>
            </div>
            <div className="p-5 overflow-y-auto flex-1 space-y-3 text-xs">
              <textarea rows="2" value={editComentarios} onChange={(e) => setEditComentarios(e.target.value)} className="w-full border border-gray-300 rounded-lg p-2" />
              <div className="grid grid-cols-2 gap-3">
                <select value={editFacturado} onChange={(e) => setEditFacturado(e.target.value)} className="border border-gray-300 rounded p-1.5"><option value="No">Facturado: No</option><option value="Sí">Facturado: Sí</option></select>
                <input type="text" placeholder="No. factura" value={editNumFactura} onChange={(e) => setEditNumFactura(e.target.value)} className="border border-gray-300 rounded p-1.5" />
                <select value={editPagado} onChange={(e) => setEditPagado(e.target.value)} className="border border-gray-300 rounded p-1.5"><option value="No">Pagado: No</option><option value="Sí">Pagado: Sí</option></select>
                <input type="text" placeholder="No. complemento" value={editNumComplemento} onChange={(e) => setEditNumComplemento(e.target.value)} className="border border-gray-300 rounded p-1.5" />
              </div>
            </div>
            <div className="p-4 border-t border-gray-200 flex justify-end gap-2">
              <button onClick={() => setEditingOrderMeta(null)} className="px-4 py-2 text-xs border border-gray-300 rounded-lg">Cerrar</button>
              <button
                onClick={async () => {
                  await updateDoc(doc(db, 'pedidos', editingOrderMeta.id), {
                    comentarios: editComentarios,
                    facturado: editFacturado,
                    numFactura: editNumFactura,
                    pagado: editPagado,
                    numComplemento: editNumComplemento
                  });
                  setEditingOrderMeta(null);
                }}
                style={{ backgroundColor: '#2B5A45' }}
                className="px-4 py-2 text-xs text-white rounded-lg font-semibold"
              >
                Guardar
              </button>
            </div>
          </div>
        </div>
      )}

      {showClientModal && (
        <div className="no-print fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const data = {
                nombre: toUpper(newClient.nombre),
                tipo: newClient.tipo,
                descuento: Number(newClient.descuento) || 0,
                correo: newClient.correo,
                contacto: toUpper(newClient.contacto),
                direccion: toUpper(newClient.direccion)
              };
              if (editingClientId) {
                await updateDoc(doc(db, 'clientes', editingClientId), data);
              } else {
                await addDoc(collection(db, 'clientes'), data);
              }
              setShowClientModal(false);
            }}
            className="bg-white rounded-xl p-6 max-w-lg w-full space-y-3 text-xs"
          >
            <h3 className="font-bold text-base">{editingClientId ? 'Editar Cliente' : 'Nuevo Cliente'}</h3>
            <input required placeholder="Razón Social" value={newClient.nombre} onChange={(e) => setNewClient({ ...newClient, nombre: toUpper(e.target.value) })} className="w-full border border-gray-300 rounded p-2 uppercase" />
            <input type="number" placeholder="% Descuento" value={newClient.descuento} onChange={(e) => setNewClient({ ...newClient, descuento: e.target.value })} className="w-full border border-gray-300 rounded p-2" />
            <input placeholder="Contacto" value={newClient.contacto} onChange={(e) => setNewClient({ ...newClient, contacto: toUpper(e.target.value) })} className="w-full border border-gray-300 rounded p-2 uppercase" />
            <input type="email" placeholder="Correo" value={newClient.correo} onChange={(e) => setNewClient({ ...newClient, correo: e.target.value })} className="w-full border border-gray-300 rounded p-2" />
            <input placeholder="Dirección" value={newClient.direccion} onChange={(e) => setNewClient({ ...newClient, direccion: toUpper(e.target.value) })} className="w-full border border-gray-300 rounded p-2 uppercase" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowClientModal(false)} className="px-4 py-2 border border-gray-300 rounded-lg">Cancelar</button>
              <button type="submit" style={{ backgroundColor: '#2B5A45' }} className="px-4 py-2 text-white rounded-lg font-semibold">Guardar</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
