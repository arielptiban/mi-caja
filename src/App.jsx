import React, { useState, useEffect, useRef, useMemo } from 'react';
import { supabase } from './lib/supabase';
import {
  Wallet, Plus, ArrowUpRight, ArrowDownLeft, CheckCircle2,
  Share2, Download, X, Building2, Calendar, Search,
  ShoppingBag, Truck, LayoutDashboard, Receipt, Trash2,
  ArrowLeftRight, ChevronLeft, ChevronRight, Sun, Moon, SlidersHorizontal
} from 'lucide-react';

export default function App() {
  const [tab, setTab] = useState('inicio');
  const [dark, setDark] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Filtro de mes y búsqueda en movimientos
  const [mesSeleccionado, setMesSeleccionado] = useState(() => new Date().toISOString().slice(0, 7));
  const [busqueda, setBusqueda] = useState('');
  const [filtroTipo, setFiltroTipo] = useState('todos'); // todos | ingreso | gasto

  const [cuentas, setCuentas] = useState([]);
  const [movimientos, setMovimientos] = useState([]);
  const [gastosFijos, setGastosFijos] = useState([]);
  const [pedidos, setPedidos] = useState([]);
  const [proveedores, setProveedores] = useState([]);

  // Modales
  const [modalMov, setModalMov] = useState(false);
  const [modalCuenta, setModalCuenta] = useState(false);
  const [modalFijo, setModalFijo] = useState(false);
  const [modalPedido, setModalPedido] = useState(false);
  const [modalProv, setModalProv] = useState(false);
  const [ticketPedido, setTicketPedido] = useState(null);
  const [abonoPedido, setAbonoPedido] = useState(null);

  // Formularios
  const [fCuenta, setFCuenta] = useState({ nombre: '', saldo_inicial: '' });
  const [fFijo, setFFijo] = useState({ nombre: '', monto: '', dia_pago: '', bolsillo: 'personal' });
  const [fMov, setFMov] = useState({
    tipo: 'gasto', bolsillo: 'personal', cuenta_id: '', categoria: '', descripcion: '', monto: ''
  });
  const [fPedido, setFPedido] = useState({
    cliente: '',
    abonado: '',
    items: [{ item: '', cant: 1, precio: '' }]
  });
  const [fProv, setFProv] = useState({
    proveedor: '', concepto: '', monto: '', fecha_limite: ''
  });
  const [montoAbono, setMontoAbono] = useState('');

  const canvasRef = useRef(null);
  const mesActual = new Date().toISOString().slice(0, 7);

  useEffect(() => {
    cargarTodo();
  }, []);

  async function cargarTodo() {
    if (!supabase) {
      setErrorMsg('Faltan VITE_SUPABASE_URL o VITE_SUPABASE_ANON_KEY en el archivo .env o en Netlify.');
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setErrorMsg('');
      const [c, m, g, p, pr] = await Promise.all([
        supabase.from('cuentas').select('*').order('created_at', { ascending: true }),
        supabase.from('movimientos').select('*').order('fecha', { ascending: false }).order('created_at', { ascending: false }),
        supabase.from('gastos_fijos').select('*').order('dia_pago', { ascending: true }),
        supabase.from('pedidos').select('*').order('created_at', { ascending: false }),
        supabase.from('proveedores').select('*').order('fecha_limite', { ascending: true }),
      ]);

      if (c.error) throw c.error;
      if (m.error) throw m.error;
      if (g.error) throw g.error;
      if (p.error) throw p.error;
      if (pr.error) throw pr.error;

      if (c.data) {
        setCuentas(c.data);
        if (c.data.length > 0 && !fMov.cuenta_id) {
          setFMov((prev) => ({ ...prev, cuenta_id: c.data[0].id }));
        }
      }
      if (m.data) setMovimientos(m.data);
      if (g.data) setGastosFijos(g.data);
      if (p.data) setPedidos(p.data);
      if (pr.data) setProveedores(pr.data);
    } catch (err) {
      setErrorMsg(err.message || 'Error conectando con Supabase');
    } finally {
      setLoading(false);
    }
  }

  // --- CÁLCULOS ---
  const saldoInicialTotal = cuentas.reduce((acc, c) => acc + Number(c.saldo_inicial || 0), 0);

  const ingresosPersonal = movimientos.filter(m => m.bolsillo === 'personal' && m.tipo === 'ingreso').reduce((a, b) => a + Number(b.monto), 0);
  const gastosPersonal = movimientos.filter(m => m.bolsillo === 'personal' && m.tipo === 'gasto').reduce((a, b) => a + Number(b.monto), 0);
  const saldoPersonal = ingresosPersonal - gastosPersonal;

  const ingresosCalzado = movimientos.filter(m => m.bolsillo === 'calzado' && m.tipo === 'ingreso').reduce((a, b) => a + Number(b.monto), 0);
  const gastosCalzado = movimientos.filter(m => m.bolsillo === 'calzado' && m.tipo === 'gasto').reduce((a, b) => a + Number(b.monto), 0);
  const saldoCalzado = ingresosCalzado - gastosCalzado;

  const saldoTotal = saldoInicialTotal + saldoPersonal + saldoCalzado;

  const totalIngresosMes = movimientos
    .filter(m => (m.fecha || '').startsWith(mesSeleccionado) && m.tipo === 'ingreso')
    .reduce((a, b) => a + Number(b.monto), 0);
  const totalEgresosMes = movimientos
    .filter(m => (m.fecha || '').startsWith(mesSeleccionado) && m.tipo === 'gasto')
    .reduce((a, b) => a + Number(b.monto), 0);

  const pendientePorCobrar = pedidos
    .filter(p => p.estado === 'pendiente')
    .reduce((acc, p) => acc + Math.max(0, Number(p.total) - Number(p.abonado)), 0);

  const pendientePorPagar = proveedores
    .filter(pr => pr.estado === 'pendiente')
    .reduce((acc, pr) => acc + Number(pr.monto || 0), 0);

  const totalNuevoPedido = fPedido.items.reduce(
    (acc, it) => acc + (Number(it.cant || 0) * Number(it.precio || 0)),
    0
  );

  const movimientosFiltrados = useMemo(() => {
    return movimientos.filter((m) => {
      const matchMes = tab !== 'movimientos' || (m.fecha || '').startsWith(mesSeleccionado);
      const matchTipo = filtroTipo === 'todos' || m.tipo === filtroTipo;
      const q = busqueda.trim().toLowerCase();
      const matchQ = !q ||
        (m.categoria || '').toLowerCase().includes(q) ||
        (m.descripcion || '').toLowerCase().includes(q) ||
        (m.bolsillo || '').toLowerCase().includes(q);
      return matchMes && matchTipo && matchQ;
    });
  }, [movimientos, tab, mesSeleccionado, filtroTipo, busqueda]);

  function cambiarMes(delta) {
    const [y, m] = mesSeleccionado.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    setMesSeleccionado(d.toISOString().slice(0, 7));
  }

  function nombreMes(ym) {
    const [y, m] = ym.split('-').map(Number);
    const label = new Date(y, m - 1, 1).toLocaleDateString('es-EC', { month: 'long' });
    return label.charAt(0).toUpperCase() + label.slice(1);
  }

  // --- MÚLTIPLES PRODUCTOS EN PEDIDO ---
  function agregarLineaProducto() {
    setFPedido((prev) => ({
      ...prev,
      items: [...prev.items, { item: '', cant: 1, precio: '' }]
    }));
  }

  function actualizarLineaProducto(index, campo, valor) {
    setFPedido((prev) => {
      const copia = [...prev.items];
      copia[index] = { ...copia[index], [campo]: valor };
      return { ...prev, items: copia };
    });
  }

  function eliminarLineaProducto(index) {
    setFPedido((prev) => {
      if (prev.items.length === 1) return prev;
      return { ...prev, items: prev.items.filter((_, i) => i !== index) };
    });
  }

  // --- ACCIONES SUPABASE ---
  async function guardarCuenta(e) {
    e.preventDefault();
    if (!fCuenta.nombre || !supabase) return;
    await supabase.from('cuentas').insert([{
      nombre: fCuenta.nombre,
      saldo_inicial: Number(fCuenta.saldo_inicial || 0)
    }]);
    setFCuenta({ nombre: '', saldo_inicial: '' });
    setModalCuenta(false);
    cargarTodo();
  }

  async function guardarFijo(e) {
    e.preventDefault();
    if (!fFijo.nombre || !fFijo.monto || !supabase) return;
    await supabase.from('gastos_fijos').insert([{
      nombre: fFijo.nombre,
      monto: Number(fFijo.monto),
      dia_pago: fFijo.dia_pago ? Number(fFijo.dia_pago) : null,
      bolsillo: fFijo.bolsillo
    }]);
    setFFijo({ nombre: '', monto: '', dia_pago: '', bolsillo: 'personal' });
    setModalFijo(false);
    cargarTodo();
  }

  async function pagarFijo(fijo) {
    if (!supabase) return;
    await supabase.from('movimientos').insert([{
      cuenta_id: cuentas[0]?.id || null,
      tipo: 'gasto',
      bolsillo: fijo.bolsillo,
      categoria: 'Gasto Fijo',
      descripcion: fijo.nombre,
      monto: Number(fijo.monto),
      fecha: new Date().toISOString().slice(0, 10)
    }]);
    await supabase.from('gastos_fijos').update({ ultimo_mes_pagado: mesActual }).eq('id', fijo.id);
    cargarTodo();
  }

  async function guardarMovimiento(e) {
    e.preventDefault();
    if (!fMov.monto || !fMov.categoria || !supabase) return;
    await supabase.from('movimientos').insert([{
      cuenta_id: fMov.cuenta_id || null,
      tipo: fMov.tipo,
      bolsillo: fMov.bolsillo,
      categoria: fMov.categoria,
      descripcion: fMov.descripcion,
      monto: Number(fMov.monto),
      fecha: new Date().toISOString().slice(0, 10)
    }]);
    setFMov({ ...fMov, categoria: '', descripcion: '', monto: '' });
    setModalMov(false);
    cargarTodo();
  }

  async function guardarPedido(e) {
    e.preventDefault();
    const detalleLimpio = fPedido.items
      .filter(it => it.item.trim() && Number(it.precio) > 0)
      .map(it => ({
        item: it.item.trim(),
        cant: Number(it.cant || 1),
        precio: Number(it.precio)
      }));

    if (!fPedido.cliente || detalleLimpio.length === 0 || !supabase) return;

    const total = detalleLimpio.reduce((acc, d) => acc + d.cant * d.precio, 0);
    const abonado = Number(fPedido.abonado || 0);

    await supabase.from('pedidos').insert([{
      cliente: fPedido.cliente,
      detalle: detalleLimpio,
      total,
      abonado,
      estado: 'pendiente',
      fecha: new Date().toISOString().slice(0, 10)
    }]);

    if (abonado > 0) {
      await supabase.from('movimientos').insert([{
        cuenta_id: cuentas[0]?.id || null,
        tipo: 'ingreso',
        bolsillo: 'calzado',
        categoria: 'Abono Pedido',
        descripcion: `${fPedido.cliente} (${detalleLimpio.length} prod.)`,
        monto: abonado,
        fecha: new Date().toISOString().slice(0, 10)
      }]);
    }

    setFPedido({ cliente: '', abonado: '', items: [{ item: '', cant: 1, precio: '' }] });
    setModalPedido(false);
    cargarTodo();
  }

  async function marcarPedidoPagado(p) {
    if (!supabase) return;
    const restante = Number(p.total) - Number(p.abonado);
    await supabase.from('pedidos').update({ abonado: p.total, estado: 'pagado' }).eq('id', p.id);
    if (restante > 0) {
      await supabase.from('movimientos').insert([{
        cuenta_id: cuentas[0]?.id || null,
        tipo: 'ingreso',
        bolsillo: 'calzado',
        categoria: 'Pago Pedido',
        descripcion: `Liquidación: ${p.cliente}`,
        monto: restante,
        fecha: new Date().toISOString().slice(0, 10)
      }]);
    }
    cargarTodo();
  }

  async function registrarAbono(e) {
    e.preventDefault();
    const abono = Number(montoAbono);
    if (!abono || !abonoPedido || !supabase) return;
    const nuevoAbonado = Number(abonoPedido.abonado) + abono;
    const nuevoEstado = nuevoAbonado >= Number(abonoPedido.total) ? 'pagado' : 'pendiente';
    await supabase.from('pedidos').update({ abonado: nuevoAbonado, estado: nuevoEstado }).eq('id', abonoPedido.id);
    await supabase.from('movimientos').insert([{
      cuenta_id: cuentas[0]?.id || null,
      tipo: 'ingreso',
      bolsillo: 'calzado',
      categoria: 'Abono Pedido',
      descripcion: `Abono: ${abonoPedido.cliente}`,
      monto: abono,
      fecha: new Date().toISOString().slice(0, 10)
    }]);
    setMontoAbono('');
    setAbonoPedido(null);
    cargarTodo();
  }

  async function guardarProveedor(e) {
    e.preventDefault();
    if (!fProv.proveedor || !fProv.monto || !supabase) return;
    await supabase.from('proveedores').insert([{
      proveedor: fProv.proveedor,
      concepto: fProv.concepto,
      monto: Number(fProv.monto),
      fecha_limite: fProv.fecha_limite || null,
      estado: 'pendiente'
    }]);
    setFProv({ proveedor: '', concepto: '', monto: '', fecha_limite: '' });
    setModalProv(false);
    cargarTodo();
  }

  async function marcarProveedorPagado(pr) {
    if (!supabase) return;
    await supabase.from('proveedores').update({ estado: 'pagado' }).eq('id', pr.id);
    await supabase.from('movimientos').insert([{
      cuenta_id: cuentas[0]?.id || null,
      tipo: 'gasto',
      bolsillo: 'calzado',
      categoria: 'Insumos / Proveedor',
      descripcion: `${pr.proveedor} - ${pr.concepto}`,
      monto: Number(pr.monto),
      fecha: new Date().toISOString().slice(0, 10)
    }]);
    cargarTodo();
  }

  // --- GENERADOR DE TICKET PNG ---
  useEffect(() => {
    if (!ticketPedido || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const p = ticketPedido;
    const items = p.detalle || [];
    const extraHeight = Math.max(0, (items.length - 2) * 38);

    canvas.width = 600;
    canvas.height = 680 + extraHeight;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#182414';
    ctx.fillRect(0, 0, canvas.width, 130);

    ctx.fillStyle = '#d9f99d';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText('NOTA DE VENTA', 40, 62);
    ctx.fillStyle = '#d4d4d8';
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText(`Fecha: ${p.fecha}`, 40, 96);

    ctx.fillStyle = p.estado === 'pagado' ? '#a3e635' : '#fbbf24';
    ctx.fillRect(420, 46, 140, 40);
    ctx.fillStyle = '#18181b';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText(p.estado === 'pagado' ? 'PAGADO' : 'PENDIENTE', 442, 72);

    ctx.fillStyle = '#71717a';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('CLIENTE', 40, 180);
    ctx.fillStyle = '#18181b';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(p.cliente, 40, 214);

    ctx.strokeStyle = '#e4e4e7';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(40, 245);
    ctx.lineTo(560, 245);
    ctx.stroke();

    let y = 310;
    items.forEach((d) => {
      ctx.fillStyle = '#18181b';
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillText(`${d.cant}x ${d.item} ($${Number(d.precio).toFixed(2)})`, 40, y);
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText(`$${(d.cant * d.precio).toFixed(2)}`, 480, y);
      y += 38;
    });

    const lineY = Math.max(430, y + 20);
    ctx.strokeStyle = '#e4e4e7';
    ctx.beginPath();
    ctx.moveTo(40, lineY);
    ctx.lineTo(560, lineY);
    ctx.stroke();

    ctx.fillStyle = '#52525b';
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillText('Total:', 40, lineY + 48);
    ctx.fillStyle = '#18181b';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(`$${Number(p.total).toFixed(2)}`, 460, lineY + 48);

    ctx.fillStyle = '#52525b';
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillText('Abonado:', 40, lineY + 92);
    ctx.fillStyle = '#16a34a';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(`$${Number(p.abonado).toFixed(2)}`, 460, lineY + 92);

    const saldo = Math.max(0, Number(p.total) - Number(p.abonado));
    ctx.fillStyle = '#18181b';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('Saldo:', 40, lineY + 148);
    ctx.fillStyle = saldo > 0 ? '#dc2626' : '#16a34a';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(`$${saldo.toFixed(2)}`, 450, lineY + 148);
  }, [ticketPedido]);

  async function compartirTicket() {
    if (!canvasRef.current) return;
    canvasRef.current.toBlob(async (blob) => {
      const file = new File([blob], `ticket-${ticketPedido.cliente.replace(/\s+/g, '-')}.png`, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `Nota de Venta - ${ticketPedido.cliente}`,
          text: `Hola ${ticketPedido.cliente}, aquí tienes el detalle de tu pedido.`
        });
      } else {
        descargarTicket();
      }
    }, 'image/png');
  }

  function descargarTicket() {
    const link = document.createElement('a');
    link.download = `ticket-${ticketPedido.cliente.replace(/\s+/g, '-')}.png`;
    link.href = canvasRef.current.toDataURL('image/png');
    link.click();
  }

  // Tokens visuales inspirados en Rial
  const surface = dark ? 'bg-zinc-900 border-zinc-800 text-zinc-100' : 'bg-white border-zinc-200/80 text-zinc-900 shadow-xs';
  const softSurface = dark ? 'bg-zinc-950 border-zinc-800 text-zinc-200' : 'bg-[#f4f6f2] border-zinc-200/70 text-zinc-800';
  const muted = dark ? 'text-zinc-400' : 'text-zinc-500';
  const circleBtn = dark
    ? 'w-12 h-12 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-200'
    : 'w-12 h-12 rounded-full bg-white border border-zinc-200/80 shadow-xs flex items-center justify-center text-zinc-800';

  if (loading) {
    return (
      <div className={`min-h-screen flex items-center justify-center ${dark ? 'bg-zinc-950 text-zinc-300' : 'bg-[#f5f7f3] text-zinc-600'}`}>
        <p className="animate-pulse text-sm font-medium">Cargando Mi Caja...</p>
      </div>
    );
  }

  return (
    <div className={`min-h-screen pb-32 font-sans ${dark ? 'bg-zinc-950 text-zinc-100' : 'bg-[#f5f7f3] text-zinc-900'}`}>
      {/* Header con degradado lima estilo Rial en Inicio */}
      <header className={
        tab === 'inicio'
          ? dark
            ? 'bg-gradient-to-b from-lime-950/70 via-zinc-950 to-zinc-950 px-4 pt-4 pb-6'
            : 'bg-gradient-to-b from-[#d9f0c2] via-[#eaf6dd] to-[#f5f7f3] px-4 pt-4 pb-6'
          : `sticky top-0 z-30 border-b px-4 py-3 ${dark ? 'bg-zinc-950/90 border-zinc-800' : 'bg-white/90 border-zinc-200/70'} backdrop-blur`
      }>
        <div className="max-w-lg mx-auto">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              {tab !== 'inicio' && (
                <button
                  onClick={() => setTab('inicio')}
                  className={`w-9 h-9 rounded-full flex items-center justify-center border ${dark ? 'bg-zinc-900 border-zinc-800' : 'bg-white border-zinc-200'}`}
                >
                  <ChevronLeft size={18} />
                </button>
              )}
              <div className="w-9 h-9 rounded-full bg-[#a8e05f] text-zinc-950 font-bold text-xs flex items-center justify-center">
                AT
              </div>
              <div>
                <h1 className="font-semibold text-base leading-tight">
                  {tab === 'inicio' && 'Mi Caja'}
                  {tab === 'movimientos' && 'Movimientos'}
                  {tab === 'pedidos' && 'Por cobrar / Pedidos'}
                  {tab === 'proveedores' && 'Por pagar / Insumos'}
                  {tab === 'fijos' && 'Gastos fijos'}
                </h1>
                {tab === 'inicio' && <p className={`text-[11px] ${muted}`}>Mi balance</p>}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setDark(d => !d)}
                className={`w-9 h-9 rounded-full flex items-center justify-center border ${dark ? 'bg-zinc-900 border-zinc-800 text-amber-300' : 'bg-white border-zinc-200 text-zinc-700'}`}
                title="Cambiar tema"
              >
                {dark ? <Sun size={16} /> : <Moon size={16} />}
              </button>
              <button
                onClick={() => setModalCuenta(true)}
                className={`text-xs px-3 py-2 rounded-full border flex items-center gap-1.5 font-medium ${dark ? 'bg-zinc-900 border-zinc-800 text-zinc-200' : 'bg-white border-zinc-200 text-zinc-800'}`}
              >
                <Building2 size={14} /> ({cuentas.length})
              </button>
            </div>
          </div>

          {tab === 'inicio' && (
            <div className="text-center mt-5">
              <p className="text-4xl font-bold tracking-tight tabular-nums">
                ${saldoTotal.toFixed(2)}
              </p>
              <p className={`text-xs mt-1 ${muted}`}>
                Personal: <strong className="text-emerald-600 dark:text-emerald-400 tabular-nums">${saldoPersonal.toFixed(2)}</strong>
                {' · '}
                Calzado: <strong className="text-sky-600 dark:text-sky-400 tabular-nums">${saldoCalzado.toFixed(2)}</strong>
              </p>
            </div>
          )}
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 space-y-5">
        {errorMsg && (
          <div className="bg-red-500/15 border border-red-500/40 text-red-500 text-xs rounded-2xl p-3">
            {errorMsg}
          </div>
        )}

        {tab === 'inicio' && (
          <>
            {/* Acciones rápidas circulares estilo Rial */}
            <section className="grid grid-cols-4 gap-2 text-center">
              {[
                { label: 'Movimientos', icon: ArrowLeftRight, action: () => setTab('movimientos') },
                { label: 'Cuentas', icon: Wallet, action: () => setModalCuenta(true) },
                { label: 'Fijos', icon: Calendar, action: () => setTab('fijos') },
                { label: 'Pedido', icon: Receipt, action: () => setModalPedido(true) },
              ].map(({ label, icon: Icon, action }) => (
                <button key={label} onClick={action} className="flex flex-col items-center gap-1.5">
                  <span className={circleBtn}><Icon size={19} /></span>
                  <span className={`text-[11px] font-medium ${muted}`}>{label}</span>
                </button>
              ))}
            </section>

            {/* Ingresos / Egresos del mes */}
            <section className="grid grid-cols-2 gap-3">
              <button onClick={() => { setFiltroTipo('ingreso'); setTab('movimientos'); }} className={`rounded-2xl border p-3.5 text-left ${surface}`}>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-medium">
                    <span className="w-5 h-5 rounded-full bg-emerald-500/15 text-emerald-600 flex items-center justify-center">
                      <ArrowDownLeft size={12} />
                    </span>
                    Ingresos
                  </span>
                  <ChevronRight size={15} className={muted} />
                </div>
                <p className="text-lg font-bold mt-2 tabular-nums">${totalIngresosMes.toFixed(2)}</p>
              </button>

              <button onClick={() => { setFiltroTipo('gasto'); setTab('movimientos'); }} className={`rounded-2xl border p-3.5 text-left ${surface}`}>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-medium">
                    <span className="w-5 h-5 rounded-full bg-red-500/15 text-red-600 flex items-center justify-center">
                      <ArrowUpRight size={12} />
                    </span>
                    Egresos
                  </span>
                  <ChevronRight size={15} className={muted} />
                </div>
                <p className="text-lg font-bold mt-2 tabular-nums">${totalEgresosMes.toFixed(2)}</p>
              </button>
            </section>

            {/* Pendiente por cobrar / Pendiente por pagar */}
            <section className="grid grid-cols-2 gap-3">
              <button onClick={() => setTab('pedidos')} className={`rounded-2xl border p-3.5 text-left ${surface}`}>
                <p className={`text-[11px] font-medium ${muted}`}>Pendiente de cobrar</p>
                <p className="text-lg font-bold text-amber-600 mt-1 tabular-nums">${pendientePorCobrar.toFixed(2)}</p>
                <p className={`text-[10px] mt-0.5 ${muted}`}>{pedidos.filter(p => p.estado === 'pendiente').length} pedidos</p>
              </button>
              <button onClick={() => setTab('proveedores')} className={`rounded-2xl border p-3.5 text-left ${surface}`}>
                <p className={`text-[11px] font-medium ${muted}`}>Pendiente de pagar</p>
                <p className="text-lg font-bold text-rose-600 mt-1 tabular-nums">${pendientePorPagar.toFixed(2)}</p>
                <p className={`text-[10px] mt-0.5 ${muted}`}>{proveedores.filter(pr => pr.estado === 'pendiente').length} proveedores</p>
              </button>
            </section>

            {/* Mis balances (cuentas) */}
            <section>
              <div className="flex items-center justify-between mb-2.5">
                <h2 className="text-sm font-semibold">Mis balances</h2>
                <button onClick={() => setModalCuenta(true)} className="text-xs font-medium text-[#5c9418]">+ Cuenta</button>
              </div>
              {cuentas.length === 0 ? (
                <button onClick={() => setModalCuenta(true)} className={`w-full rounded-2xl border border-dashed p-4 text-xs ${muted}`}>
                  + Agrega tu primera cuenta bancaria o efectivo
                </button>
              ) : (
                <div className="flex gap-2.5 overflow-x-auto pb-1">
                  {cuentas.map(c => (
                    <div key={c.id} className={`min-w-[155px] rounded-2xl border p-3.5 ${surface}`}>
                      <p className="text-xs font-semibold truncate">{c.nombre}</p>
                      <p className="text-base font-bold mt-1 tabular-nums">${Number(c.saldo_inicial).toFixed(2)}</p>
                      <p className={`text-[10px] ${muted}`}>Saldo inicial</p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Últimos movimientos */}
            <section>
              <div className="flex items-center justify-between mb-2.5">
                <h2 className="text-sm font-semibold">Historial reciente</h2>
                <button onClick={() => setTab('movimientos')} className="text-xs font-medium text-[#5c9418]">Ver todo</button>
              </div>
              <div className="space-y-2">
                {movimientos.slice(0, 6).map(m => (
                  <div key={m.id} className={`rounded-2xl border p-3.5 flex items-center justify-between ${surface}`}>
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${m.tipo === 'ingreso' ? 'bg-emerald-500/15 text-emerald-600' : 'bg-rose-500/15 text-rose-600'
                        }`}>
                        {m.tipo === 'ingreso' ? <ArrowDownLeft size={18} /> : <ArrowUpRight size={18} />}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{m.categoria}</p>
                        <p className={`text-xs truncate ${muted}`}>{m.descripcion || m.bolsillo} · {m.fecha}</p>
                      </div>
                    </div>
                    <p className={`text-sm font-bold tabular-nums ml-2 ${m.tipo === 'ingreso' ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {m.tipo === 'ingreso' ? '+' : '-'}${Number(m.monto).toFixed(2)}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}

        {tab === 'movimientos' && (
          <section className="pt-3 space-y-4">
            <div className="flex gap-2">
              <div className={`flex-1 flex items-center gap-2 rounded-full border px-3.5 py-2.5 ${surface}`}>
                <Search size={16} className={muted} />
                <input
                  value={busqueda}
                  onChange={e => setBusqueda(e.target.value)}
                  placeholder="Buscar movimiento..."
                  className="bg-transparent text-sm w-full outline-none"
                />
              </div>
              <button
                onClick={() => setFiltroTipo(t => t === 'todos' ? 'ingreso' : t === 'ingreso' ? 'gasto' : 'todos')}
                className={`px-3.5 rounded-full border text-xs font-medium flex items-center gap-1.5 ${surface}`}
              >
                <SlidersHorizontal size={14} /> {filtroTipo}
              </button>
            </div>

            <div className={`rounded-full border px-4 py-2.5 flex items-center justify-between ${surface}`}>
              <button onClick={() => cambiarMes(-1)} className="p-1"><ChevronLeft size={18} /></button>
              <span className="text-sm font-semibold">{nombreMes(mesSeleccionado)} {mesSeleccionado.slice(0, 4)}</span>
              <button onClick={() => cambiarMes(1)} className="p-1"><ChevronRight size={18} /></button>
            </div>

            <div className="space-y-2">
              {movimientosFiltrados.length === 0 ? (
                <div className={`rounded-2xl border p-6 text-center text-xs ${surface} ${muted}`}>
                  No hay movimientos en este mes con ese filtro.
                </div>
              ) : (
                movimientosFiltrados.map(m => (
                  <div key={m.id} className={`rounded-2xl border p-3.5 flex items-center justify-between ${surface}`}>
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${m.tipo === 'ingreso' ? 'bg-emerald-500/15 text-emerald-600' : 'bg-rose-500/15 text-rose-600'
                        }`}>
                        {m.tipo === 'ingreso' ? <ArrowDownLeft size={18} /> : <ArrowUpRight size={18} />}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{m.categoria}</p>
                        <p className={`text-xs truncate ${muted}`}>{m.descripcion || m.bolsillo} · {m.fecha}</p>
                      </div>
                    </div>
                    <p className={`text-sm font-bold tabular-nums ml-2 ${m.tipo === 'ingreso' ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {m.tipo === 'ingreso' ? '+' : '-'}${Number(m.monto).toFixed(2)}
                    </p>
                  </div>
                ))
              )}
            </div>
          </section>
        )}

        {tab === 'pedidos' && (
          <section className="pt-3 space-y-3">
            <div className="flex items-center justify-between">
              <p className={`text-xs font-medium ${muted}`}>Pendiente total: <strong className="text-amber-600">${pendientePorCobrar.toFixed(2)}</strong></p>
              <button onClick={() => setModalPedido(true)} className="bg-[#a8e05f] text-zinc-950 text-xs font-semibold px-3.5 py-2 rounded-full flex items-center gap-1">
                <Plus size={14} /> Nuevo pedido
              </button>
            </div>
            {pedidos.map(p => {
              const restante = Math.max(0, Number(p.total) - Number(p.abonado));
              return (
                <div key={p.id} className={`rounded-2xl border p-4 space-y-3 ${surface}`}>
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-semibold text-sm">{p.cliente}</p>
                      <p className={`text-xs ${muted}`}>{(p.detalle || []).map(d => `${d.cant}x ${d.item}`).join(', ')} · {p.fecha}</p>
                    </div>
                    <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-full ${p.estado === 'pagado' ? 'bg-emerald-500/15 text-emerald-600' : 'bg-amber-500/15 text-amber-600'
                      }`}>
                      {p.estado === 'pagado' ? 'Pagado' : 'Pendiente'}
                    </span>
                  </div>
                  <div className={`rounded-xl border p-2.5 flex justify-between text-xs tabular-nums ${softSurface}`}>
                    <span>Total: <strong>${Number(p.total).toFixed(2)}</strong></span>
                    <span className="text-emerald-600">Abono: <strong>${Number(p.abonado).toFixed(2)}</strong></span>
                    <span className="text-rose-600">Falta: <strong>${restante.toFixed(2)}</strong></span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => setTicketPedido(p)} className={`text-xs px-3 py-1.5 rounded-full border flex items-center gap-1 ${softSurface}`}>
                      <Receipt size={13} /> Ticket
                    </button>
                    {p.estado === 'pendiente' && (
                      <>
                        <button onClick={() => setAbonoPedido(p)} className="text-xs px-3 py-1.5 rounded-full bg-sky-500/15 text-sky-600 font-medium">
                          + Abono
                        </button>
                        <button onClick={() => marcarPedidoPagado(p)} className="text-xs px-3 py-1.5 rounded-full bg-[#a8e05f] text-zinc-950 font-semibold flex items-center gap-1">
                          <CheckCircle2 size={13} /> Marcar pagado
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </section>
        )}

        {tab === 'proveedores' && (
          <section className="pt-3 space-y-3">
            <div className="flex items-center justify-between">
              <p className={`text-xs font-medium ${muted}`}>Pendiente total: <strong className="text-rose-600">${pendientePorPagar.toFixed(2)}</strong></p>
              <button onClick={() => setModalProv(true)} className="bg-[#a8e05f] text-zinc-950 text-xs font-semibold px-3.5 py-2 rounded-full flex items-center gap-1">
                <Plus size={14} /> Compra
              </button>
            </div>
            {proveedores.map(pr => (
              <div key={pr.id} className={`rounded-2xl border p-4 flex items-center justify-between ${surface}`}>
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-sm">{pr.proveedor}</p>
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${pr.estado === 'pagado' ? 'bg-emerald-500/15 text-emerald-600' : 'bg-amber-500/15 text-amber-600'
                      }`}>
                      {pr.estado === 'pagado' ? 'Pagado' : 'Pendiente'}
                    </span>
                  </div>
                  <p className={`text-xs ${muted}`}>{pr.concepto} · Límite: {pr.fecha_limite || '-'}</p>
                  <p className="text-sm font-bold mt-1 tabular-nums">${Number(pr.monto).toFixed(2)}</p>
                </div>
                {pr.estado === 'pendiente' && (
                  <button onClick={() => marcarProveedorPagado(pr)} className="text-xs bg-[#a8e05f] text-zinc-950 font-semibold px-3.5 py-2 rounded-full">
                    Pagar
                  </button>
                )}
              </div>
            ))}
          </section>
        )}

        {tab === 'fijos' && (
          <section className="pt-3 space-y-3">
            <div className="flex items-center justify-between">
              <p className={`text-xs font-medium ${muted}`}>Mes: {mesActual}</p>
              <button onClick={() => setModalFijo(true)} className="bg-[#a8e05f] text-zinc-950 text-xs font-semibold px-3.5 py-2 rounded-full flex items-center gap-1">
                <Plus size={14} /> Nuevo
              </button>
            </div>
            {gastosFijos.map(g => {
              const pagado = g.ultimo_mes_pagado === mesActual;
              return (
                <div key={g.id} className={`rounded-2xl border p-4 flex items-center justify-between ${surface}`}>
                  <div>
                    <p className="font-semibold text-sm">{g.nombre}</p>
                    <p className={`text-xs ${muted}`}>${Number(g.monto).toFixed(2)} · Día {g.dia_pago || '-'} · {g.bolsillo}</p>
                  </div>
                  {pagado ? (
                    <span className="text-xs bg-emerald-500/15 text-emerald-600 px-3 py-1.5 rounded-full font-semibold">Pagado</span>
                  ) : (
                    <button onClick={() => pagarFijo(g)} className="text-xs bg-[#a8e05f] text-zinc-950 font-semibold px-3.5 py-2 rounded-full">
                      Marcar pagado
                    </button>
                  )}
                </div>
              );
            })}
          </section>
        )}
      </main>

      {/* FAB lima */}
      <button
        onClick={() => setModalMov(true)}
        className="fixed bottom-24 right-5 w-14 h-14 rounded-full bg-[#a8e05f] text-zinc-950 shadow-lg flex items-center justify-center z-40 active:scale-95 transition"
      >
        <Plus size={26} />
      </button>

      {/* Dock inferior estilo Rial */}
      <nav className="fixed bottom-4 inset-x-0 px-4 z-30">
        <div className={`max-w-md mx-auto rounded-full border px-2 py-1.5 flex items-center justify-around shadow-lg backdrop-blur ${dark ? 'bg-zinc-900/95 border-zinc-800' : 'bg-white/95 border-zinc-200/80'
          }`}>
          {[
            { id: 'inicio', label: 'Inicio', icon: LayoutDashboard },
            { id: 'movimientos', label: 'Movimientos', icon: ArrowLeftRight },
            { id: 'pedidos', label: 'Cobrar', icon: ShoppingBag },
            { id: 'proveedores', label: 'Pagar', icon: Truck },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex flex-col items-center gap-0.5 px-3.5 py-1.5 rounded-full text-[11px] font-medium transition ${tab === id
                  ? dark ? 'bg-lime-500/20 text-lime-300' : 'bg-[#e6f5d5] text-[#3c680b]'
                  : muted
                }`}
            >
              <Icon size={18} />
              {label}
            </button>
          ))}
        </div>
      </nav>

      {/* MODALES */}
      {modalCuenta && (
        <Modal title="Nueva Cuenta" dark={dark} onClose={() => setModalCuenta(false)}>
          <form onSubmit={guardarCuenta} className="space-y-3">
            <input required placeholder="Nombre (ej: Produbanco)" value={fCuenta.nombre}
              onChange={e => setFCuenta({ ...fCuenta, nombre: e.target.value })}
              className={`w-full rounded-xl border px-3 py-2.5 text-sm ${softSurface}`} />
            <input type="number" step="0.01" placeholder="Saldo inicial ($)" value={fCuenta.saldo_inicial}
              onChange={e => setFCuenta({ ...fCuenta, saldo_inicial: e.target.value })}
              className={`w-full rounded-xl border px-3 py-2.5 text-sm ${softSurface}`} />
            <button type="submit" className="w-full bg-[#a8e05f] text-zinc-950 font-semibold py-2.5 rounded-xl text-sm">Guardar</button>
          </form>
        </Modal>
      )}

      {modalFijo && (
        <Modal title="Nuevo Gasto Fijo" dark={dark} onClose={() => setModalFijo(false)}>
          <form onSubmit={guardarFijo} className="space-y-3">
            <input required placeholder="Nombre (ej: Internet)" value={fFijo.nombre}
              onChange={e => setFFijo({ ...fFijo, nombre: e.target.value })}
              className={`w-full rounded-xl border px-3 py-2.5 text-sm ${softSurface}`} />
            <input required type="number" step="0.01" placeholder="Monto ($)" value={fFijo.monto}
              onChange={e => setFFijo({ ...fFijo, monto: e.target.value })}
              className={`w-full rounded-xl border px-3 py-2.5 text-sm ${softSurface}`} />
            <input type="number" min="1" max="31" placeholder="Día de pago" value={fFijo.dia_pago}
              onChange={e => setFFijo({ ...fFijo, dia_pago: e.target.value })}
              className={`w-full rounded-xl border px-3 py-2.5 text-sm ${softSurface}`} />
            <select value={fFijo.bolsillo} onChange={e => setFFijo({ ...fFijo, bolsillo: e.target.value })}
              className={`w-full rounded-xl border px-3 py-2.5 text-sm ${softSurface}`}>
              <option value="personal">Personal / Freelance</option>
              <option value="calzado">Calzado (Taller)</option>
            </select>
            <button type="submit" className="w-full bg-[#a8e05f] text-zinc-950 font-semibold py-2.5 rounded-xl text-sm">Guardar</button>
          </form>
        </Modal>
      )}

      {modalMov && (
        <Modal title="Nuevo Movimiento" dark={dark} onClose={() => setModalMov(false)}>
          <form onSubmit={guardarMovimiento} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setFMov({ ...fMov, tipo: 'gasto' })}
                className={`py-2 rounded-xl text-sm font-semibold border ${fMov.tipo === 'gasto' ? 'bg-rose-500/15 border-rose-500 text-rose-600' : softSurface}`}>
                Egreso
              </button>
              <button type="button" onClick={() => setFMov({ ...fMov, tipo: 'ingreso' })}
                className={`py-2 rounded-xl text-sm font-semibold border ${fMov.tipo === 'ingreso' ? 'bg-emerald-500/15 border-emerald-500 text-emerald-600' : softSurface}`}>
                Ingreso
              </button>
            </div>
            <select value={fMov.bolsillo} onChange={e => setFMov({ ...fMov, bolsillo: e.target.value })}
              className={`w-full rounded-xl border px-3 py-2.5 text-sm ${softSurface}`}>
              <option value="personal">Personal / Freelance</option>
              <option value="calzado">Calzado (Taller)</option>
            </select>
            <input required placeholder="Categoría" value={fMov.categoria}
              onChange={e => setFMov({ ...fMov, categoria: e.target.value })}
              className={`w-full rounded-xl border px-3 py-2.5 text-sm ${softSurface}`} />
            <input placeholder="Descripción (opcional)" value={fMov.descripcion}
              onChange={e => setFMov({ ...fMov, descripcion: e.target.value })}
              className={`w-full rounded-xl border px-3 py-2.5 text-sm ${softSurface}`} />
            <input required type="number" step="0.01" placeholder="Monto ($)" value={fMov.monto}
              onChange={e => setFMov({ ...fMov, monto: e.target.value })}
              className={`w-full rounded-xl border px-3 py-2.5 text-sm ${softSurface}`} />
            <button type="submit" className="w-full bg-[#a8e05f] text-zinc-950 font-semibold py-2.5 rounded-xl text-sm">Guardar</button>
          </form>
        </Modal>
      )}

      {modalPedido && (
        <Modal title="Nuevo Pedido (Pendiente)" dark={dark} onClose={() => setModalPedido(false)}>
          <form onSubmit={guardarPedido} className="space-y-3 max-h-[75vh] overflow-y-auto pr-1">
            <input required placeholder="Cliente" value={fPedido.cliente}
              onChange={e => setFPedido({ ...fPedido, cliente: e.target.value })}
              className={`w-full rounded-xl border px-3 py-2.5 text-sm ${softSurface}`} />

            <div className="flex items-center justify-between">
              <span className={`text-xs font-medium ${muted}`}>Productos</span>
              <button type="button" onClick={agregarLineaProducto} className="text-xs font-semibold text-[#5c9418] flex items-center gap-1">
                <Plus size={13} /> Agregar producto
              </button>
            </div>

            {fPedido.items.map((it, idx) => (
              <div key={idx} className={`rounded-xl border p-2.5 space-y-2 ${softSurface}`}>
                <div className="flex gap-2">
                  <input required placeholder={`Producto #${idx + 1}`} value={it.item}
                    onChange={e => actualizarLineaProducto(idx, 'item', e.target.value)}
                    className={`flex-1 rounded-lg border px-2.5 py-2 text-xs ${surface}`} />
                  {fPedido.items.length > 1 && (
                    <button type="button" onClick={() => eliminarLineaProducto(idx)} className="text-rose-500 p-1">
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input required type="number" min="1" placeholder="Cant." value={it.cant}
                    onChange={e => actualizarLineaProducto(idx, 'cant', e.target.value)}
                    className={`rounded-lg border px-2.5 py-2 text-xs ${surface}`} />
                  <input required type="number" step="0.01" placeholder="Precio unit. ($)" value={it.precio}
                    onChange={e => actualizarLineaProducto(idx, 'precio', e.target.value)}
                    className={`rounded-lg border px-2.5 py-2 text-xs ${surface}`} />
                </div>
              </div>
            ))}

            <div className={`rounded-xl border px-3 py-2 flex justify-between text-xs ${softSurface}`}>
              <span className={muted}>Total:</span>
              <strong className="tabular-nums text-sm">${totalNuevoPedido.toFixed(2)}</strong>
            </div>

            <input type="number" step="0.01" placeholder="Abono inicial ($ opcional)" value={fPedido.abonado}
              onChange={e => setFPedido({ ...fPedido, abonado: e.target.value })}
              className={`w-full rounded-xl border px-3 py-2.5 text-sm ${softSurface}`} />

            <button type="submit" className="w-full bg-[#a8e05f] text-zinc-950 font-semibold py-2.5 rounded-xl text-sm">Guardar Pedido</button>
          </form>
        </Modal>
      )}

      {abonoPedido && (
        <Modal title={`Abono - ${abonoPedido.cliente}`} dark={dark} onClose={() => setAbonoPedido(null)}>
          <form onSubmit={registrarAbono} className="space-y-3">
            <input required type="number" step="0.01" placeholder="Monto ($)" value={montoAbono}
              onChange={e => setMontoAbono(e.target.value)}
              className={`w-full rounded-xl border px-3 py-2.5 text-sm ${softSurface}`} />
            <button type="submit" className="w-full bg-[#a8e05f] text-zinc-950 font-semibold py-2.5 rounded-xl text-sm">Guardar Abono</button>
          </form>
        </Modal>
      )}

      {modalProv && (
        <Modal title="Compra a Proveedor" dark={dark} onClose={() => setModalProv(false)}>
          <form onSubmit={guardarProveedor} className="space-y-3">
            <input required placeholder="Proveedor" value={fProv.proveedor}
              onChange={e => setFProv({ ...fProv, proveedor: e.target.value })}
              className={`w-full rounded-xl border px-3 py-2.5 text-sm ${softSurface}`} />
            <input required placeholder="Concepto" value={fProv.concepto}
              onChange={e => setFProv({ ...fProv, concepto: e.target.value })}
              className={`w-full rounded-xl border px-3 py-2.5 text-sm ${softSurface}`} />
            <input required type="number" step="0.01" placeholder="Monto ($)" value={fProv.monto}
              onChange={e => setFProv({ ...fProv, monto: e.target.value })}
              className={`w-full rounded-xl border px-3 py-2.5 text-sm ${softSurface}`} />
            <input type="date" value={fProv.fecha_limite}
              onChange={e => setFProv({ ...fProv, fecha_limite: e.target.value })}
              className={`w-full rounded-xl border px-3 py-2.5 text-sm ${softSurface}`} />
            <button type="submit" className="w-full bg-[#a8e05f] text-zinc-950 font-semibold py-2.5 rounded-xl text-sm">Guardar</button>
          </form>
        </Modal>
      )}

      {ticketPedido && (
        <Modal title="Ticket / Nota de Venta" dark={dark} onClose={() => setTicketPedido(null)}>
          <div className="space-y-3">
            <canvas ref={canvasRef} className="w-full rounded-xl border border-zinc-200" />
            <div className="grid grid-cols-2 gap-2">
              <button onClick={compartirTicket} className="bg-[#a8e05f] text-zinc-950 font-semibold py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5">
                <Share2 size={15} /> WhatsApp
              </button>
              <button onClick={descargarTicket} className={`py-2.5 rounded-xl text-xs font-medium border flex items-center justify-center gap-1.5 ${softSurface}`}>
                <Download size={15} /> PNG
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Modal({ title, onClose, children, dark }) {
  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-4">
      <div className={`w-full max-w-md rounded-3xl border p-5 space-y-4 ${dark ? 'bg-zinc-900 border-zinc-800 text-zinc-100' : 'bg-white border-zinc-200 text-zinc-900'}`}>
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-base">{title}</h3>
          <button onClick={onClose} className="text-zinc-400 hover:text-zinc-600"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}