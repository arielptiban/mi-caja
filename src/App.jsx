import React, { useState, useEffect, useRef } from 'react';
import { supabase } from './lib/supabase';
import {
  Wallet, Plus, ArrowUpRight, ArrowDownLeft, CheckCircle2,
  Share2, Download, X, Building2, Calendar,
  ShoppingBag, Truck, LayoutDashboard, Receipt, Trash2
} from 'lucide-react';

export default function App() {
  const [tab, setTab] = useState('inicio');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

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

  // --- CÁLCULOS DE SALDOS Y PENDIENTES ---
  const saldoInicialTotal = cuentas.reduce((acc, c) => acc + Number(c.saldo_inicial || 0), 0);

  const totalIngresosPersonal = movimientos.filter(m => m.bolsillo === 'personal' && m.tipo === 'ingreso').reduce((a, b) => a + Number(b.monto), 0);
  const totalGastosPersonal = movimientos.filter(m => m.bolsillo === 'personal' && m.tipo === 'gasto').reduce((a, b) => a + Number(b.monto), 0);
  const saldoPersonal = totalIngresosPersonal - totalGastosPersonal;

  const totalIngresosCalzado = movimientos.filter(m => m.bolsillo === 'calzado' && m.tipo === 'ingreso').reduce((a, b) => a + Number(b.monto), 0);
  const totalGastosCalzado = movimientos.filter(m => m.bolsillo === 'calzado' && m.tipo === 'gasto').reduce((a, b) => a + Number(b.monto), 0);
  const saldoCalzado = totalIngresosCalzado - totalGastosCalzado;

  const saldoTotal = saldoInicialTotal + saldoPersonal + saldoCalzado;

  const pendientePorCobrar = pedidos
    .filter(p => p.estado === 'pendiente')
    .reduce((acc, p) => acc + Math.max(0, Number(p.total) - Number(p.abonado)), 0);

  const pendientePorPagar = proveedores
    .filter(pr => pr.estado === 'pendiente')
    .reduce((acc, pr) => acc + Number(pr.monto || 0), 0);

  // Total en tiempo real del modal de nuevo pedido
  const totalNuevoPedido = fPedido.items.reduce(
    (acc, it) => acc + (Number(it.cant || 0) * Number(it.precio || 0)),
    0
  );

  // --- MANEJO DE MÚLTIPLES PRODUCTOS EN PEDIDO ---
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

  // --- ACCIONES ---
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

    // Siempre se crea con estado "pendiente"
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

  // --- GENERADOR DE TICKET EN IMAGEN PNG ---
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

    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, canvas.width, 130);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText('NOTA DE VENTA', 40, 62);
    ctx.fillStyle = '#a1a1aa';
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText(`Fecha: ${p.fecha}`, 40, 96);

    ctx.fillStyle = p.estado === 'pagado' ? '#10b981' : '#f59e0b';
    ctx.fillRect(420, 46, 140, 40);
    ctx.fillStyle = '#09090b';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText(p.estado === 'pagado' ? 'PAGADO' : 'PENDIENTE', 442, 72);

    ctx.fillStyle = '#71717a';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('CLIENTE', 40, 180);
    ctx.fillStyle = '#09090b';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(p.cliente, 40, 214);

    ctx.strokeStyle = '#e4e4e7';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(40, 245);
    ctx.lineTo(560, 245);
    ctx.stroke();

    ctx.fillStyle = '#71717a';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText('DESCRIPCIÓN', 40, 285);
    ctx.fillText('TOTAL', 490, 285);

    let y = 330;
    items.forEach((d) => {
      ctx.fillStyle = '#09090b';
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillText(`${d.cant}x ${d.item} ($${Number(d.precio).toFixed(2)} c/u)`, 40, y);
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText(`$${(d.cant * d.precio).toFixed(2)}`, 480, y);
      y += 38;
    });

    const lineY = Math.max(440, y + 20);
    ctx.strokeStyle = '#e4e4e7';
    ctx.beginPath();
    ctx.moveTo(40, lineY);
    ctx.lineTo(560, lineY);
    ctx.stroke();

    ctx.fillStyle = '#52525b';
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillText('Total del pedido:', 40, lineY + 50);
    ctx.fillStyle = '#09090b';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(`$${Number(p.total).toFixed(2)}`, 460, lineY + 50);

    ctx.fillStyle = '#52525b';
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillText('Abonado:', 40, lineY + 95);
    ctx.fillStyle = '#10b981';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(`$${Number(p.abonado).toFixed(2)}`, 460, lineY + 95);

    const saldo = Math.max(0, Number(p.total) - Number(p.abonado));
    ctx.fillStyle = '#09090b';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('Saldo por pagar:', 40, lineY + 155);
    ctx.fillStyle = saldo > 0 ? '#ef4444' : '#10b981';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(`$${saldo.toFixed(2)}`, 450, lineY + 155);

    ctx.fillStyle = '#a1a1aa';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('¡Gracias por tu compra!', 215, lineY + 210);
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

  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center">
        <p className="text-zinc-400 animate-pulse">Cargando Mi Caja...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 pb-36 font-sans">
      <header className="sticky top-0 z-30 bg-zinc-950/90 backdrop-blur border-b border-zinc-800 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
            <Wallet size={18} />
          </div>
          <h1 className="font-semibold tracking-tight text-lg text-zinc-100">Mi Caja</h1>
        </div>
        <button
          onClick={() => setModalCuenta(true)}
          className="text-xs bg-zinc-900 border border-zinc-800 hover:border-zinc-700 px-3 py-1.5 rounded-full flex items-center gap-1.5 text-zinc-200"
        >
          <Building2 size={14} /> Cuentas ({cuentas.length})
        </button>
      </header>

      <main className="max-w-lg mx-auto px-4 pt-5 space-y-5">
        {errorMsg && (
          <div className="bg-red-500/15 border border-red-500/40 text-red-300 text-xs rounded-xl p-3">
            {errorMsg}
          </div>
        )}

        {tab === 'inicio' && (
          <>
            {/* Saldo total + Bolsillos */}
            <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
              <p className="text-xs text-zinc-400 uppercase tracking-wider">Saldo Total Real</p>
              <p className="text-4xl font-bold tracking-tight text-zinc-100 mt-1">${saldoTotal.toFixed(2)}</p>
              <div className="grid grid-cols-2 gap-3 mt-4">
                <div className="bg-zinc-950/70 border border-zinc-800 rounded-xl p-3">
                  <p className="text-[11px] text-zinc-400">Personal / Freelance</p>
                  <p className={`text-lg font-semibold mt-0.5 ${saldoPersonal >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                    ${saldoPersonal.toFixed(2)}
                  </p>
                </div>
                <div className="bg-zinc-950/70 border border-zinc-800 rounded-xl p-3">
                  <p className="text-[11px] text-zinc-400">Calzado (Taller)</p>
                  <p className={`text-lg font-semibold mt-0.5 ${saldoCalzado >= 0 ? 'text-sky-400' : 'text-red-400'}`}>
                    ${saldoCalzado.toFixed(2)}
                  </p>
                </div>
              </div>
            </section>

            {/* Cards Pendiente por cobrar / Pendiente por pagar */}
            <section className="grid grid-cols-2 gap-3">
              <button
                onClick={() => setTab('pedidos')}
                className="text-left bg-zinc-900 border border-amber-500/30 hover:border-amber-500/60 rounded-2xl p-4 transition"
              >
                <p className="text-[11px] text-zinc-400">Pendiente de cobrar</p>
                <p className="text-xl font-bold text-amber-400 mt-1">${pendientePorCobrar.toFixed(2)}</p>
                <p className="text-[10px] text-zinc-500 mt-0.5">
                  {pedidos.filter(p => p.estado === 'pendiente').length} pedidos pendientes
                </p>
              </button>
              <button
                onClick={() => setTab('proveedores')}
                className="text-left bg-zinc-900 border border-red-500/30 hover:border-red-500/60 rounded-2xl p-4 transition"
              >
                <p className="text-[11px] text-zinc-400">Pendiente de pagar</p>
                <p className="text-xl font-bold text-red-400 mt-1">${pendientePorPagar.toFixed(2)}</p>
                <p className="text-[10px] text-zinc-500 mt-0.5">
                  {proveedores.filter(pr => pr.estado === 'pendiente').length} proveedores pend.
                </p>
              </button>
            </section>

            {cuentas.length === 0 ? (
              <button
                onClick={() => setModalCuenta(true)}
                className="w-full border border-dashed border-zinc-700 hover:border-emerald-500/60 rounded-2xl p-4 text-sm text-zinc-400 hover:text-emerald-400 transition"
              >
                + Agrega tu primera cuenta bancaria o efectivo
              </button>
            ) : (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {cuentas.map((c) => (
                  <div key={c.id} className="min-w-[140px] bg-zinc-900 border border-zinc-800 rounded-xl p-3">
                    <p className="text-xs text-zinc-400 truncate">{c.nombre}</p>
                    <p className="text-sm font-medium text-zinc-100 mt-1">Ini: ${Number(c.saldo_inicial).toFixed(2)}</p>
                  </div>
                ))}
              </div>
            )}

            <section>
              <h2 className="text-sm font-medium text-zinc-200 mb-3">Movimientos recientes</h2>
              {movimientos.length === 0 ? (
                <p className="text-xs text-zinc-500 bg-zinc-900/50 border border-zinc-800/80 rounded-xl p-4 text-center">
                  Aún no hay movimientos registrados. Toca el botón + para empezar.
                </p>
              ) : (
                <div className="space-y-2">
                  {movimientos.slice(0, 15).map((m) => (
                    <div key={m.id} className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 flex items-center justify-between">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-9 h-9 shrink-0 rounded-full flex items-center justify-center ${m.tipo === 'ingreso' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'
                          }`}>
                          {m.tipo === 'ingreso' ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-zinc-100 truncate">{m.categoria}</p>
                          <p className="text-xs text-zinc-400 truncate">
                            {m.descripcion || m.bolsillo} · {m.fecha}
                          </p>
                        </div>
                      </div>
                      <p className={`text-sm font-semibold shrink-0 ml-2 ${m.tipo === 'ingreso' ? 'text-emerald-400' : 'text-red-400'}`}>
                        {m.tipo === 'ingreso' ? '+' : '-'}${Number(m.monto).toFixed(2)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {tab === 'fijos' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-zinc-100">Gastos Fijos ({mesActual})</h2>
              <button
                onClick={() => setModalFijo(true)}
                className="text-xs bg-emerald-500 text-zinc-950 font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1"
              >
                <Plus size={14} /> Nuevo
              </button>
            </div>
            {gastosFijos.length === 0 ? (
              <p className="text-sm text-zinc-500 text-center py-8 bg-zinc-900 border border-zinc-800 rounded-2xl">
                No tienes gastos fijos creados. Agrega tu internet, recargas, etc.
              </p>
            ) : (
              <div className="space-y-2.5">
                {gastosFijos.map((g) => {
                  const pagado = g.ultimo_mes_pagado === mesActual;
                  return (
                    <div key={g.id} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex items-center justify-between">
                      <div>
                        <p className="font-medium text-sm text-zinc-100">{g.nombre}</p>
                        <p className="text-xs text-zinc-400">
                          ${Number(g.monto).toFixed(2)} · Día {g.dia_pago || '-'} · {g.bolsillo}
                        </p>
                      </div>
                      {pagado ? (
                        <span className="text-xs bg-emerald-500/15 text-emerald-400 px-3 py-1.5 rounded-full flex items-center gap-1">
                          <CheckCircle2 size={14} /> Pagado
                        </span>
                      ) : (
                        <button
                          onClick={() => pagarFijo(g)}
                          className="text-xs bg-zinc-800 hover:bg-emerald-500 hover:text-zinc-950 text-zinc-100 transition px-3 py-1.5 rounded-full font-medium"
                        >
                          Marcar pagado
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {tab === 'pedidos' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-zinc-100">Pedidos de Calzado</h2>
              <button
                onClick={() => setModalPedido(true)}
                className="text-xs bg-sky-500 text-zinc-950 font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1"
              >
                <Plus size={14} /> Pedido
              </button>
            </div>
            {pedidos.length === 0 ? (
              <p className="text-sm text-zinc-500 text-center py-8 bg-zinc-900 border border-zinc-800 rounded-2xl">
                Sin pedidos registrados aún.
              </p>
            ) : (
              <div className="space-y-3">
                {pedidos.map((p) => {
                  const restante = Math.max(0, Number(p.total) - Number(p.abonado));
                  return (
                    <div key={p.id} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="font-semibold text-sm text-zinc-100">{p.cliente}</p>
                          <p className="text-xs text-zinc-400">
                            {(p.detalle || []).map(d => `${d.cant}x ${d.item}`).join(', ')} · {p.fecha}
                          </p>
                        </div>
                        <span className={`text-[11px] font-medium px-2.5 py-1 rounded-full ${p.estado === 'pagado' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400'
                          }`}>
                          {p.estado === 'pagado' ? 'Pagado' : 'Pendiente'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs bg-zinc-950 rounded-xl p-2.5 text-zinc-300">
                        <span>Total: <strong className="text-zinc-100">${Number(p.total).toFixed(2)}</strong></span>
                        <span className="text-emerald-400">Abono: <strong>${Number(p.abonado).toFixed(2)}</strong></span>
                        <span className={restante > 0 ? 'text-red-400' : 'text-zinc-400'}>
                          Falta: <strong>${restante.toFixed(2)}</strong>
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={() => setTicketPedido(p)}
                          className="text-xs bg-zinc-800 hover:bg-zinc-700 text-zinc-100 px-3 py-1.5 rounded-lg flex items-center gap-1"
                        >
                          <Receipt size={14} /> Ticket / WhatsApp
                        </button>
                        {p.estado === 'pendiente' && (
                          <>
                            <button
                              onClick={() => setAbonoPedido(p)}
                              className="text-xs bg-sky-500/15 text-sky-400 hover:bg-sky-500/25 px-3 py-1.5 rounded-lg"
                            >
                              + Abono
                            </button>
                            <button
                              onClick={() => marcarPedidoPagado(p)}
                              className="text-xs bg-emerald-500 text-zinc-950 font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1"
                            >
                              <CheckCircle2 size={14} /> Marcar como pagado
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {tab === 'proveedores' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-zinc-100">Proveedores / Insumos</h2>
              <button
                onClick={() => setModalProv(true)}
                className="text-xs bg-amber-500 text-zinc-950 font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1"
              >
                <Plus size={14} /> Compra
              </button>
            </div>
            {proveedores.length === 0 ? (
              <p className="text-sm text-zinc-500 text-center py-8 bg-zinc-900 border border-zinc-800 rounded-2xl">
                Sin compras a proveedores pendientes.
              </p>
            ) : (
              <div className="space-y-2.5">
                {proveedores.map((pr) => (
                  <div key={pr.id} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-sm text-zinc-100">{pr.proveedor}</p>
                        <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${pr.estado === 'pagado' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400'
                          }`}>
                          {pr.estado === 'pagado' ? 'Pagado' : 'Pendiente'}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400 mt-0.5">{pr.concepto} · Límite: {pr.fecha_limite || '-'}</p>
                      <p className="text-sm font-semibold text-zinc-100 mt-1">${Number(pr.monto).toFixed(2)}</p>
                    </div>
                    {pr.estado === 'pagado' ? (
                      <span className="text-xs bg-emerald-500/15 text-emerald-400 px-3 py-1.5 rounded-full flex items-center gap-1">
                        <CheckCircle2 size={14} /> Pagado
                      </span>
                    ) : (
                      <button
                        onClick={() => marcarProveedorPagado(pr)}
                        className="text-xs bg-zinc-800 hover:bg-emerald-500 hover:text-zinc-950 text-zinc-100 px-3 py-1.5 rounded-full font-medium transition"
                      >
                        Pagar ahora
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Botón Flotante + */}
      <button
        onClick={() => setModalMov(true)}
        className="fixed bottom-20 right-4 w-13 h-13 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 rounded-full shadow-lg shadow-emerald-500/20 flex items-center justify-center z-40 transition active:scale-95"
      >
        <Plus size={26} />
      </button>

      <nav className="fixed bottom-0 inset-x-0 bg-zinc-950/95 backdrop-blur border-t border-zinc-800 px-2 py-2 flex justify-around z-30">
        {[
          { id: 'inicio', label: 'Inicio', icon: LayoutDashboard },
          { id: 'fijos', label: 'Fijos', icon: Calendar },
          { id: 'pedidos', label: 'Calzado', icon: ShoppingBag },
          { id: 'proveedores', label: 'Insumos', icon: Truck },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex flex-col items-center gap-1 px-4 py-1 rounded-xl text-[11px] font-medium transition ${tab === id ? 'text-emerald-400' : 'text-zinc-500 hover:text-zinc-300'
              }`}
          >
            <Icon size={20} />
            {label}
          </button>
        ))}
      </nav>

      {/* ==================== MODALES ==================== */}
      {modalCuenta && (
        <Modal title="Nueva Cuenta Bancaria" onClose={() => setModalCuenta(false)}>
          <form onSubmit={guardarCuenta} className="space-y-3">
            <input required placeholder="Nombre (ej: Produbanco, Efectivo)" value={fCuenta.nombre}
              onChange={e => setFCuenta({ ...fCuenta, nombre: e.target.value })}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-zinc-100" />
            <input type="number" step="0.01" placeholder="Saldo inicial ($)" value={fCuenta.saldo_inicial}
              onChange={e => setFCuenta({ ...fCuenta, saldo_inicial: e.target.value })}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-zinc-100" />
            <button type="submit" className="w-full bg-emerald-500 text-zinc-950 font-semibold py-2.5 rounded-xl text-sm">Guardar Cuenta</button>
          </form>
        </Modal>
      )}

      {modalFijo && (
        <Modal title="Nuevo Gasto Fijo" onClose={() => setModalFijo(false)}>
          <form onSubmit={guardarFijo} className="space-y-3">
            <input required placeholder="Nombre (ej: Internet, Recarga móvil)" value={fFijo.nombre}
              onChange={e => setFFijo({ ...fFijo, nombre: e.target.value })}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-zinc-100" />
            <input required type="number" step="0.01" placeholder="Monto ($)" value={fFijo.monto}
              onChange={e => setFFijo({ ...fFijo, monto: e.target.value })}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-zinc-100" />
            <input type="number" min="1" max="31" placeholder="Día de pago (1 - 31)" value={fFijo.dia_pago}
              onChange={e => setFFijo({ ...fFijo, dia_pago: e.target.value })}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-zinc-100" />
            <select value={fFijo.bolsillo} onChange={e => setFFijo({ ...fFijo, bolsillo: e.target.value })}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-zinc-100">
              <option value="personal">Personal / Freelance</option>
              <option value="calzado">Calzado (Taller)</option>
            </select>
            <button type="submit" className="w-full bg-emerald-500 text-zinc-950 font-semibold py-2.5 rounded-xl text-sm">Guardar Gasto Fijo</button>
          </form>
        </Modal>
      )}

      {modalMov && (
        <Modal title="Registrar Movimiento" onClose={() => setModalMov(false)}>
          <form onSubmit={guardarMovimiento} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setFMov({ ...fMov, tipo: 'gasto' })}
                className={`py-2 rounded-xl text-sm font-medium border ${fMov.tipo === 'gasto' ? 'bg-red-500/20 border-red-500 text-red-400' : 'border-zinc-800 text-zinc-400'}`}>
                Gasto
              </button>
              <button type="button" onClick={() => setFMov({ ...fMov, tipo: 'ingreso' })}
                className={`py-2 rounded-xl text-sm font-medium border ${fMov.tipo === 'ingreso' ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400' : 'border-zinc-800 text-zinc-400'}`}>
                Ingreso
              </button>
            </div>
            <select value={fMov.bolsillo} onChange={e => setFMov({ ...fMov, bolsillo: e.target.value })}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-zinc-100">
              <option value="personal">Personal / Freelance</option>
              <option value="calzado">Calzado (Taller)</option>
            </select>
            <input required placeholder="Categoría (ej: Freelance 1, Comida, Gasolina)" value={fMov.categoria}
              onChange={e => setFMov({ ...fMov, categoria: e.target.value })}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-zinc-100" />
            <input placeholder="Descripción (opcional)" value={fMov.descripcion}
              onChange={e => setFMov({ ...fMov, descripcion: e.target.value })}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-zinc-100" />
            <input required type="number" step="0.01" placeholder="Monto ($)" value={fMov.monto}
              onChange={e => setFMov({ ...fMov, monto: e.target.value })}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-zinc-100" />
            <button type="submit" className="w-full bg-emerald-500 text-zinc-950 font-semibold py-2.5 rounded-xl text-sm">Guardar Movimiento</button>
          </form>
        </Modal>
      )}

      {modalPedido && (
        <Modal title="Nuevo Pedido de Calzado" onClose={() => setModalPedido(false)}>
          <form onSubmit={guardarPedido} className="space-y-3 max-h-[75vh] overflow-y-auto pr-1">
            <input required placeholder="Cliente" value={fPedido.cliente}
              onChange={e => setFPedido({ ...fPedido, cliente: e.target.value })}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-zinc-100" />

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-zinc-400">Productos</p>
                <button
                  type="button"
                  onClick={agregarLineaProducto}
                  className="text-xs text-sky-400 hover:text-sky-300 flex items-center gap-1"
                >
                  <Plus size={13} /> Agregar producto
                </button>
              </div>

              {fPedido.items.map((it, idx) => (
                <div key={idx} className="bg-zinc-950/70 border border-zinc-800 rounded-xl p-2.5 space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      required
                      placeholder={`Producto #${idx + 1} (ej: Botín cuero)`}
                      value={it.item}
                      onChange={e => actualizarLineaProducto(idx, 'item', e.target.value)}
                      className="flex-1 bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-2 text-xs text-zinc-100"
                    />
                    {fPedido.items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => eliminarLineaProducto(idx)}
                        className="text-zinc-500 hover:text-red-400 p-1"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      required
                      type="number"
                      min="1"
                      placeholder="Cant."
                      value={it.cant}
                      onChange={e => actualizarLineaProducto(idx, 'cant', e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-2 text-xs text-zinc-100"
                    />
                    <input
                      required
                      type="number"
                      step="0.01"
                      placeholder="Precio unit. ($)"
                      value={it.precio}
                      onChange={e => actualizarLineaProducto(idx, 'precio', e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-2 text-xs text-zinc-100"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between text-xs bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2">
              <span className="text-zinc-400">Total del pedido:</span>
              <span className="font-bold text-zinc-100 text-sm">${totalNuevoPedido.toFixed(2)}</span>
            </div>

            <input type="number" step="0.01" placeholder="Abono inicial ($ opcional)" value={fPedido.abonado}
              onChange={e => setFPedido({ ...fPedido, abonado: e.target.value })}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-zinc-100" />

            <p className="text-[11px] text-amber-400/90">Se creará con estado <strong>Pendiente</strong>.</p>
            <button type="submit" className="w-full bg-sky-500 text-zinc-950 font-semibold py-2.5 rounded-xl text-sm">Guardar Pedido</button>
          </form>
        </Modal>
      )}

      {abonoPedido && (
        <Modal title={`Registrar Abono - ${abonoPedido.cliente}`} onClose={() => setAbonoPedido(null)}>
          <form onSubmit={registrarAbono} className="space-y-3">
            <input required type="number" step="0.01" placeholder="Monto del abono ($)" value={montoAbono}
              onChange={e => setMontoAbono(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-zinc-100" />
            <button type="submit" className="w-full bg-emerald-500 text-zinc-950 font-semibold py-2.5 rounded-xl text-sm">Guardar Abono</button>
          </form>
        </Modal>
      )}

      {modalProv && (
        <Modal title="Nueva Compra a Proveedor" onClose={() => setModalProv(false)}>
          <form onSubmit={guardarProveedor} className="space-y-3">
            <input required placeholder="Nombre del proveedor" value={fProv.proveedor}
              onChange={e => setFProv({ ...fProv, proveedor: e.target.value })}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-zinc-100" />
            <input required placeholder="Concepto / Insumo" value={fProv.concepto}
              onChange={e => setFProv({ ...fProv, concepto: e.target.value })}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-zinc-100" />
            <input required type="number" step="0.01" placeholder="Monto ($)" value={fProv.monto}
              onChange={e => setFProv({ ...fProv, monto: e.target.value })}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-zinc-100" />
            <input type="date" value={fProv.fecha_limite}
              onChange={e => setFProv({ ...fProv, fecha_limite: e.target.value })}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-zinc-300" />
            <p className="text-[11px] text-amber-400/90">Se creará como <strong>Pendiente</strong> y se sumará a Pendiente de pagar.</p>
            <button type="submit" className="w-full bg-amber-500 text-zinc-950 font-semibold py-2.5 rounded-xl text-sm">Guardar Compra</button>
          </form>
        </Modal>
      )}

      {ticketPedido && (
        <Modal title="Ticket / Nota de Venta" onClose={() => setTicketPedido(null)}>
          <div className="space-y-3">
            <canvas ref={canvasRef} className="w-full rounded-xl border border-zinc-800" />
            <div className="grid grid-cols-2 gap-2">
              <button onClick={compartirTicket}
                className="bg-emerald-500 text-zinc-950 font-semibold py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5">
                <Share2 size={15} /> Compartir WhatsApp
              </button>
              <button onClick={descargarTicket}
                className="bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-medium py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5">
                <Download size={15} /> Descargar PNG
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Modal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-4">
      <div className="bg-zinc-900 border border-zinc-800 w-full max-w-md rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-base text-zinc-100">{title}</h3>
          <button onClick={onClose} className="text-zinc-400 hover:text-zinc-200"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}