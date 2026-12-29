import React, { useState, useEffect, useRef, useMemo } from 'react';
import { supabase } from './lib/supabase';
import BancoLogo from './components/BancoLogo';
import {
  Plus, CheckCircle2, Share2, Building2, Calendar, Search,
  ShoppingBag, Truck, Home, Receipt, Trash2, ArrowLeftRight,
  ChevronLeft, ChevronRight, Sun, Moon, Wifi, Zap, Droplets,
  Smartphone, Shield, Delete, ChevronDown, Bell, ArrowRight,
  ArrowUpRight, ArrowDownLeft, SlidersHorizontal,
  Minus, X, Users, Pencil, BookOpen
} from 'lucide-react';

const SERVICIO_ICONOS = {
  internet: Wifi,
  luz: Zap,
  agua: Droplets,
  plan: Smartphone,
  otro: Shield,
};

const MESES_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

function formatearMesLargo(ym) {
  if (!ym || ym === 'todos') return 'Todos los meses';
  const [y, m] = ym.split('-').map(Number);
  return `${MESES_ES[(m || 1) - 1]} ${y}`;
}

function moverMes(ym, delta) {
  const [y, m] = (ym === 'todos' ? new Date().toISOString().slice(0, 7) : ym).split('-').map(Number);
  const d = new Date(y, (m - 1) + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function aplicarTecla(actual, tecla) {
  if (tecla === 'back') return actual.length <= 1 ? '0' : actual.slice(0, -1);
  if (tecla === '.') return actual.includes('.') ? actual : actual + '.';
  const partes = actual.split('.');
  if (partes[1] && partes[1].length >= 2) return actual;
  return actual === '0' ? tecla : actual + tecla;
}

function mascararCuenta(num) {
  if (!num) return 'Sin número';
  const limpio = String(num).replace(/\s+/g, '');
  if (limpio.length <= 4) return limpio;
  return `•••• ${limpio.slice(-4)}`;
}

export default function App() {
  const [vista, setVista] = useState('inicio');
  const [vistaAnterior, setVistaAnterior] = useState('inicio');
  const [cuentaActivaId, setCuentaActivaId] = useState(null);
  const [dark, setDark] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Datos Supabase
  const [bancos, setBancos] = useState([]);
  const [cuentas, setCuentas] = useState([]);
  const [movimientos, setMovimientos] = useState([]);
  const [gastosFijos, setGastosFijos] = useState([]);
  const [pedidos, setPedidos] = useState([]);
  const [comprasProv, setComprasProv] = useState([]);
  const [catalogoProv, setCatalogoProv] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [productos, setProductos] = useState([]);

  const mesActual = new Date().toISOString().slice(0, 7);

  // Filtros y catálogos
  const [busqueda, setBusqueda] = useState('');
  const [filtroTipo, setFiltroTipo] = useState('todos');
  const [filtroTipoOpen, setFiltroTipoOpen] = useState(false);
  const [filtroMes, setFiltroMes] = useState(mesActual);
  const [busquedaBanco, setBusquedaBanco] = useState('');
  const [tabCatalogo, setTabCatalogo] = useState('clientes');
  const [busquedaCatalogo, setBusquedaCatalogo] = useState('');

  // Selecciones activas
  const [ticketPedido, setTicketPedido] = useState(null);
  const [abonoPedido, setAbonoPedido] = useState(null);
  const [editCliente, setEditCliente] = useState(null);
  const [editProv, setEditProv] = useState(null);
  const [editProducto, setEditProducto] = useState(null);

  // Formularios
  const [fCuenta, setFCuenta] = useState({
    banco_id: '',
    nombre: '',
    numero_cuenta: '',
    tipo_cuenta: 'ahorros',
    saldo_inicial: '',
  });
  const [fFijo, setFFijo] = useState({
    nombre: '', monto: '', dia_pago: '', servicio: 'internet', bolsillo: 'personal', cuenta_id: ''
  });
  const [fReg, setFReg] = useState({
    tipo: 'gasto',
    cuenta_id: '',
    cuenta_destino_id: '',
    bolsillo: 'personal',
    categoria: '',
    proveedor_ref_id: '',
    descripcion: '',
    montoStr: '0',
  });
  const [dropdownProvOpen, setDropdownProvOpen] = useState(false);

  const [fPedido, setFPedido] = useState({
    cliente_id: '',
    cliente: '',
    cuenta_id: '',
    abonado: '',
    items: [{ producto_id: '', item: '', cant: 1, precio: '' }]
  });
  const [fCompraProv, setFCompraProv] = useState({
    proveedor_ref_id: '',
    proveedor: '',
    concepto: '',
    montoStr: '0',
    fecha_limite: '',
  });

  // CRUD forms
  const [fCliente, setFCliente] = useState({ nombre: '', telefono: '', correo: '', notas: '' });
  const [fCatProv, setFCatProv] = useState({ nombre: '', contacto: '', telefono: '', notas: '' });
  const [fProducto, setFProducto] = useState({ sku: '', nombre: '', precio_base: '', costo_ref: '', activo: true });

  const [montoAbono, setMontoAbono] = useState('');
  const [cuentaAbonoId, setCuentaAbonoId] = useState('');

  const canvasRef = useRef(null);
  const hoy = new Date();
  const diaHoy = hoy.getDate();
  const diasEnMes = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate();
  const diaManana = diaHoy === diasEnMes ? 1 : diaHoy + 1;

  function irA(nuevaVista, origen = vista) {
    setFiltroTipoOpen(false);
    setDropdownProvOpen(false);
    setVistaAnterior(origen);
    setVista(nuevaVista);
  }

  function volver() {
    setFiltroTipoOpen(false);
    setDropdownProvOpen(false);
    setVista(vistaAnterior || 'inicio');
  }

  useEffect(() => {
    cargarTodo();
  }, []);

  async function cargarTodo() {
    if (!supabase) {
      setErrorMsg('Faltan VITE_SUPABASE_URL o VITE_SUPABASE_ANON_KEY.');
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setErrorMsg('');

      const [b, c, m, g, p, pr, cp, cl, prod] = await Promise.all([
        supabase.from('bancos').select('*').order('nombre', { ascending: true }),
        supabase.from('cuentas').select('*').order('created_at', { ascending: true }),
        supabase.from('movimientos').select('*').order('fecha', { ascending: false }).order('created_at', { ascending: false }),
        supabase.from('gastos_fijos').select('*').order('dia_pago', { ascending: true }),
        supabase.from('pedidos').select('*').order('created_at', { ascending: false }),
        supabase.from('proveedores').select('*').order('fecha_limite', { ascending: true }),
        supabase.from('catalogo_proveedores').select('*').order('nombre', { ascending: true }),
        supabase.from('clientes').select('*').order('nombre', { ascending: true }),
        supabase.from('productos').select('*').order('nombre', { ascending: true }),
      ]);

      for (const r of [b, c, m, g, p, pr, cp, cl, prod]) {
        if (r.error) throw r.error;
      }

      const bancosData = b.data || [];
      const cuentasData = c.data || [];

      setBancos(bancosData);
      setCuentas(cuentasData);
      setMovimientos(m.data || []);
      setGastosFijos(g.data || []);
      setPedidos(p.data || []);
      setComprasProv(pr.data || []);
      setCatalogoProv(cp.data || []);
      setClientes(cl.data || []);
      setProductos(prod.data || []);

      if (bancosData.length > 0) {
        setFCuenta(prev => ({ ...prev, banco_id: prev.banco_id || bancosData[0].id }));
      }

      if (cuentasData.length > 0) {
        const primera = cuentasData[0].id;
        const segunda = cuentasData[1]?.id || primera;
        setFReg(prev => ({
          ...prev,
          cuenta_id: prev.cuenta_id || primera,
          cuenta_destino_id: prev.cuenta_destino_id || segunda,
        }));
        setFFijo(prev => ({ ...prev, cuenta_id: prev.cuenta_id || primera }));
        setFPedido(prev => ({ ...prev, cuenta_id: prev.cuenta_id || primera }));
        setCuentaAbonoId(prev => prev || primera);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Error conectando con Supabase');
    } finally {
      setLoading(false);
    }
  }

  const bancosPorId = useMemo(() => {
    const map = {};
    for (const b of bancos) map[b.id] = b;
    return map;
  }, [bancos]);

  const saldosPorCuenta = useMemo(() => {
    const mapa = {};
    for (const c of cuentas) mapa[c.id] = Number(c.saldo_inicial || 0);
    for (const m of movimientos) {
      const monto = Number(m.monto || 0);
      if (m.tipo === 'ingreso' && m.cuenta_id && mapa[m.cuenta_id] !== undefined) {
        mapa[m.cuenta_id] += monto;
      } else if (m.tipo === 'gasto' && m.cuenta_id && mapa[m.cuenta_id] !== undefined) {
        mapa[m.cuenta_id] -= monto;
      } else if (m.tipo === 'transferencia') {
        if (m.cuenta_id && mapa[m.cuenta_id] !== undefined) mapa[m.cuenta_id] -= monto;
        if (m.cuenta_destino_id && mapa[m.cuenta_destino_id] !== undefined) mapa[m.cuenta_destino_id] += monto;
      }
    }
    return mapa;
  }, [cuentas, movimientos]);

  const saldoTotal = useMemo(
    () => cuentas.reduce((acc, c) => acc + Number(saldosPorCuenta[c.id] ?? c.saldo_inicial ?? 0), 0),
    [cuentas, saldosPorCuenta]
  );

  const pendientePorCobrar = useMemo(
    () => pedidos.filter(p => p.estado === 'pendiente').reduce((acc, p) => acc + Math.max(0, Number(p.total) - Number(p.abonado)), 0),
    [pedidos]
  );

  const pendientePorPagar = useMemo(
    () => comprasProv.filter(pr => pr.estado === 'pendiente').reduce((acc, pr) => acc + Number(pr.monto || 0), 0),
    [comprasProv]
  );

  const totalNuevoPedido = useMemo(
    () => fPedido.items.reduce((acc, it) => acc + Number(it.cant || 0) * Number(it.precio || 0), 0),
    [fPedido.items]
  );

  const fijosPorVencer = useMemo(
    () => gastosFijos.filter(g => g.ultimo_mes_pagado !== mesActual && (Number(g.dia_pago) === diaManana || Number(g.dia_pago) === diaHoy)),
    [gastosFijos, mesActual, diaHoy, diaManana]
  );

  const cuentaActiva = cuentas.find(c => c.id === cuentaActivaId) || null;
  const movimientosCuenta = useMemo(() => {
    if (!cuentaActivaId) return [];
    return movimientos.filter(m => m.cuenta_id === cuentaActivaId || m.cuenta_destino_id === cuentaActivaId);
  }, [movimientos, cuentaActivaId]);

  const movimientosProveedores = useMemo(
    () => movimientos.filter(m => m.categoria === 'Insumos / Proveedor' || m.proveedor_ref_id),
    [movimientos]
  );

  const movimientosFiltrados = useMemo(() => {
    return movimientos.filter(m => {
      const matchMes = filtroMes === 'todos' || (m.fecha || '').startsWith(filtroMes);
      const matchTipo = filtroTipo === 'todos' || m.tipo === filtroTipo;
      const q = busqueda.trim().toLowerCase();
      const matchQ = !q ||
        (m.categoria || '').toLowerCase().includes(q) ||
        (m.descripcion || '').toLowerCase().includes(q);
      return matchMes && matchTipo && matchQ;
    });
  }, [movimientos, filtroMes, filtroTipo, busqueda]);

  const resumenMovimientos = useMemo(() => {
    let ingresos = 0;
    let egresos = 0;
    for (const m of movimientosFiltrados) {
      const monto = Number(m.monto || 0);
      if (m.tipo === 'ingreso') ingresos += monto;
      else if (m.tipo === 'gasto') egresos += monto;
    }
    return { ingresos, egresos, neto: ingresos - egresos };
  }, [movimientosFiltrados]);

  const bancosFiltrados = useMemo(() => {
    const q = busquedaBanco.trim().toLowerCase();
    if (!q) return bancos;
    return bancos.filter(b =>
      (b.nombre || '').toLowerCase().includes(q) ||
      (b.codigo || '').toLowerCase().includes(q)
    );
  }, [bancos, busquedaBanco]);

  // --- ACCIONES SUPABASE ---
  async function guardarCuenta(e) {
    e.preventDefault();
    if (!supabase || !fCuenta.banco_id) return;
    const bancoSel = bancosPorId[fCuenta.banco_id];
    const nombreFinal = fCuenta.nombre.trim() || bancoSel?.nombre || 'Cuenta';

    const { error } = await supabase.from('cuentas').insert([{
      banco_id: fCuenta.banco_id,
      nombre: nombreFinal,
      numero_cuenta: fCuenta.numero_cuenta.trim() || null,
      tipo_cuenta: fCuenta.tipo_cuenta,
      saldo_inicial: Number(fCuenta.saldo_inicial || 0),
    }]);
    if (error) { setErrorMsg(error.message); return; }

    setFCuenta({
      banco_id: bancos[0]?.id || '',
      nombre: '',
      numero_cuenta: '',
      tipo_cuenta: 'ahorros',
      saldo_inicial: '',
    });
    setBusquedaBanco('');
    setVista('inicio');
    await cargarTodo();
  }

  async function guardarRegistroKeypad() {
    const monto = Number(fReg.montoStr);
    if (!monto || monto <= 0 || !fReg.cuenta_id || !supabase) return;
    const provSel = catalogoProv.find(p => p.id === fReg.proveedor_ref_id);
    const fechaHoy = new Date().toISOString().slice(0, 10);

    if (fReg.tipo === 'transferencia') {
      if (!fReg.cuenta_destino_id || fReg.cuenta_destino_id === fReg.cuenta_id) return;
      const { error } = await supabase.from('movimientos').insert([{
        cuenta_id: fReg.cuenta_id,
        cuenta_destino_id: fReg.cuenta_destino_id,
        tipo: 'transferencia',
        bolsillo: fReg.bolsillo,
        categoria: 'Transferencia',
        descripcion: fReg.descripcion || 'Entre cuentas',
        monto,
        fecha: fechaHoy,
      }]);
      if (error) { setErrorMsg(error.message); return; }
    } else {
      const { error } = await supabase.from('movimientos').insert([{
        cuenta_id: fReg.cuenta_id,
        tipo: fReg.tipo,
        bolsillo: fReg.bolsillo,
        categoria: provSel ? 'Insumos / Proveedor' : (fReg.categoria || (fReg.tipo === 'ingreso' ? 'Ingreso' : 'Gasto')),
        proveedor_ref_id: provSel?.id || null,
        descripcion: fReg.descripcion || (provSel ? provSel.nombre : ''),
        monto,
        fecha: fechaHoy,
      }]);
      if (error) { setErrorMsg(error.message); return; }
    }

    setFReg(prev => ({ ...prev, montoStr: '0', categoria: '', descripcion: '', proveedor_ref_id: '' }));
    setVista('inicio');
    await cargarTodo();
  }

  async function guardarCompraProveedorKeypad() {
    const monto = Number(fCompraProv.montoStr);
    const provSel = catalogoProv.find(p => p.id === fCompraProv.proveedor_ref_id);
    const nombreProv = (provSel?.nombre || fCompraProv.proveedor || '').trim();
    if (!nombreProv || !monto || monto <= 0 || !supabase) return;

    const { error } = await supabase.from('proveedores').insert([{
      proveedor_ref_id: provSel?.id || null,
      proveedor: nombreProv,
      concepto: fCompraProv.concepto.trim() || 'Insumos',
      monto,
      fecha_limite: fCompraProv.fecha_limite || null,
      estado: 'pendiente',
    }]);
    if (error) { setErrorMsg(error.message); return; }

    setFCompraProv({ proveedor_ref_id: '', proveedor: '', concepto: '', montoStr: '0', fecha_limite: '' });
    setVista('proveedores');
    await cargarTodo();
  }

  async function marcarCompraPagada(pr, cuentaId) {
    if (!supabase) return;
    await supabase.from('proveedores').update({ estado: 'pagado' }).eq('id', pr.id);
    await supabase.from('movimientos').insert([{
      cuenta_id: cuentaId || cuentas[0]?.id || null,
      tipo: 'gasto',
      bolsillo: 'calzado',
      categoria: 'Insumos / Proveedor',
      proveedor_ref_id: pr.proveedor_ref_id || null,
      descripcion: `${pr.proveedor} - ${pr.concepto}`,
      monto: Number(pr.monto),
      fecha: new Date().toISOString().slice(0, 10),
    }]);
    await cargarTodo();
  }

  async function guardarPedido(e) {
    e.preventDefault();
    const cliSel = clientes.find(c => c.id === fPedido.cliente_id);
    const nombreCliente = (cliSel?.nombre || fPedido.cliente || '').trim();
    const detalleLimpio = fPedido.items
      .filter(it => it.item.trim() && Number(it.precio) > 0)
      .map(it => ({ item: it.item.trim(), cant: Number(it.cant || 1), precio: Number(it.precio) }));

    if (!nombreCliente || detalleLimpio.length === 0 || !supabase) return;

    const total = detalleLimpio.reduce((acc, d) => acc + d.cant * d.precio, 0);
    const abonado = Number(fPedido.abonado || 0);
    const fechaHoy = new Date().toISOString().slice(0, 10);

    const { error } = await supabase.from('pedidos').insert([{
      cliente_id: cliSel?.id || null,
      cliente: nombreCliente,
      detalle: detalleLimpio,
      total,
      abonado,
      estado: 'pendiente',
      fecha: fechaHoy,
    }]);
    if (error) { setErrorMsg(error.message); return; }

    if (abonado > 0 && fPedido.cuenta_id) {
      await supabase.from('movimientos').insert([{
        cuenta_id: fPedido.cuenta_id,
        tipo: 'ingreso',
        bolsillo: 'calzado',
        categoria: 'Abono Pedido',
        descripcion: `${nombreCliente} (${detalleLimpio.length} prod.)`,
        monto: abonado,
        fecha: fechaHoy,
      }]);
    }

    setFPedido({
      cliente_id: '',
      cliente: '',
      cuenta_id: cuentas[0]?.id || '',
      abonado: '',
      items: [{ producto_id: '', item: '', cant: 1, precio: '' }],
    });
    setVista('pedidos');
    await cargarTodo();
  }

  async function marcarPedidoPagado(p, cuentaId) {
    if (!supabase) return;
    const restante = Number(p.total) - Number(p.abonado);
    await supabase.from('pedidos').update({ abonado: p.total, estado: 'pagado' }).eq('id', p.id);
    if (restante > 0) {
      await supabase.from('movimientos').insert([{
        cuenta_id: cuentaId || cuentas[0]?.id || null,
        tipo: 'ingreso',
        bolsillo: 'calzado',
        categoria: 'Pago Pedido',
        descripcion: `Liquidación: ${p.cliente}`,
        monto: restante,
        fecha: new Date().toISOString().slice(0, 10),
      }]);
    }
    await cargarTodo();
  }

  async function registrarAbono(e) {
    e.preventDefault();
    const abono = Number(montoAbono);
    if (!abono || !abonoPedido || !supabase) return;
    const nuevoAbonado = Number(abonoPedido.abonado) + abono;
    const nuevoEstado = nuevoAbonado >= Number(abonoPedido.total) ? 'pagado' : 'pendiente';
    await supabase.from('pedidos').update({ abonado: nuevoAbonado, estado: nuevoEstado }).eq('id', abonoPedido.id);
    await supabase.from('movimientos').insert([{
      cuenta_id: cuentaAbonoId || cuentas[0]?.id || null,
      tipo: 'ingreso',
      bolsillo: 'calzado',
      categoria: 'Abono Pedido',
      descripcion: `Abono: ${abonoPedido.cliente}`,
      monto: abono,
      fecha: new Date().toISOString().slice(0, 10),
    }]);
    setMontoAbono('');
    setAbonoPedido(null);
    setVista('pedidos');
    await cargarTodo();
  }

  async function guardarFijo(e) {
    e.preventDefault();
    if (!fFijo.nombre || !fFijo.monto || !supabase) return;
    await supabase.from('gastos_fijos').insert([{
      nombre: fFijo.nombre,
      monto: Number(fFijo.monto),
      dia_pago: fFijo.dia_pago ? Number(fFijo.dia_pago) : null,
      bolsillo: fFijo.bolsillo,
    }]);
    setFFijo({ nombre: '', monto: '', dia_pago: '', servicio: 'internet', bolsillo: 'personal', cuenta_id: cuentas[0]?.id || '' });
    setVista('fijos');
    await cargarTodo();
  }

  async function pagarFijo(fijo, cuentaId) {
    if (!supabase) return;
    await supabase.from('movimientos').insert([{
      cuenta_id: cuentaId || cuentas[0]?.id || null,
      tipo: 'gasto',
      bolsillo: fijo.bolsillo,
      categoria: 'Gasto Fijo',
      descripcion: fijo.nombre,
      monto: Number(fijo.monto),
      fecha: new Date().toISOString().slice(0, 10),
    }]);
    await supabase.from('gastos_fijos').update({ ultimo_mes_pagado: mesActual }).eq('id', fijo.id);
    await cargarTodo();
  }

  // --- CRUD CLIENTES ---
  function abrirFormCliente(item = null) {
    setEditCliente(item);
    setFCliente(item
      ? { nombre: item.nombre || '', telefono: item.telefono || '', correo: item.correo || '', notas: item.notas || '' }
      : { nombre: '', telefono: '', correo: '', notas: '' }
    );
    irA('crud_cliente', 'catalogos');
  }

  async function guardarCliente(e) {
    e.preventDefault();
    if (!supabase || !fCliente.nombre.trim()) return;
    const payload = {
      nombre: fCliente.nombre.trim(),
      telefono: fCliente.telefono.trim() || null,
      correo: fCliente.correo.trim() || null,
      notas: fCliente.notas.trim() || null,
    };
    if (editCliente?.id) {
      await supabase.from('clientes').update(payload).eq('id', editCliente.id);
    } else {
      await supabase.from('clientes').insert([payload]);
    }
    setEditCliente(null);
    setVista('catalogos');
    await cargarTodo();
  }

  async function eliminarCliente(id) {
    if (!supabase) return;
    await supabase.from('clientes').delete().eq('id', id);
    await cargarTodo();
  }

  // --- CRUD PROVEEDORES ---
  function abrirFormProv(item = null) {
    setEditProv(item);
    setFCatProv(item
      ? { nombre: item.nombre || '', contacto: item.contacto || '', telefono: item.telefono || '', notas: item.notas || '' }
      : { nombre: '', contacto: '', telefono: '', notas: '' }
    );
    irA('crud_prov', 'catalogos');
  }

  async function guardarCatProv(e) {
    e.preventDefault();
    if (!supabase || !fCatProv.nombre.trim()) return;
    const payload = {
      nombre: fCatProv.nombre.trim(),
      contacto: fCatProv.contacto.trim() || null,
      telefono: fCatProv.telefono.trim() || null,
      notas: fCatProv.notas.trim() || null,
    };
    if (editProv?.id) {
      await supabase.from('catalogo_proveedores').update(payload).eq('id', editProv.id);
    } else {
      await supabase.from('catalogo_proveedores').insert([payload]);
    }
    setEditProv(null);
    setVista('catalogos');
    await cargarTodo();
  }

  async function eliminarCatProv(id) {
    if (!supabase) return;
    await supabase.from('catalogo_proveedores').delete().eq('id', id);
    await cargarTodo();
  }

  // --- CRUD PRODUCTOS ---
  function abrirFormProducto(item = null) {
    setEditProducto(item);
    setFProducto(item
      ? {
        sku: item.sku || '',
        nombre: item.nombre || '',
        precio_base: String(item.precio_base ?? ''),
        costo_ref: String(item.costo_ref ?? ''),
        activo: item.activo !== false,
      }
      : { sku: '', nombre: '', precio_base: '', costo_ref: '', activo: true }
    );
    irA('crud_producto', 'catalogos');
  }

  async function guardarProducto(e) {
    e.preventDefault();
    if (!supabase || !fProducto.nombre.trim()) return;
    const payload = {
      sku: fProducto.sku.trim() || null,
      nombre: fProducto.nombre.trim(),
      precio_base: Number(fProducto.precio_base || 0),
      costo_ref: Number(fProducto.costo_ref || 0),
      activo: Boolean(fProducto.activo),
    };
    if (editProducto?.id) {
      await supabase.from('productos').update(payload).eq('id', editProducto.id);
    } else {
      await supabase.from('productos').insert([payload]);
    }
    setEditProducto(null);
    setVista('catalogos');
    await cargarTodo();
  }

  async function eliminarProducto(id) {
    if (!supabase) return;
    await supabase.from('productos').delete().eq('id', id);
    await cargarTodo();
  }

  // --- TICKET PNG ---
  useEffect(() => {
    if (vista !== 'ticket' || !ticketPedido || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const p = ticketPedido;
    const items = p.detalle || [];
    canvas.width = 600;
    canvas.height = 660 + Math.max(0, (items.length - 2) * 38);

    ctx.fillStyle = '#F4F4F4';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0D0D0D';
    ctx.fillRect(0, 0, canvas.width, 124);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 32px system-ui, sans-serif';
    ctx.fillText('ARVEN · NOTA DE VENTA', 36, 62);
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText(`Fecha: ${p.fecha} · ${p.cliente}`, 36, 98);

    let y = 180;
    items.forEach(d => {
      ctx.fillStyle = '#0D0D0D';
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillText(`${d.cant}x ${d.item}`, 36, y);
      ctx.fillText(`$${(d.cant * d.precio).toFixed(2)}`, 470, y);
      y += 38;
    });

    const saldo = Math.max(0, Number(p.total) - Number(p.abonado));
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(`Total: $${Number(p.total).toFixed(2)}`, 36, y + 40);
    ctx.fillStyle = '#4260E6';
    ctx.fillText(`Abonado: $${Number(p.abonado).toFixed(2)}`, 36, y + 78);
    ctx.fillStyle = saldo > 0 ? '#dc2626' : '#16a34a';
    ctx.fillText(`Saldo: $${saldo.toFixed(2)}`, 36, y + 116);
  }, [vista, ticketPedido]);

  async function compartirTicket() {
    if (!canvasRef.current) return;
    canvasRef.current.toBlob(async blob => {
      const file = new File([blob], `ticket-${ticketPedido.cliente}.png`, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: `Nota - ${ticketPedido.cliente}` });
      } else {
        const a = document.createElement('a');
        a.download = `ticket-${ticketPedido.cliente}.png`;
        a.href = canvasRef.current.toDataURL('image/png');
        a.click();
      }
    }, 'image/png');
  }

  const bgApp = dark ? 'bg-[#0D0D0D] text-[#F4F4F4]' : 'bg-[#F4F4F4] text-[#0D0D0D]';
  const surface = dark ? 'bg-[#171717] border-white/10' : 'bg-white border-black/8';
  const muted = dark ? 'text-zinc-400' : 'text-zinc-500';
  const inputCls = dark
    ? 'bg-[#171717] border-white/15 text-[#F4F4F4] placeholder:text-zinc-500'
    : 'bg-[#F4F4F4] border-black/10 text-[#0D0D0D] placeholder:text-zinc-400';

  const scrollHideStyle = `
    .no-scrollbar::-webkit-scrollbar { display: none; }
    .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
    html, body { scrollbar-width: none; -ms-overflow-style: none; }
    html::-webkit-scrollbar, body::-webkit-scrollbar { display: none; }
  `;

  if (loading) {
    return (
      <div className={`min-h-dvh flex items-center justify-center ${bgApp} text-sm`}>
        <style>{scrollHideStyle}</style>
        Cargando...
      </div>
    );
  }

  // ==================== PANTALLA: REGISTRO MOVIMIENTO (KEYPAD LIMPIO) ====================
  if (vista === 'registro') {
    const teclas = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'];
    const provSel = catalogoProv.find(p => p.id === fReg.proveedor_ref_id);

    return (
      <div className="min-h-dvh bg-[#0D0D0D] text-white flex flex-col overflow-hidden">
        <style>{scrollHideStyle}</style>
        <div className="fixed top-0 inset-x-0 h-[env(safe-area-inset-top)] bg-[#0D0D0D] z-50 pointer-events-none" />

        <header className="px-4 pt-[calc(0.9rem+env(safe-area-inset-top))] pb-3 flex items-center justify-between shrink-0">
          <button onClick={volver} className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center">
            <ChevronLeft size={20} />
          </button>
          <span className="text-sm font-semibold">
            {fReg.tipo === 'ingreso' ? 'Cobrar' : fReg.tipo === 'gasto' ? 'Pagar' : 'Transferir'}
          </span>
          <div className="w-10" />
        </header>

        <div className={`flex-1 rounded-t-[2rem] px-5 pt-4 pb-3 flex flex-col justify-between min-h-0 ${dark ? 'bg-[#141414] text-[#F4F4F4]' : 'bg-white text-[#0D0D0D]'}`}>
          <div className="space-y-2.5 max-w-md w-full mx-auto shrink-0">
            <div className={`grid grid-cols-3 p-1 rounded-full ${dark ? 'bg-[#0D0D0D]' : 'bg-[#F4F4F4]'}`}>
              {['gasto', 'ingreso', 'transferencia'].map(t => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFReg(prev => ({ ...prev, tipo: t }))}
                  className={`py-2 rounded-full text-xs font-semibold transition ${fReg.tipo === t ? (dark ? 'bg-white text-[#0D0D0D]' : 'bg-[#0D0D0D] text-white') : muted
                    }`}
                >
                  {t === 'gasto' ? 'Pago' : t === 'ingreso' ? 'Cobro' : 'Transf.'}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-2 relative">
              {fReg.tipo !== 'transferencia' && (
                <button
                  type="button"
                  onClick={() => setDropdownProvOpen(o => !o)}
                  className={`w-full rounded-2xl border px-3.5 py-2 flex items-center justify-between text-left ${dark ? 'bg-[#0D0D0D] border-white/10' : 'bg-[#F4F4F4] border-black/5'}`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-[11px] shrink-0 ${dark ? 'bg-white text-[#0D0D0D]' : 'bg-[#0D0D0D] text-white'}`}>
                      {provSel ? provSel.nombre.slice(0, 2).toUpperCase() : 'GR'}
                    </div>
                    <span className="text-xs font-semibold truncate">
                      {provSel ? provSel.nombre : 'General / Sin proveedor'}
                    </span>
                  </div>
                  <ChevronDown size={16} className={muted} />
                </button>
              )}

              {dropdownProvOpen && fReg.tipo !== 'transferencia' && (
                <div className={`absolute inset-x-0 top-12 rounded-2xl border shadow-xl z-50 max-h-40 overflow-y-auto no-scrollbar ${dark ? 'bg-[#1c1c1c] border-white/15' : 'bg-white border-black/10'}`}>
                  <button
                    type="button"
                    onClick={() => { setFReg(prev => ({ ...prev, proveedor_ref_id: '' })); setDropdownProvOpen(false); }}
                    className={`w-full px-4 py-2.5 text-left text-xs ${muted}`}
                  >
                    General / Sin proveedor
                  </button>
                  {catalogoProv.map(pr => (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => { setFReg(prev => ({ ...prev, proveedor_ref_id: pr.id })); setDropdownProvOpen(false); }}
                      className={`w-full px-4 py-2.5 text-left text-xs flex justify-between border-t ${dark ? 'border-white/5' : 'border-black/5'}`}
                    >
                      <span className="font-semibold">{pr.nombre}</span>
                      <span className={muted}>{pr.contacto || ''}</span>
                    </button>
                  ))}
                </div>
              )}

              <select
                value={fReg.cuenta_id}
                onChange={e => setFReg(prev => ({ ...prev, cuenta_id: e.target.value }))}
                className={`w-full rounded-2xl border px-3.5 py-2.5 text-xs font-medium ${inputCls}`}
              >
                {cuentas.map(c => (
                  <option key={c.id} value={c.id}>
                    {fReg.tipo === 'transferencia' ? `Desde: ${c.nombre}` : c.nombre} · ${Number(saldosPorCuenta[c.id] || 0).toFixed(2)}
                  </option>
                ))}
              </select>

              {fReg.tipo === 'transferencia' && (
                <select
                  value={fReg.cuenta_destino_id}
                  onChange={e => setFReg(prev => ({ ...prev, cuenta_destino_id: e.target.value }))}
                  className={`w-full rounded-2xl border px-3.5 py-2.5 text-xs font-medium ${inputCls}`}
                >
                  {cuentas.map(c => (
                    <option key={c.id} value={c.id}>
                      Hacia: {c.nombre}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="text-center py-3">
              <p className={`text-[10px] uppercase tracking-widest ${muted}`}>USD</p>
              <p className="text-5xl font-bold tabular-nums tracking-tight mt-0.5">
                <span className={`text-2xl align-top mr-1 ${muted}`}>$</span>
                {fReg.montoStr}
              </p>
            </div>
          </div>

          <div className="max-w-md w-full mx-auto space-y-2.5 shrink-0">
            <div className="grid grid-cols-3 gap-y-1 gap-x-4 text-center">
              {teclas.map(t => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFReg(prev => ({ ...prev, montoStr: aplicarTecla(prev.montoStr, t) }))}
                  className="h-11 rounded-2xl text-2xl font-medium flex items-center justify-center active:opacity-40 transition"
                >
                  {t === 'back' ? <Delete size={21} /> : t}
                </button>
              ))}
            </div>
            {!provSel && fReg.tipo !== 'transferencia' && (
              <input
                placeholder="Concepto (opcional)"
                value={fReg.categoria}
                onChange={e => setFReg(prev => ({ ...prev, categoria: e.target.value }))}
                className={`w-full rounded-xl border px-3.5 py-2 text-xs ${inputCls}`}
              />
            )}
          </div>
        </div>

        <div className={`px-5 pt-2 pb-[calc(0.9rem+env(safe-area-inset-bottom))] shrink-0 ${dark ? 'bg-[#141414]' : 'bg-white'}`}>
          <button
            onClick={guardarRegistroKeypad}
            className="max-w-md w-full mx-auto block py-3.5 rounded-full bg-[#0D0D0D] text-white font-semibold text-sm active:scale-[0.99]"
          >
            Confirmar {fReg.tipo === 'gasto' ? 'pago' : fReg.tipo === 'ingreso' ? 'cobro' : 'transferencia'}
          </button>
        </div>
      </div>
    );
  }

  // ==================== PANTALLA: COMPRA A PROVEEDOR (KEYPAD) ====================
  if (vista === 'nuevo_prov') {
    const teclas = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'];
    return (
      <div className="min-h-dvh bg-[#0D0D0D] text-white flex flex-col overflow-hidden">
        <style>{scrollHideStyle}</style>
        <div className="fixed top-0 inset-x-0 h-[env(safe-area-inset-top)] bg-[#0D0D0D] z-50 pointer-events-none" />

        <header className="px-4 pt-[calc(0.9rem+env(safe-area-inset-top))] pb-3 flex items-center justify-between shrink-0">
          <button onClick={volver} className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center">
            <ChevronLeft size={20} />
          </button>
          <span className="text-sm font-semibold">Compra a proveedor</span>
          <div className="w-10" />
        </header>

        <div className={`flex-1 rounded-t-[2rem] px-5 pt-4 pb-3 flex flex-col justify-between min-h-0 ${dark ? 'bg-[#141414] text-[#F4F4F4]' : 'bg-white text-[#0D0D0D]'}`}>
          <div className="space-y-2.5 max-w-md w-full mx-auto shrink-0">
            <select
              value={fCompraProv.proveedor_ref_id}
              onChange={e => {
                const id = e.target.value;
                const sel = catalogoProv.find(p => p.id === id);
                setFCompraProv(prev => ({ ...prev, proveedor_ref_id: id, proveedor: sel?.nombre || prev.proveedor }));
              }}
              className={`w-full rounded-2xl border px-4 py-2.5 text-sm ${inputCls}`}
            >
              <option value="">Seleccionar proveedor...</option>
              {catalogoProv.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>

            {!fCompraProv.proveedor_ref_id && (
              <input
                required
                placeholder="Nombre del proveedor"
                value={fCompraProv.proveedor}
                onChange={e => setFCompraProv(prev => ({ ...prev, proveedor: e.target.value }))}
                className={`w-full rounded-2xl border px-4 py-2.5 text-sm ${inputCls}`}
              />
            )}

            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="Concepto"
                value={fCompraProv.concepto}
                onChange={e => setFCompraProv(prev => ({ ...prev, concepto: e.target.value }))}
                className={`rounded-2xl border px-3.5 py-2 text-xs ${inputCls}`}
              />
              <input
                type="date"
                value={fCompraProv.fecha_limite}
                onChange={e => setFCompraProv(prev => ({ ...prev, fecha_limite: e.target.value }))}
                className={`rounded-2xl border px-3.5 py-2 text-xs ${inputCls}`}
              />
            </div>

            <div className="text-center py-3">
              <p className={`text-[10px] uppercase tracking-widest ${muted}`}>Monto (USD)</p>
              <p className="text-5xl font-bold tabular-nums tracking-tight mt-0.5">
                <span className={`text-2xl align-top mr-1 ${muted}`}>$</span>
                {fCompraProv.montoStr}
              </p>
            </div>
          </div>

          <div className="max-w-md w-full mx-auto shrink-0">
            <div className="grid grid-cols-3 gap-y-1 gap-x-4 text-center">
              {teclas.map(t => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFCompraProv(prev => ({ ...prev, montoStr: aplicarTecla(prev.montoStr, t) }))}
                  className="h-11 rounded-2xl text-2xl font-medium flex items-center justify-center active:opacity-40 transition"
                >
                  {t === 'back' ? <Delete size={21} /> : t}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className={`px-5 pt-2 pb-[calc(0.9rem+env(safe-area-inset-bottom))] shrink-0 ${dark ? 'bg-[#141414]' : 'bg-white'}`}>
          <button
            onClick={guardarCompraProveedorKeypad}
            className="max-w-md w-full mx-auto block py-3.5 rounded-full bg-[#0D0D0D] text-white font-semibold text-sm"
          >
            Guardar compra
          </button>
        </div>
      </div>
    );
  }

  // ==================== PANTALLA: AGREGAR CUENTA ====================
  if (vista === 'nueva_cuenta') {
    return (
      <div className={`min-h-dvh flex flex-col ${bgApp}`}>
        <style>{scrollHideStyle}</style>
        <div className="px-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-3 flex items-center justify-between max-w-lg w-full mx-auto">
          <button onClick={volver} className={`w-10 h-10 rounded-full border flex items-center justify-center ${surface}`}>
            <X size={18} />
          </button>
          <h1 className="text-base font-bold">Nueva cuenta</h1>
          <div className="w-10" />
        </div>

        <form onSubmit={guardarCuenta} className="flex-1 px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] max-w-lg w-full mx-auto flex flex-col justify-between gap-4">
          <div className="space-y-3.5">
            <div className={`flex items-center gap-2.5 rounded-full border px-4 py-3 ${surface}`}>
              <Search size={17} className={muted} />
              <input
                value={busquedaBanco}
                onChange={e => setBusquedaBanco(e.target.value)}
                placeholder="Buscar banco..."
                className="bg-transparent text-sm w-full outline-none"
              />
            </div>

            {bancosFiltrados.length === 0 ? (
              <div className={`rounded-3xl border p-5 text-xs text-center ${surface} ${muted}`}>
                No hay bancos en Supabase.
              </div>
            ) : (
              <div className={`rounded-3xl border overflow-hidden divide-y max-h-56 overflow-y-auto no-scrollbar ${surface} ${dark ? 'divide-white/5' : 'divide-black/5'}`}>
                {bancosFiltrados.map(b => {
                  const activo = fCuenta.banco_id === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setFCuenta(prev => ({ ...prev, banco_id: b.id }))}
                      className="w-full px-4 py-3 flex items-center justify-between text-left"
                    >
                      <div className="flex items-center gap-3">
                        <BancoLogo banco={b} />
                        <div>
                          <p className="text-sm font-semibold">{b.nombre}</p>
                          <p className={`text-[11px] ${muted}`}>{b.codigo || 'Banco'}</p>
                        </div>
                      </div>
                      <span className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${activo ? 'border-[#4260E6] bg-[#4260E6]' : (dark ? 'border-zinc-600' : 'border-zinc-300')
                        }`}>
                        {activo && <span className="w-2 h-2 rounded-full bg-white" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="space-y-2.5">
              <input
                placeholder="Alias de cuenta (opcional)"
                value={fCuenta.nombre}
                onChange={e => setFCuenta({ ...fCuenta, nombre: e.target.value })}
                className={`w-full rounded-2xl border px-4 py-3 text-sm ${surface}`}
              />
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  placeholder="Número de cuenta"
                  value={fCuenta.numero_cuenta}
                  onChange={e => setFCuenta({ ...fCuenta, numero_cuenta: e.target.value })}
                  className={`rounded-2xl border px-4 py-3 text-sm ${surface}`}
                />
                <select
                  value={fCuenta.tipo_cuenta}
                  onChange={e => setFCuenta({ ...fCuenta, tipo_cuenta: e.target.value })}
                  className={`rounded-2xl border px-3 py-3 text-sm ${surface}`}
                >
                  <option value="ahorros">Ahorros</option>
                  <option value="corriente">Corriente</option>
                  <option value="efectivo">Efectivo</option>
                </select>
              </div>
              <input
                type="number"
                step="0.01"
                placeholder="Saldo inicial ($)"
                value={fCuenta.saldo_inicial}
                onChange={e => setFCuenta({ ...fCuenta, saldo_inicial: e.target.value })}
                className={`w-full rounded-2xl border px-4 py-3 text-sm ${surface}`}
              />
            </div>
          </div>

          <button type="submit" disabled={!fCuenta.banco_id} className="w-full py-4 rounded-full bg-[#0D0D0D] text-white font-semibold text-sm disabled:opacity-40">
            Agregar cuenta
          </button>
        </form>
      </div>
    );
  }

  // ==================== PANTALLA: NUEVO PEDIDO (BOTÓN FIJO SIEMPRE VISIBLE) ====================
  if (vista === 'nuevo_pedido') {
    return (
      <div className={`h-dvh flex flex-col overflow-hidden ${bgApp}`}>
        <style>{scrollHideStyle}</style>
        <div className="fixed top-0 inset-x-0 h-[env(safe-area-inset-top)] bg-[#0D0D0D] z-50 pointer-events-none" />

        <header className="bg-[#0D0D0D] text-white px-4 pt-[calc(0.9rem+env(safe-area-inset-top))] pb-3.5 flex items-center justify-between shrink-0">
          <button onClick={volver} className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center">
            <ChevronLeft size={20} />
          </button>
          <h1 className="text-sm font-semibold">Nuevo pedido</h1>
          <span className="text-[11px] bg-white/15 px-2.5 py-1 rounded-full">Pendiente</span>
        </header>

        <form onSubmit={guardarPedido} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto no-scrollbar max-w-lg w-full mx-auto px-4 pt-4 pb-5 space-y-3.5">
            <div className={`rounded-3xl border p-4 flex items-center justify-between ${surface}`}>
              <div>
                <p className={`text-[11px] uppercase tracking-wider ${muted}`}>Total del pedido</p>
                <p className="text-3xl font-bold tabular-nums mt-0.5">${totalNuevoPedido.toFixed(2)}</p>
              </div>
              <span className={`text-xs px-3 py-1.5 rounded-full font-medium ${dark ? 'bg-white/10' : 'bg-[#F4F4F4]'}`}>
                {fPedido.items.length} {fPedido.items.length === 1 ? 'item' : 'items'}
              </span>
            </div>

            <div className="space-y-2">
              <label className={`text-[11px] font-medium ml-1 ${muted}`}>Cliente</label>
              <select
                value={fPedido.cliente_id}
                onChange={e => {
                  const id = e.target.value;
                  const sel = clientes.find(c => c.id === id);
                  setFPedido(prev => ({ ...prev, cliente_id: id, cliente: sel?.nombre || prev.cliente }));
                }}
                className={`w-full rounded-2xl border px-4 py-3 text-sm ${surface}`}
              >
                <option value="">Seleccionar cliente guardado...</option>
                {clientes.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
              {!fPedido.cliente_id && (
                <input
                  required
                  placeholder="O escribe el nombre del cliente"
                  value={fPedido.cliente}
                  onChange={e => setFPedido({ ...fPedido, cliente: e.target.value })}
                  className={`w-full rounded-2xl border px-4 py-3 text-sm ${surface}`}
                />
              )}
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <span className={`text-[11px] font-medium ${muted}`}>Productos</span>
                <button
                  type="button"
                  onClick={() => setFPedido(prev => ({ ...prev, items: [...prev.items, { producto_id: '', item: '', cant: 1, precio: '' }] }))}
                  className="text-xs font-semibold text-[#4260E6] flex items-center gap-1"
                >
                  <Plus size={14} /> Agregar
                </button>
              </div>

              {fPedido.items.map((it, idx) => (
                <div key={idx} className={`rounded-2xl border p-3.5 space-y-2.5 ${surface}`}>
                  <select
                    value={it.producto_id || ''}
                    onChange={e => {
                      const prodId = e.target.value;
                      const prod = productos.find(p => p.id === prodId);
                      const items = [...fPedido.items];
                      items[idx] = {
                        ...items[idx],
                        producto_id: prodId,
                        item: prod ? prod.nombre : items[idx].item,
                        precio: prod ? String(prod.precio_base ?? '') : items[idx].precio,
                      };
                      setFPedido({ ...fPedido, items });
                    }}
                    className={`w-full rounded-xl border px-3 py-2 text-xs ${inputCls}`}
                  >
                    <option value="">Elegir producto del catálogo (opcional)</option>
                    {productos.map(p => (
                      <option key={p.id} value={p.id}>{p.nombre} (${Number(p.precio_base || 0).toFixed(2)})</option>
                    ))}
                  </select>

                  <div className="flex items-center gap-2">
                    <input
                      required
                      placeholder={`Modelo / producto #${idx + 1}`}
                      value={it.item}
                      onChange={e => {
                        const items = [...fPedido.items];
                        items[idx].item = e.target.value;
                        setFPedido({ ...fPedido, items });
                      }}
                      className={`flex-1 rounded-xl border px-3 py-2 text-sm ${inputCls}`}
                    />
                    {fPedido.items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setFPedido(prev => ({ ...prev, items: prev.items.filter((_, i) => i !== idx) }))}
                        className="w-9 h-9 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center shrink-0"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div className={`flex items-center rounded-xl border ${inputCls}`}>
                      <button
                        type="button"
                        onClick={() => {
                          const items = [...fPedido.items];
                          items[idx].cant = Math.max(1, Number(items[idx].cant || 1) - 1);
                          setFPedido({ ...fPedido, items });
                        }}
                        className="px-3 py-2"
                      >
                        <Minus size={14} />
                      </button>
                      <span className="text-sm font-semibold px-2 tabular-nums">{it.cant}</span>
                      <button
                        type="button"
                        onClick={() => {
                          const items = [...fPedido.items];
                          items[idx].cant = Number(items[idx].cant || 1) + 1;
                          setFPedido({ ...fPedido, items });
                        }}
                        className="px-3 py-2"
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                    <input
                      required
                      type="number"
                      step="0.01"
                      placeholder="Precio unit. ($)"
                      value={it.precio}
                      onChange={e => {
                        const items = [...fPedido.items];
                        items[idx].precio = e.target.value;
                        setFPedido({ ...fPedido, items });
                      }}
                      className={`flex-1 rounded-xl border px-3 py-2 text-sm text-right tabular-nums ${inputCls}`}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className={`rounded-2xl border p-3.5 space-y-2.5 ${surface}`}>
              <p className={`text-[11px] font-medium ${muted}`}>Abono inicial (opcional)</p>
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={fPedido.cuenta_id}
                  onChange={e => setFPedido({ ...fPedido, cuenta_id: e.target.value })}
                  className={`rounded-xl border px-3 py-2.5 text-xs ${inputCls}`}
                >
                  {cuentas.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                </select>
                <input
                  type="number"
                  step="0.01"
                  placeholder="$ 0.00"
                  value={fPedido.abonado}
                  onChange={e => setFPedido({ ...fPedido, abonado: e.target.value })}
                  className={`rounded-xl border px-3 py-2.5 text-sm text-right tabular-nums ${inputCls}`}
                />
              </div>
            </div>
          </div>

          <div className={`border-t px-4 pt-3 pb-[calc(0.85rem+env(safe-area-inset-bottom))] shrink-0 ${dark ? 'bg-[#0D0D0D] border-white/10' : 'bg-[#F4F4F4] border-black/8'}`}>
            <button type="submit" className="max-w-lg w-full mx-auto block py-3.5 rounded-full bg-[#0D0D0D] text-white font-semibold text-sm shadow-lg">
              Guardar pedido · ${totalNuevoPedido.toFixed(2)}
            </button>
          </div>
        </form>
      </div>
    );
  }

  // ==================== PANTALLAS CRUD ====================
  if (vista === 'crud_cliente') {
    return (
      <div className={`min-h-dvh flex flex-col ${bgApp}`}>
        <style>{scrollHideStyle}</style>
        <div className="fixed top-0 inset-x-0 h-[env(safe-area-inset-top)] bg-[#0D0D0D] z-50 pointer-events-none" />
        <header className="bg-[#0D0D0D] text-white px-4 pt-[calc(0.9rem+env(safe-area-inset-top))] pb-4 flex items-center gap-3">
          <button onClick={volver} className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center"><ChevronLeft size={20} /></button>
          <h1 className="text-sm font-semibold">{editCliente ? 'Editar cliente' : 'Nuevo cliente'}</h1>
        </header>
        <form onSubmit={guardarCliente} className="px-4 pt-5 space-y-3.5 max-w-lg w-full mx-auto">
          <input required placeholder="Nombre completo" value={fCliente.nombre} onChange={e => setFCliente({ ...fCliente, nombre: e.target.value })} className={`w-full rounded-2xl border px-4 py-3 text-sm ${inputCls}`} />
          <input placeholder="Teléfono / WhatsApp" value={fCliente.telefono} onChange={e => setFCliente({ ...fCliente, telefono: e.target.value })} className={`w-full rounded-2xl border px-4 py-3 text-sm ${inputCls}`} />
          <input placeholder="Correo (opcional)" value={fCliente.correo} onChange={e => setFCliente({ ...fCliente, correo: e.target.value })} className={`w-full rounded-2xl border px-4 py-3 text-sm ${inputCls}`} />
          <textarea placeholder="Notas (tallas, preferencias...)" value={fCliente.notas} onChange={e => setFCliente({ ...fCliente, notas: e.target.value })} className={`w-full rounded-2xl border px-4 py-3 text-sm ${inputCls}`} rows={3} />
          <button type="submit" className="w-full py-3.5 rounded-full bg-[#0D0D0D] text-white font-semibold text-sm">Guardar cliente</button>
        </form>
      </div>
    );
  }

  if (vista === 'crud_prov') {
    return (
      <div className={`min-h-dvh flex flex-col ${bgApp}`}>
        <style>{scrollHideStyle}</style>
        <div className="fixed top-0 inset-x-0 h-[env(safe-area-inset-top)] bg-[#0D0D0D] z-50 pointer-events-none" />
        <header className="bg-[#0D0D0D] text-white px-4 pt-[calc(0.9rem+env(safe-area-inset-top))] pb-4 flex items-center gap-3">
          <button onClick={volver} className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center"><ChevronLeft size={20} /></button>
          <h1 className="text-sm font-semibold">{editProv ? 'Editar proveedor' : 'Nuevo proveedor'}</h1>
        </header>
        <form onSubmit={guardarCatProv} className="px-4 pt-5 space-y-3.5 max-w-lg w-full mx-auto">
          <input required placeholder="Nombre del proveedor" value={fCatProv.nombre} onChange={e => setFCatProv({ ...fCatProv, nombre: e.target.value })} className={`w-full rounded-2xl border px-4 py-3 text-sm ${inputCls}`} />
          <input placeholder="Contacto / asesor" value={fCatProv.contacto} onChange={e => setFCatProv({ ...fCatProv, contacto: e.target.value })} className={`w-full rounded-2xl border px-4 py-3 text-sm ${inputCls}`} />
          <input placeholder="Teléfono" value={fCatProv.telefono} onChange={e => setFCatProv({ ...fCatProv, telefono: e.target.value })} className={`w-full rounded-2xl border px-4 py-3 text-sm ${inputCls}`} />
          <textarea placeholder="Notas" value={fCatProv.notas} onChange={e => setFCatProv({ ...fCatProv, notas: e.target.value })} className={`w-full rounded-2xl border px-4 py-3 text-sm ${inputCls}`} rows={3} />
          <button type="submit" className="w-full py-3.5 rounded-full bg-[#0D0D0D] text-white font-semibold text-sm">Guardar proveedor</button>
        </form>
      </div>
    );
  }

  if (vista === 'crud_producto') {
    return (
      <div className={`min-h-dvh flex flex-col ${bgApp}`}>
        <style>{scrollHideStyle}</style>
        <div className="fixed top-0 inset-x-0 h-[env(safe-area-inset-top)] bg-[#0D0D0D] z-50 pointer-events-none" />
        <header className="bg-[#0D0D0D] text-white px-4 pt-[calc(0.9rem+env(safe-area-inset-top))] pb-4 flex items-center gap-3">
          <button onClick={volver} className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center"><ChevronLeft size={20} /></button>
          <h1 className="text-sm font-semibold">{editProducto ? 'Editar producto' : 'Nuevo producto'}</h1>
        </header>
        <form onSubmit={guardarProducto} className="px-4 pt-5 space-y-3.5 max-w-lg w-full mx-auto">
          <input placeholder="SKU / código (opcional)" value={fProducto.sku} onChange={e => setFProducto({ ...fProducto, sku: e.target.value })} className={`w-full rounded-2xl border px-4 py-3 text-sm ${inputCls}`} />
          <input required placeholder="Nombre del producto" value={fProducto.nombre} onChange={e => setFProducto({ ...fProducto, nombre: e.target.value })} className={`w-full rounded-2xl border px-4 py-3 text-sm ${inputCls}`} />
          <div className="grid grid-cols-2 gap-2.5">
            <input required type="number" step="0.01" placeholder="Precio base ($)" value={fProducto.precio_base} onChange={e => setFProducto({ ...fProducto, precio_base: e.target.value })} className={`rounded-2xl border px-4 py-3 text-sm ${inputCls}`} />
            <input required type="number" step="0.01" placeholder="Costo ref. ($)" value={fProducto.costo_ref} onChange={e => setFProducto({ ...fProducto, costo_ref: e.target.value })} className={`rounded-2xl border px-4 py-3 text-sm ${inputCls}`} />
          </div>
          <label className="flex items-center gap-2 text-xs px-1">
            <input type="checkbox" checked={fProducto.activo} onChange={e => setFProducto({ ...fProducto, activo: e.target.checked })} />
            Producto activo
          </label>
          <button type="submit" className="w-full py-3.5 rounded-full bg-[#0D0D0D] text-white font-semibold text-sm">Guardar producto</button>
        </form>
      </div>
    );
  }

  // ==================== OTRAS SUB-PANTALLAS ====================
  if (['nuevo_fijo', 'abono', 'ticket'].includes(vista)) {
    const titulos = {
      nuevo_fijo: 'Nuevo gasto fijo',
      abono: `Abono · ${abonoPedido?.cliente || ''}`,
      ticket: 'Nota de venta',
    };
    return (
      <div className={`min-h-dvh flex flex-col ${bgApp}`}>
        <style>{scrollHideStyle}</style>
        <div className="fixed top-0 inset-x-0 h-[env(safe-area-inset-top)] bg-[#0D0D0D] z-50 pointer-events-none" />
        <header className="bg-[#0D0D0D] text-white px-4 pt-[calc(0.9rem+env(safe-area-inset-top))] pb-4 flex items-center gap-3">
          <button onClick={volver} className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center"><ChevronLeft size={20} /></button>
          <h1 className="text-sm font-semibold">{titulos[vista]}</h1>
        </header>

        <main className="flex-1 px-4 pt-5 pb-[calc(2.5rem+env(safe-area-inset-bottom))] max-w-lg w-full mx-auto">
          {vista === 'nuevo_fijo' && (
            <form onSubmit={guardarFijo} className="space-y-3.5">
              <select value={fFijo.servicio} onChange={e => setFFijo({ ...fFijo, servicio: e.target.value })} className={`w-full rounded-xl border px-3.5 py-3 text-sm ${inputCls}`}>
                <option value="internet">Internet</option>
                <option value="luz">Luz</option>
                <option value="agua">Agua</option>
                <option value="plan">Plan móvil</option>
                <option value="otro">Otro servicio</option>
              </select>
              <input required placeholder="Nombre del gasto" value={fFijo.nombre} onChange={e => setFFijo({ ...fFijo, nombre: e.target.value })} className={`w-full rounded-xl border px-3.5 py-3 text-sm ${inputCls}`} />
              <input required type="number" step="0.01" placeholder="Monto ($)" value={fFijo.monto} onChange={e => setFFijo({ ...fFijo, monto: e.target.value })} className={`w-full rounded-xl border px-3.5 py-3 text-sm ${inputCls}`} />
              <input type="number" min="1" max="31" placeholder="Día de pago (1 - 31)" value={fFijo.dia_pago} onChange={e => setFFijo({ ...fFijo, dia_pago: e.target.value })} className={`w-full rounded-xl border px-3.5 py-3 text-sm ${inputCls}`} />
              <button type="submit" className="w-full py-3.5 rounded-full bg-[#0D0D0D] text-white font-semibold text-sm">Guardar gasto fijo</button>
            </form>
          )}

          {vista === 'abono' && abonoPedido && (
            <form onSubmit={registrarAbono} className="space-y-3.5">
              <select value={cuentaAbonoId} onChange={e => setCuentaAbonoId(e.target.value)} className={`w-full rounded-xl border px-3.5 py-3 text-sm ${inputCls}`}>
                {cuentas.map(c => <option key={c.id} value={c.id}>Cuenta destino: {c.nombre}</option>)}
              </select>
              <input required type="number" step="0.01" placeholder="Monto del abono ($)" value={montoAbono} onChange={e => setMontoAbono(e.target.value)} className={`w-full rounded-xl border px-3.5 py-3 text-sm ${inputCls}`} />
              <button type="submit" className="w-full py-3.5 rounded-full bg-[#0D0D0D] text-white font-semibold text-sm">Guardar abono</button>
            </form>
          )}

          {vista === 'ticket' && ticketPedido && (
            <div className="space-y-4">
              <canvas ref={canvasRef} className="w-full rounded-2xl border border-black/10" />
              <button onClick={compartirTicket} className="w-full py-3.5 rounded-full bg-[#0D0D0D] text-white font-semibold text-sm flex items-center justify-center gap-2">
                <Share2 size={16} /> Compartir / Descargar PNG
              </button>
            </div>
          )}
        </main>
      </div>
    );
  }

  // ==================== APP PRINCIPAL ====================
  return (
    <div className={`min-h-dvh pb-[calc(6.5rem+env(safe-area-inset-bottom))] ${bgApp}`}>
      <style>{scrollHideStyle}</style>
      {/* Franja sólida superior para evitar degradado blanco en iOS PWA */}
      <div className="fixed top-0 inset-x-0 h-[env(safe-area-inset-top)] bg-[#0D0D0D] z-50 pointer-events-none" />

      {vista === 'inicio' ? (
        <div className="relative">
          <div className="bg-[#0D0D0D] text-white px-5 pt-[calc(1rem+env(safe-area-inset-top))] pb-24 rounded-b-[2.5rem]">
            <div className="max-w-lg mx-auto">
              <div className="flex items-center justify-between">
                <button onClick={() => irA('nueva_cuenta', 'inicio')} className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center">
                  <Building2 size={17} />
                </button>
                <div className="flex items-center gap-2">
                  <button onClick={() => irA('catalogos', 'inicio')} className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center" title="Catálogos">
                    <BookOpen size={16} />
                  </button>
                  <button onClick={() => setDark(d => !d)} className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center">
                    {dark ? <Sun size={16} /> : <Moon size={16} />}
                  </button>
                  <button onClick={() => irA('fijos', 'inicio')} className="relative w-9 h-9 rounded-full bg-white/10 flex items-center justify-center">
                    <Bell size={17} />
                    {fijosPorVencer.length > 0 && <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#4260E6]" />}
                  </button>
                </div>
              </div>
              <div className="text-center mt-5">
                <p className="text-[11px] uppercase tracking-[0.2em] text-zinc-400">Balance total</p>
                <h1 className="text-3xl font-bold tabular-nums mt-1">${saldoTotal.toFixed(2)}</h1>
              </div>
            </div>
          </div>

          {/* TARJETA BANCARIA CENTRADA / CARRUSEL SIN SCROLL VISIBLE */}
          <div className="max-w-lg mx-auto -mt-16 overflow-x-clip">
            {cuentas.length === 0 ? (
              <div className="px-4 pt-1 pb-6">
                <button
                  type="button"
                  onClick={() => irA('nueva_cuenta', 'inicio')}
                  className={`w-full rounded-3xl p-6 text-sm font-medium shadow-[0_14px_30px_rgba(13,13,13,0.08)] border ${surface}`}
                >
                  + Agrega una cuenta vinculada a tu banco
                </button>
              </div>
            ) : cuentas.length === 1 ? (
              (() => {
                const c = cuentas[0];
                const banco = bancosPorId[c.banco_id];
                return (
                  <div className="px-4 pt-1 pb-6">
                    <button
                      type="button"
                      onClick={() => { setCuentaActivaId(c.id); irA('cuenta', 'inicio'); }}
                      className={`w-full rounded-3xl p-6 text-left shadow-[0_14px_30px_rgba(13,13,13,0.08)] border transition active:scale-[0.99] ${surface}`}
                    >
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <BancoLogo banco={banco} size="sm" />
                          <span className="text-xs font-semibold uppercase tracking-wider opacity-75 truncate">
                            {banco?.nombre || c.nombre}
                          </span>
                        </div>
                        <span className="text-[11px] opacity-60 shrink-0">{c.tipo_cuenta || 'ahorros'}</span>
                      </div>
                      <p className="text-4xl font-bold tabular-nums mt-7 truncate">
                        ${Number(saldosPorCuenta[c.id] ?? c.saldo_inicial ?? 0).toFixed(2)}
                      </p>
                      <div className="flex items-center justify-between gap-2 mt-4 min-w-0">
                        <span className={`text-xs truncate ${muted}`}>
                          {c.nombre} · {mascararCuenta(c.numero_cuenta)}
                        </span>
                        <span className="w-9 h-9 rounded-full bg-[#0D0D0D] text-white flex items-center justify-center shrink-0">
                          <ArrowRight size={16} />
                        </span>
                      </div>
                    </button>
                  </div>
                );
              })()
            ) : (
              <div
                className="flex gap-3.5 overflow-x-auto snap-x snap-mandatory scroll-smooth px-4 pt-1 pb-6 no-scrollbar"
                style={{ scrollPaddingLeft: '16px', scrollPaddingRight: '16px' }}
              >
                {cuentas.map(c => {
                  const banco = bancosPorId[c.banco_id];
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => { setCuentaActivaId(c.id); irA('cuenta', 'inicio'); }}
                      className={`w-[calc(100%-1.5rem)] shrink-0 snap-center rounded-3xl p-5 text-left shadow-[0_14px_30px_rgba(13,13,13,0.08)] border transition active:scale-[0.99] ${surface}`}
                    >
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <BancoLogo banco={banco} size="sm" />
                          <span className="text-xs font-semibold uppercase tracking-wider opacity-75 truncate">
                            {banco?.nombre || c.nombre}
                          </span>
                        </div>
                        <span className="text-[11px] opacity-60 shrink-0">{c.tipo_cuenta || 'ahorros'}</span>
                      </div>
                      <p className="text-3xl sm:text-4xl font-bold tabular-nums mt-6 truncate">
                        ${Number(saldosPorCuenta[c.id] ?? c.saldo_inicial ?? 0).toFixed(2)}
                      </p>
                      <div className="flex items-center justify-between gap-2 mt-4 min-w-0">
                        <span className={`text-xs truncate ${muted}`}>
                          {c.nombre} · {mascararCuenta(c.numero_cuenta)}
                        </span>
                        <span className="w-9 h-9 rounded-full bg-[#0D0D0D] text-white flex items-center justify-center shrink-0">
                          <ArrowRight size={16} />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        <header className="sticky top-0 z-30 bg-[#0D0D0D] text-white px-4 pt-[calc(0.9rem+env(safe-area-inset-top))] pb-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {['cuenta', 'fijos', 'catalogos'].includes(vista) && (
              <button onClick={() => setVista('inicio')} className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center">
                <ChevronLeft size={18} />
              </button>
            )}
            <h1 className="text-base font-semibold">
              {vista === 'movimientos' && 'Movimientos'}
              {vista === 'pedidos' && 'Pedidos (Por cobrar)'}
              {vista === 'proveedores' && 'Proveedores'}
              {vista === 'fijos' && 'Gastos fijos'}
              {vista === 'catalogos' && 'Catálogos CRUD'}
              {vista === 'cuenta' && (cuentaActiva?.nombre || 'Cuenta')}
            </h1>
          </div>
          <button onClick={() => setDark(d => !d)} className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center">
            {dark ? <Sun size={15} /> : <Moon size={15} />}
          </button>
        </header>
      )}

      <main className="max-w-lg mx-auto px-4 pt-5 space-y-5">
        {errorMsg && <div className="rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-500 text-xs p-3">{errorMsg}</div>}

        {vista === 'inicio' && (
          <>
            <section className="grid grid-cols-4 gap-2 text-center">
              {[
                { label: 'Pagar / Cobrar', icon: ArrowLeftRight, run: () => irA('registro', 'inicio') },
                { label: 'Gastos fijos', icon: Calendar, run: () => irA('fijos', 'inicio') },
                { label: 'Nuevo pedido', icon: Receipt, run: () => irA('nuevo_pedido', 'inicio') },
                { label: 'Catálogos', icon: Users, run: () => irA('catalogos', 'inicio') },
              ].map(({ label, icon: Icon, run }) => (
                <button key={label} onClick={run} className="flex flex-col items-center gap-2">
                  <span className={`w-13 h-13 rounded-full border flex items-center justify-center ${surface}`}>
                    <Icon size={20} />
                  </span>
                  <span className={`text-[11px] font-medium ${muted}`}>{label}</span>
                </button>
              ))}
            </section>

            <section className="grid grid-cols-2 gap-3">
              <button onClick={() => irA('pedidos', 'inicio')} className={`rounded-2xl border p-3.5 text-left ${surface}`}>
                <p className={`text-[11px] ${muted}`}>Por cobrar</p>
                <p className="text-lg font-bold tabular-nums mt-0.5">${pendientePorCobrar.toFixed(2)}</p>
              </button>
              <button onClick={() => irA('proveedores', 'inicio')} className={`rounded-2xl border p-3.5 text-left ${surface}`}>
                <p className={`text-[11px] ${muted}`}>Por pagar</p>
                <p className="text-lg font-bold tabular-nums mt-0.5">${pendientePorPagar.toFixed(2)}</p>
              </button>
            </section>

            <section>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-bold">Movimientos</h2>
                <button onClick={() => irA('movimientos', 'inicio')} className={`text-xs font-medium ${muted}`}>Ver todo</button>
              </div>
              <div className="space-y-3">
                {movimientos.slice(0, 6).map(m => {
                  const esIngreso = m.tipo === 'ingreso';
                  const esGasto = m.tipo === 'gasto';
                  const montoCls = esIngreso
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : esGasto
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-[#4260E6]';
                  return (
                    <div key={m.id} className="flex items-center justify-between py-1">
                      <div>
                        <p className="text-sm font-semibold">{m.categoria}</p>
                        <p className={`text-xs ${muted}`}>{m.descripcion || m.tipo} · {m.fecha}</p>
                      </div>
                      <p className={`text-sm font-bold tabular-nums ${montoCls}`}>
                        {esIngreso ? '+' : esGasto ? '-' : ''}${Number(m.monto).toFixed(2)}
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {vista === 'catalogos' && (
          <section className="space-y-4">
            <div className={`grid grid-cols-3 p-1 rounded-full border ${surface}`}>
              {[
                { id: 'clientes', label: 'Clientes' },
                { id: 'proveedores', label: 'Proveedores' },
                { id: 'productos', label: 'Productos' },
              ].map(t => (
                <button
                  key={t.id}
                  onClick={() => setTabCatalogo(t.id)}
                  className={`py-2 rounded-full text-xs font-semibold ${tabCatalogo === t.id ? 'bg-[#0D0D0D] text-white' : muted}`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <div className={`flex-1 flex items-center gap-2 rounded-full border px-3.5 py-2 ${surface}`}>
                <Search size={15} className={muted} />
                <input value={busquedaCatalogo} onChange={e => setBusquedaCatalogo(e.target.value)} placeholder="Buscar..." className="bg-transparent text-xs w-full outline-none" />
              </div>
              <button
                onClick={() => {
                  if (tabCatalogo === 'clientes') abrirFormCliente(null);
                  if (tabCatalogo === 'proveedores') abrirFormProv(null);
                  if (tabCatalogo === 'productos') abrirFormProducto(null);
                }}
                className="bg-[#0D0D0D] text-white text-xs font-semibold px-4 rounded-full flex items-center gap-1"
              >
                <Plus size={14} /> Nuevo
              </button>
            </div>

            {tabCatalogo === 'clientes' && (
              <div className="space-y-2.5">
                {clientes.filter(c => (c.nombre || '').toLowerCase().includes(busquedaCatalogo.toLowerCase())).map(c => (
                  <div key={c.id} className={`rounded-2xl border p-4 flex items-center justify-between ${surface}`}>
                    <div>
                      <p className="text-sm font-semibold">{c.nombre}</p>
                      <p className={`text-xs ${muted}`}>{c.telefono || 'Sin teléfono'} · {c.correo || ''}</p>
                    </div>
                    <div className="flex gap-1.5">
                      <button onClick={() => abrirFormCliente(c)} className="p-2 rounded-full border border-black/10"><Pencil size={14} /></button>
                      <button onClick={() => eliminarCliente(c.id)} className="p-2 rounded-full text-rose-500"><Trash2 size={14} /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {tabCatalogo === 'proveedores' && (
              <div className="space-y-2.5">
                {catalogoProv.filter(p => (p.nombre || '').toLowerCase().includes(busquedaCatalogo.toLowerCase())).map(p => (
                  <div key={p.id} className={`rounded-2xl border p-4 flex items-center justify-between ${surface}`}>
                    <div>
                      <p className="text-sm font-semibold">{p.nombre}</p>
                      <p className={`text-xs ${muted}`}>{p.contacto || 'Sin contacto'} · {p.telefono || ''}</p>
                    </div>
                    <div className="flex gap-1.5">
                      <button onClick={() => abrirFormProv(p)} className="p-2 rounded-full border border-black/10"><Pencil size={14} /></button>
                      <button onClick={() => eliminarCatProv(p.id)} className="p-2 rounded-full text-rose-500"><Trash2 size={14} /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {tabCatalogo === 'productos' && (
              <div className="space-y-2.5">
                {productos.filter(p => (p.nombre || '').toLowerCase().includes(busquedaCatalogo.toLowerCase())).map(p => (
                  <div key={p.id} className={`rounded-2xl border p-4 flex items-center justify-between ${surface}`}>
                    <div>
                      <p className="text-sm font-semibold">{p.nombre}</p>
                      <p className={`text-xs tabular-nums ${muted}`}>{p.sku || 'Sin SKU'} · Base: ${Number(p.precio_base || 0).toFixed(2)}</p>
                    </div>
                    <div className="flex gap-1.5">
                      <button onClick={() => abrirFormProducto(p)} className="p-2 rounded-full border border-black/10"><Pencil size={14} /></button>
                      <button onClick={() => eliminarProducto(p.id)} className="p-2 rounded-full text-rose-500"><Trash2 size={14} /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {vista === 'cuenta' && cuentaActiva && (
          <section className="space-y-4">
            <div className={`rounded-3xl border p-5 ${surface}`}>
              <p className={`text-xs ${muted}`}>{bancosPorId[cuentaActiva.banco_id]?.nombre || 'Cuenta'} · {mascararCuenta(cuentaActiva.numero_cuenta)}</p>
              <p className="text-3xl font-bold tabular-nums mt-1">${Number(saldosPorCuenta[cuentaActiva.id] ?? 0).toFixed(2)}</p>
            </div>
            <div className="space-y-2.5">
              {movimientosCuenta.map(m => {
                const esIngreso = m.tipo === 'ingreso';
                const esGasto = m.tipo === 'gasto';
                const montoCls = esIngreso
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : esGasto
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-[#4260E6]';
                return (
                  <div key={m.id} className={`rounded-2xl border p-3.5 flex justify-between items-center ${surface}`}>
                    <div>
                      <p className="text-sm font-semibold">{m.categoria}</p>
                      <p className={`text-xs ${muted}`}>{m.descripcion || m.tipo} · {m.fecha}</p>
                    </div>
                    <p className={`text-sm font-bold tabular-nums ${montoCls}`}>
                      {esIngreso ? '+' : esGasto ? '-' : ''}${Number(m.monto).toFixed(2)}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {vista === 'movimientos' && (
          <section className="space-y-3.5">
            <div className="flex items-center gap-2.5 relative">
              <div className={`flex-1 flex items-center gap-2.5 rounded-full border px-4 py-3 ${surface}`}>
                <Search size={17} className={muted} />
                <input
                  value={busqueda}
                  onChange={e => setBusqueda(e.target.value)}
                  placeholder="Buscar movimiento..."
                  className="bg-transparent text-sm w-full outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => setFiltroTipoOpen(o => !o)}
                className={`rounded-full border px-4 py-3 flex items-center gap-2 text-sm font-medium shrink-0 transition ${surface}`}
              >
                <SlidersHorizontal size={15} />
                <span>
                  {filtroTipo === 'todos'
                    ? 'todos'
                    : filtroTipo === 'ingreso'
                      ? 'ingresos'
                      : filtroTipo === 'gasto'
                        ? 'gastos'
                        : 'transf.'}
                </span>
              </button>

              {filtroTipoOpen && (
                <div
                  className={`absolute right-0 top-14 w-44 rounded-2xl border shadow-xl z-40 overflow-hidden divide-y ${surface} ${dark ? 'divide-white/5' : 'divide-black/5'
                    }`}
                >
                  {[
                    { id: 'todos', label: 'Todos' },
                    { id: 'ingreso', label: 'Ingresos' },
                    { id: 'gasto', label: 'Gastos' },
                    { id: 'transferencia', label: 'Transferencias' },
                  ].map(op => (
                    <button
                      key={op.id}
                      type="button"
                      onClick={() => {
                        setFiltroTipo(op.id);
                        setFiltroTipoOpen(false);
                      }}
                      className={`w-full px-4 py-2.5 text-left text-xs font-medium ${filtroTipo === op.id ? 'text-[#4260E6] font-bold' : ''
                        }`}
                    >
                      {op.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className={`rounded-full border px-3 py-2.5 flex items-center justify-between ${surface}`}>
              <button
                type="button"
                onClick={() => setFiltroMes(prev => moverMes(prev, -1))}
                className="w-9 h-9 rounded-full flex items-center justify-center active:opacity-50"
              >
                <ChevronLeft size={19} />
              </button>
              <button
                type="button"
                onClick={() => setFiltroMes(prev => (prev === 'todos' ? mesActual : 'todos'))}
                className="text-sm font-semibold"
              >
                {formatearMesLargo(filtroMes)}
              </button>
              <button
                type="button"
                onClick={() => setFiltroMes(prev => moverMes(prev, 1))}
                className="w-9 h-9 rounded-full flex items-center justify-center active:opacity-50"
              >
                <ChevronRight size={19} />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className={`rounded-2xl border p-3 ${surface}`}>
                <p className={`text-[10px] uppercase tracking-wider ${muted}`}>Ingresos</p>
                <p className="text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
                  +${resumenMovimientos.ingresos.toFixed(2)}
                </p>
              </div>
              <div className={`rounded-2xl border p-3 ${surface}`}>
                <p className={`text-[10px] uppercase tracking-wider ${muted}`}>Egresos</p>
                <p className="text-sm font-bold tabular-nums text-rose-600 dark:text-rose-400 mt-0.5">
                  -${resumenMovimientos.egresos.toFixed(2)}
                </p>
              </div>
              <div className={`rounded-2xl border p-3 ${surface}`}>
                <p className={`text-[10px] uppercase tracking-wider ${muted}`}>Neto</p>
                <p
                  className={`text-sm font-bold tabular-nums mt-0.5 ${resumenMovimientos.neto >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                    }`}
                >
                  {resumenMovimientos.neto >= 0 ? '+' : '-'}${Math.abs(resumenMovimientos.neto).toFixed(2)}
                </p>
              </div>
            </div>

            {movimientosFiltrados.length === 0 ? (
              <div className={`rounded-2xl border p-6 text-center text-xs ${surface} ${muted}`}>
                No hay movimientos en {formatearMesLargo(filtroMes)}.
              </div>
            ) : (
              <div className="space-y-2.5">
                {movimientosFiltrados.map(m => {
                  const esIngreso = m.tipo === 'ingreso';
                  const esGasto = m.tipo === 'gasto';

                  const iconWrap = esIngreso
                    ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                    : esGasto
                      ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                      : 'bg-[#4260E6]/12 text-[#4260E6]';

                  const montoCls = esIngreso
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : esGasto
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-[#4260E6]';

                  const signo = esIngreso ? '+' : esGasto ? '-' : '';

                  return (
                    <div key={m.id} className={`rounded-2xl border p-3.5 flex items-center justify-between gap-3 ${surface}`}>
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${iconWrap}`}>
                          {esIngreso ? (
                            <ArrowDownLeft size={19} />
                          ) : esGasto ? (
                            <ArrowUpRight size={19} />
                          ) : (
                            <ArrowLeftRight size={18} />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{m.categoria}</p>
                          <p className={`text-xs truncate ${muted}`}>
                            {m.descripcion || m.tipo} · {m.fecha}
                          </p>
                        </div>
                      </div>
                      <p className={`text-sm font-bold tabular-nums shrink-0 ${montoCls}`}>
                        {signo}${Number(m.monto).toFixed(2)}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {vista === 'proveedores' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <p className={`text-xs ${muted}`}>Pendiente: <strong className="tabular-nums">${pendientePorPagar.toFixed(2)}</strong></p>
              <button onClick={() => irA('nuevo_prov', 'proveedores')} className="bg-[#0D0D0D] text-white text-xs font-semibold px-3.5 py-2 rounded-full">+ Compra</button>
            </div>
            <div className="space-y-2.5">
              {comprasProv.map(pr => (
                <div key={pr.id} className={`rounded-2xl border p-4 flex items-center justify-between ${surface}`}>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-sm">{pr.proveedor}</p>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full ${pr.estado === 'pagado' ? 'bg-black/10 text-zinc-500' : 'bg-[#4260E6]/15 text-[#4260E6]'}`}>
                        {pr.estado}
                      </span>
                    </div>
                    <p className={`text-xs ${muted}`}>{pr.concepto} · {pr.fecha_limite || '-'}</p>
                    <p className="text-sm font-bold tabular-nums mt-1">${Number(pr.monto).toFixed(2)}</p>
                  </div>
                  {pr.estado === 'pendiente' && (
                    <button onClick={() => marcarCompraPagada(pr, cuentas[0]?.id)} className="bg-[#0D0D0D] text-white text-xs px-3 py-2 rounded-full">Pagar</button>
                  )}
                </div>
              ))}
            </div>
            <div className="space-y-2">
              <h2 className={`text-xs font-semibold uppercase tracking-wider ${muted}`}>Movimientos de proveedores</h2>
              {movimientosProveedores.map(m => (
                <div key={m.id} className={`rounded-2xl border p-3 flex justify-between text-xs ${surface}`}>
                  <span>{m.descripcion || m.categoria} · {m.fecha}</span>
                  <strong className="tabular-nums text-rose-600 dark:text-rose-400">-${Number(m.monto).toFixed(2)}</strong>
                </div>
              ))}
            </div>
          </section>
        )}

        {vista === 'pedidos' && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <p className={`text-xs ${muted}`}>Por cobrar: <strong className="tabular-nums">${pendientePorCobrar.toFixed(2)}</strong></p>
              <button onClick={() => irA('nuevo_pedido', 'pedidos')} className="bg-[#0D0D0D] text-white text-xs font-semibold px-3.5 py-2 rounded-full">+ Pedido</button>
            </div>
            {pedidos.map(p => {
              const restante = Math.max(0, Number(p.total) - Number(p.abonado));
              return (
                <div key={p.id} className={`rounded-2xl border p-4 space-y-2.5 ${surface}`}>
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="font-semibold text-sm">{p.cliente}</p>
                      <p className={`text-xs ${muted}`}>{(p.detalle || []).map(d => `${d.cant}x ${d.item}`).join(', ')}</p>
                    </div>
                    <span className="text-[10px] px-2.5 py-1 rounded-full bg-[#4260E6]/15 text-[#4260E6]">{p.estado}</span>
                  </div>
                  <div className="flex justify-between text-xs tabular-nums">
                    <span>Total: ${Number(p.total).toFixed(2)}</span>
                    <span>Abono: ${Number(p.abonado).toFixed(2)}</span>
                    <span>Falta: ${restante.toFixed(2)}</span>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => { setTicketPedido(p); irA('ticket', 'pedidos'); }} className={`text-xs px-3 py-1.5 rounded-full border ${surface}`}>Ticket</button>
                    {p.estado === 'pendiente' && (
                      <>
                        <button onClick={() => { setAbonoPedido(p); irA('abono', 'pedidos'); }} className="text-xs px-3 py-1.5 rounded-full border border-[#4260E6] text-[#4260E6]">+ Abono</button>
                        <button onClick={() => marcarPedidoPagado(p, cuentas[0]?.id)} className="text-xs px-3 py-1.5 rounded-full bg-[#0D0D0D] text-white">Pagado</button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </section>
        )}

        {vista === 'fijos' && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <p className={`text-xs ${muted}`}>Mes: {mesActual}</p>
              <button onClick={() => irA('nuevo_fijo', 'fijos')} className="bg-[#0D0D0D] text-white text-xs font-semibold px-3.5 py-2 rounded-full">+ Fijo</button>
            </div>
            {gastosFijos.map(g => {
              const IconSrv = SERVICIO_ICONOS[g.servicio] || Shield;
              const pagado = g.ultimo_mes_pagado === mesActual;
              return (
                <div key={g.id} className={`rounded-2xl border p-4 flex items-center justify-between ${surface}`}>
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center ${dark ? 'bg-white/10' : 'bg-[#F4F4F4]'}`}>
                      <IconSrv size={18} />
                    </div>
                    <div>
                      <p className="font-semibold text-sm">{g.nombre}</p>
                      <p className={`text-xs ${muted}`}>${Number(g.monto).toFixed(2)} · Día {g.dia_pago || '-'}</p>
                    </div>
                  </div>
                  {pagado ? (
                    <span className="text-xs font-semibold flex items-center gap-1 opacity-60"><CheckCircle2 size={14} /> Pagado</span>
                  ) : (
                    <button onClick={() => pagarFijo(g, cuentas[0]?.id)} className="bg-[#0D0D0D] text-white text-xs px-3 py-2 rounded-full">Pagar</button>
                  )}
                </div>
              );
            })}
          </section>
        )}
      </main>

      <nav
        className={`fixed bottom-0 inset-x-0 border-t px-2 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] z-30 ${dark ? 'bg-[#0D0D0D]/95 border-white/10' : 'bg-white/95 border-black/8'
          } backdrop-blur`}
      >
        <div className="max-w-md mx-auto grid grid-cols-5 items-center text-[11px]">
          <button onClick={() => setVista('inicio')} className={`flex flex-col items-center gap-1 ${vista === 'inicio' ? 'font-bold text-[#4260E6]' : muted}`}>
            <Home size={20} /> Inicio
          </button>
          <button onClick={() => setVista('movimientos')} className={`flex flex-col items-center gap-1 ${vista === 'movimientos' ? 'font-bold text-[#4260E6]' : muted}`}>
            <ArrowLeftRight size={20} /> Movim.
          </button>
          <div className="flex justify-center -mt-8">
            <button
              onClick={() => irA('registro', vista)}
              className="w-14 h-14 rounded-full bg-[#0D0D0D] text-white shadow-xl flex items-center justify-center active:scale-95 border-2 border-white/15"
            >
              <Plus size={26} />
            </button>
          </div>
          <button onClick={() => setVista('proveedores')} className={`flex flex-col items-center gap-1 ${vista === 'proveedores' ? 'font-bold text-[#4260E6]' : muted}`}>
            <Truck size={20} /> Prov.
          </button>
          <button onClick={() => setVista('pedidos')} className={`flex flex-col items-center gap-1 ${vista === 'pedidos' ? 'font-bold text-[#4260E6]' : muted}`}>
            <ShoppingBag size={20} /> Cobrar
          </button>
        </div>
      </nav>
    </div>
  );
}