import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addEdge,
  Background,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import { toPng } from 'html-to-image';
import {
  Download,
  FileText,
  Maximize2,
  Printer,
  RefreshCw,
  Save,
  Trash2,
  Wand2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  BusinessProcessRecord,
  FlowNodeKind,
  ProcessStepRecord,
  SessionInfo,
} from '../../shared/schema';
import { api } from '../lib/api';
import { printStructuredDocument } from '../lib/printExport';

interface ProcessFlowchartViewProps {
  session: SessionInfo;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
  initialProcessId?: string | null;
}

interface FlowNodeData extends Record<string, unknown> {
  kind: FlowNodeKind;
  label: string;
  description?: string;
  pic?: string;
}

const NODE_PALETTE: Array<{ kind: FlowNodeKind; title: string; subtitle: string }> = [
  { kind: 'START', title: 'Start', subtitle: 'Titik awal proses' },
  { kind: 'ACTIVITY', title: 'Process / Activity', subtitle: 'Langkah pelaksanaan kerja' },
  { kind: 'DECISION', title: 'Decision', subtitle: 'Percabangan Ya / Tidak' },
  { kind: 'INPUT_OUTPUT', title: 'Input / Output', subtitle: 'Data masuk atau hasil' },
  { kind: 'DOCUMENT', title: 'Document', subtitle: 'Formulir / Arsip / Bukti' },
  { kind: 'END', title: 'End', subtitle: 'Titik akhir proses' },
];

const CustomFlowNode: React.FC<NodeProps<Node<FlowNodeData>>> = ({ data, selected }) => {
  const kind = data.kind || 'ACTIVITY';
  const ring = selected ? 'ring-2 ring-[#14532D] ring-offset-2' : '';

  if (kind === 'START' || kind === 'END') {
    const isStart = kind === 'START';
    return (
      <div
        className={`min-w-[165px] max-w-[220px] rounded-full border-2 px-4 py-2.5 text-center shadow-sm ${
          isStart
            ? 'border-[#14532D] bg-[#14532D] text-white'
            : 'border-slate-800 bg-slate-800 text-white'
        } ${ring}`}
      >
        <Handle type="target" position={Position.Left} className="!h-2.5 !w-2.5 !bg-emerald-300" />
        <p className="font-mono text-[9px] font-semibold uppercase tracking-wider opacity-80">
          {isStart ? 'START' : 'END'}
        </p>
        <p className="text-xs font-bold leading-snug">{data.label}</p>
        {data.pic && <p className="mt-0.5 text-[10px] opacity-80">{data.pic}</p>}
        <Handle type="source" position={Position.Right} className="!h-2.5 !w-2.5 !bg-emerald-300" />
      </div>
    );
  }

  if (kind === 'DECISION') {
    return (
      <div
        className={`relative flex h-32 w-32 items-center justify-center ${ring}`}
      >
        <div className="absolute inset-3 rotate-45 rounded-lg border-2 border-amber-500 bg-amber-50 shadow-sm" />
        <Handle type="target" position={Position.Left} className="!z-10 !h-2.5 !w-2.5 !bg-amber-600" />
        <Handle type="source" position={Position.Right} id="right" className="!z-10 !h-2.5 !w-2.5 !bg-amber-600" />
        <Handle type="source" position={Position.Bottom} id="bottom" className="!z-10 !h-2.5 !w-2.5 !bg-amber-600" />
        <div className="relative z-10 px-3 text-center">
          <p className="font-mono text-[9px] font-bold uppercase text-amber-800">DECISION</p>
          <p className="mt-0.5 text-[11px] font-bold leading-tight text-slate-900 line-clamp-3">
            {data.label}
          </p>
        </div>
      </div>
    );
  }

  if (kind === 'INPUT_OUTPUT') {
    return (
      <div
        className={`min-w-[180px] max-w-[230px] -skew-x-6 rounded-md border-2 border-sky-600 bg-sky-50 px-4 py-2.5 shadow-sm ${ring}`}
      >
        <Handle type="target" position={Position.Left} className="!h-2.5 !w-2.5 !bg-sky-600" />
        <div className="skew-x-6">
          <p className="font-mono text-[9px] font-bold uppercase text-sky-800">INPUT / OUTPUT</p>
          <p className="mt-0.5 text-xs font-bold text-slate-900">{data.label}</p>
          {data.pic && <p className="mt-0.5 text-[10px] text-slate-600">PIC: {data.pic}</p>}
        </div>
        <Handle type="source" position={Position.Right} className="!h-2.5 !w-2.5 !bg-sky-600" />
      </div>
    );
  }

  if (kind === 'DOCUMENT') {
    return (
      <div
        className={`min-w-[180px] max-w-[230px] rounded-t-lg rounded-br-2xl border-2 border-emerald-700 bg-emerald-50/70 px-3.5 py-2.5 shadow-sm ${ring}`}
      >
        <Handle type="target" position={Position.Left} className="!h-2.5 !w-2.5 !bg-emerald-700" />
        <div className="flex items-center gap-1.5 font-mono text-[9px] font-bold uppercase text-emerald-800">
          <FileText className="h-3 w-3" />
          <span>DOCUMENT</span>
        </div>
        <p className="mt-0.5 text-xs font-bold text-slate-900">{data.label}</p>
        {data.description && (
          <p className="mt-0.5 text-[10px] text-slate-600 line-clamp-2">{data.description}</p>
        )}
        <Handle type="source" position={Position.Right} className="!h-2.5 !w-2.5 !bg-emerald-700" />
      </div>
    );
  }

  // Default ACTIVITY
  return (
    <div
      className={`min-w-[185px] max-w-[240px] rounded-xl border-2 border-slate-300 bg-white px-4 py-3 shadow-sm ${ring}`}
    >
      <Handle type="target" position={Position.Left} className="!h-2.5 !w-2.5 !bg-[#14532D]" />
      <p className="font-mono text-[9px] font-bold uppercase text-[#14532D]">ACTIVITY</p>
      <p className="mt-0.5 text-xs font-bold text-slate-900 leading-snug">{data.label}</p>
      {data.description && (
        <p className="mt-1 text-[10px] text-slate-500 line-clamp-2">{data.description}</p>
      )}
      {data.pic && <p className="mt-1.5 text-[10px] font-semibold text-slate-700">PIC: {data.pic}</p>}
      <Handle type="source" position={Position.Right} className="!h-2.5 !w-2.5 !bg-[#14532D]" />
    </div>
  );
};

const NODE_TYPES = { flowNode: CustomFlowNode };

const FlowchartWorkspace: React.FC<ProcessFlowchartViewProps> = ({
  session,
  onToast,
  initialProcessId,
}) => {
  const [processes, setProcesses] = useState<BusinessProcessRecord[]>([]);
  const [selectedProcessId, setSelectedProcessId] = useState<string>('');
  const [currentProcess, setCurrentProcess] = useState<BusinessProcessRecord | null>(null);
  const [processSteps, setProcessSteps] = useState<ProcessStepRecord[]>([]);
  const [flowchartVersion, setFlowchartVersion] = useState('1.0');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [nodes, setNodes, onNodesChange] = useNodesState<Node<FlowNodeData>>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);

  const canvasWrapperRef = useRef<HTMLDivElement>(null);
  const { screenToFlowPosition, zoomIn, zoomOut, fitView, getViewport, setViewport } =
    useReactFlow();

  const callerRole = session.user?.role_code || 'STAFF';
  const canEditFlowchart =
    callerRole === 'SUPER_ADMIN' ||
    (callerRole === 'UNIT_HEAD' && currentProcess?.unit_id === session.user?.unit_id);

  // Load process list
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await api.getBusinessProcesses();
        if (!active) return;
        setProcesses(res.businessProcesses);
        if (initialProcessId && res.businessProcesses.some((p) => p.process_id === initialProcessId)) {
          setSelectedProcessId(initialProcessId);
        } else if (res.businessProcesses.length > 0) {
          setSelectedProcessId(res.businessProcesses[0].process_id);
        } else {
          setLoading(false);
        }
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Gagal memuat daftar proses.', 'error');
        setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [initialProcessId, onToast]);

  const loadFlowchart = useCallback(
    async (processId: string) => {
      if (!processId) return;
      setLoading(true);
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
      try {
        const res = await api.getProcessFlowchart(processId);
        setCurrentProcess(res.process);
        setProcessSteps(res.steps);
        if (res.flowchart) {
          setFlowchartVersion(res.flowchart.version || '1.0');
          let parsedNodes: Node<FlowNodeData>[] = [];
          let parsedEdges: Edge[] = [];
          try {
            const rawNodes = JSON.parse(res.flowchart.nodes_json || '[]');
            parsedNodes = Array.isArray(rawNodes) ? (rawNodes as Node<FlowNodeData>[]) : [];
          } catch {
            parsedNodes = [];
          }
          try {
            const rawEdges = JSON.parse(res.flowchart.edges_json || '[]');
            parsedEdges = Array.isArray(rawEdges)
              ? (rawEdges as Edge[]).map((e) => ({
                  ...e,
                  markerEnd: e.markerEnd ?? { type: MarkerType.ArrowClosed, color: '#14532D' },
                  style: e.style ?? { stroke: '#14532D', strokeWidth: 2 },
                }))
              : [];
          } catch {
            parsedEdges = [];
          }
          setNodes(parsedNodes);
          setEdges(parsedEdges);
          try {
            const vp = JSON.parse(res.flowchart.viewport_json || '{}');
            if (typeof vp.x === 'number' && typeof vp.y === 'number' && typeof vp.zoom === 'number') {
              setTimeout(() => setViewport(vp), 60);
            }
          } catch {
            setTimeout(() => fitView({ padding: 0.2 }), 60);
          }
        } else {
          setFlowchartVersion('1.0');
          setNodes([]);
          setEdges([]);
        }
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Gagal memuat flowchart.', 'error');
      } finally {
        setLoading(false);
      }
    },
    [setNodes, setEdges, setViewport, fitView, onToast]
  );

  useEffect(() => {
    if (selectedProcessId) {
      void loadFlowchart(selectedProcessId);
    }
  }, [selectedProcessId, loadFlowchart]);

  const onConnect = useCallback(
    (connection: Connection) => {
      if (!canEditFlowchart) return;
      setEdges((eds) =>
        addEdge(
          {
            ...connection,
            markerEnd: { type: MarkerType.ArrowClosed, color: '#14532D' },
            style: { stroke: '#14532D', strokeWidth: 2 },
          },
          eds
        )
      );
    },
    [canEditFlowchart, setEdges]
  );

  const addNodeAt = (kind: FlowNodeKind, pos: { x: number; y: number }) => {
    if (!canEditFlowchart) return;
    const id = `node-${Date.now().toString(36)}`;
    const defaultLabel =
      NODE_PALETTE.find((p) => p.kind === kind)?.title || 'Aktivitas Baru';
    const newNode: Node<FlowNodeData> = {
      id,
      type: 'flowNode',
      position: pos,
      data: {
        kind,
        label: defaultLabel,
        description: '',
        pic: '',
      },
    };
    setNodes((nds) => [...nds, newNode]);
    setSelectedNodeId(id);
    setSelectedEdgeId(null);
  };

  const handleDropOnCanvas = (e: React.DragEvent) => {
    e.preventDefault();
    if (!canEditFlowchart) return;
    const kind = e.dataTransfer.getData('application/reactflow-kind') as FlowNodeKind;
    if (!kind) return;
    const pos = screenToFlowPosition({ x: e.clientX, y: e.clientY });
    addNodeAt(kind, pos);
  };

  const handleGenerateFromSteps = () => {
    if (!canEditFlowchart) return;
    if (processSteps.length === 0) {
      onToast('Proses ini belum memiliki langkah di PROCESS_STEPS.', 'error');
      return;
    }
    const generatedNodes: Node<FlowNodeData>[] = processSteps.map((st, idx) => ({
      id: `step-${st.step_id || idx + 1}`,
      type: 'flowNode',
      position: { x: 60 + (idx % 4) * 260, y: 80 + Math.floor(idx / 4) * 180 },
      data: {
        kind: (['START', 'ACTIVITY', 'DECISION', 'INPUT_OUTPUT', 'DOCUMENT', 'END'].includes(
          st.node_type
        )
          ? st.node_type
          : 'ACTIVITY') as FlowNodeKind,
        label: st.label,
        description: st.description,
        pic: st.role_responsible,
      },
    }));

    const generatedEdges: Edge[] = [];
    for (let i = 0; i < generatedNodes.length - 1; i++) {
      generatedEdges.push({
        id: `e-${generatedNodes[i].id}-${generatedNodes[i + 1].id}`,
        source: generatedNodes[i].id,
        target: generatedNodes[i + 1].id,
        label: processSteps[i].node_type === 'DECISION' ? 'Ya' : undefined,
        markerEnd: { type: MarkerType.ArrowClosed, color: '#14532D' },
        style: { stroke: '#14532D', strokeWidth: 2 },
      });
    }

    setNodes(generatedNodes);
    setEdges(generatedEdges);
    setTimeout(() => fitView({ padding: 0.2 }), 80);
    onToast(`Flowchart dibuat dari ${processSteps.length} langkah proses. Jangan lupa Simpan.`);
  };

  const handleSave = async () => {
    if (!selectedProcessId || !canEditFlowchart) return;
    setSaving(true);
    try {
      const vp = getViewport();
      const res = await api.saveProcessFlowchart(selectedProcessId, {
        nodes,
        edges,
        viewport: vp,
      });
      setFlowchartVersion(res.flowchart.version);
      onToast(`Flowchart tersimpan ke Google Sheets (v${res.flowchart.version}).`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan flowchart.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleExportPng = async () => {
    const el = canvasWrapperRef.current?.querySelector('.react-flow__viewport') as HTMLElement | null;
    const target = canvasWrapperRef.current || el;
    if (!target) return;
    try {
      const dataUrl = await toPng(target, {
        backgroundColor: '#ffffff',
        pixelRatio: 2,
      });
      const link = document.createElement('a');
      link.download = `${currentProcess?.process_code || 'FLOWCHART'}.png`;
      link.href = dataUrl;
      link.click();
      onToast('Gambar PNG Process Flowchart berhasil diunduh.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengekspor PNG.', 'error');
    }
  };

  const handleExportPdf = async () => {
    if (!canvasWrapperRef.current || !currentProcess) return;
    try {
      const dataUrl = await toPng(canvasWrapperRef.current, {
        backgroundColor: '#ffffff',
        pixelRatio: 2,
      });
      printStructuredDocument({
        docType: 'Process Flowchart',
        docCode: currentProcess.process_code,
        title: currentProcess.process_name,
        subtitle: `${currentProcess.category} · Versi Flowchart v${flowchartVersion}`,
        meta: [
          { label: 'Process ID', value: currentProcess.process_id },
          { label: 'Frekuensi', value: currentProcess.frequency },
          { label: 'Status Proses', value: currentProcess.status },
        ],
        sections: [
          {
            title: 'Diagram Alur Proses (Flowchart)',
            imageDataUrl: dataUrl,
          },
          {
            title: 'Daftar Elemen & Penanggung Jawab',
            table: {
              headers: ['Tipe', 'Label Aktivitas', 'PIC', 'Deskripsi'],
              rows:
                nodes.length > 0
                  ? nodes.map((n) => [
                      n.data.kind,
                      n.data.label,
                      n.data.pic || '-',
                      n.data.description || '-',
                    ])
                  : [['-', 'Canvas kosong', '-', '-']],
            },
          },
        ],
      });
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyiapkan cetak PDF.', 'error');
    }
  };

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId]
  );

  const selectedEdge = useMemo(
    () => edges.find((e) => e.id === selectedEdgeId) ?? null,
    [edges, selectedEdgeId]
  );

  const updateSelectedNodeData = (patch: Partial<FlowNodeData>) => {
    if (!selectedNodeId || !canEditFlowchart) return;
    setNodes((nds) =>
      nds.map((n) => (n.id === selectedNodeId ? { ...n, data: { ...n.data, ...patch } } : n))
    );
  };

  const deleteSelectedElement = () => {
    if (!canEditFlowchart) return;
    if (selectedNodeId) {
      setNodes((nds) => nds.filter((n) => n.id !== selectedNodeId));
      setEdges((eds) => eds.filter((e) => e.source !== selectedNodeId && e.target !== selectedNodeId));
      setSelectedNodeId(null);
    } else if (selectedEdgeId) {
      setEdges((eds) => eds.filter((e) => e.id !== selectedEdgeId));
      setSelectedEdgeId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={selectedProcessId}
              onChange={(e) => setSelectedProcessId(e.target.value)}
              className="min-w-[260px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-[#14532D] focus:outline-none"
              aria-label="Pilih Business Process"
            >
              {processes.map((bp) => (
                <option key={bp.process_id} value={bp.process_id}>
                  {bp.process_code} · {bp.process_name}
                </option>
              ))}
            </select>
            <span className="font-mono text-xs text-slate-500">
              Flowchart v{flowchartVersion} · {nodes.length} Node · {edges.length} Koneksi
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => zoomIn()}
              className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50"
              title="Zoom In"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => zoomOut()}
              className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50"
              title="Zoom Out"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => fitView({ padding: 0.2 })}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              title="Fit to Screen"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span>Fit</span>
            </button>
            <button
              type="button"
              onClick={() => void loadFlowchart(selectedProcessId)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Muat Ulang</span>
            </button>
            {canEditFlowchart && (
              <button
                type="button"
                onClick={handleGenerateFromSteps}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Wand2 className="h-3.5 w-3.5 text-[#14532D]" />
                <span>Dari Langkah Proses</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleExportPng()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>PNG</span>
            </button>
            <button
              type="button"
              onClick={() => void handleExportPdf()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>PDF</span>
            </button>
            {canEditFlowchart && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{saving ? 'Menyimpan...' : 'Simpan Flowchart'}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Editor Layout */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Palette */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-2">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Elemen Flowchart
          </h3>
          <p className="mt-1 text-[11px] text-slate-500">
            {canEditFlowchart
              ? 'Seret ke kanvas atau klik untuk menambahkan.'
              : 'Mode baca saja.'}
          </p>
          <div className="mt-3 space-y-2">
            {NODE_PALETTE.map((item) => (
              <button
                key={item.kind}
                type="button"
                disabled={!canEditFlowchart}
                draggable={canEditFlowchart}
                onDragStart={(e) => {
                  e.dataTransfer.setData('application/reactflow-kind', item.kind);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onClick={() =>
                  addNodeAt(item.kind, {
                    x: 120 + (nodes.length % 4) * 70,
                    y: 100 + (nodes.length % 5) * 60,
                  })
                }
                className="w-full rounded-lg border border-slate-200 bg-[#F4F6F5] p-2.5 text-left transition-colors hover:border-[#14532D] hover:bg-emerald-50/40 disabled:opacity-50"
              >
                <p className="text-xs font-bold text-slate-900">{item.title}</p>
                <p className="text-[10px] text-slate-500">{item.subtitle}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Center Canvas */}
        <div
          ref={canvasWrapperRef}
          className="relative h-[560px] overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-7"
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
          }}
          onDrop={handleDropOnCanvas}
        >
          {loading ? (
            <div className="flex h-full items-center justify-center text-xs text-slate-500">
              Memuat kanvas Process Flowchart...
            </div>
          ) : (
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={NODE_TYPES}
              onNodesChange={canEditFlowchart ? onNodesChange : undefined}
              onEdgesChange={canEditFlowchart ? onEdgesChange : undefined}
              onConnect={onConnect}
              nodesDraggable={Boolean(canEditFlowchart)}
              nodesConnectable={Boolean(canEditFlowchart)}
              onNodeClick={(_e, node) => {
                setSelectedNodeId(node.id);
                setSelectedEdgeId(null);
              }}
              onEdgeClick={(_e, edge) => {
                setSelectedEdgeId(edge.id);
                setSelectedNodeId(null);
              }}
              onPaneClick={() => {
                setSelectedNodeId(null);
                setSelectedEdgeId(null);
              }}
              fitView
            >
              <Background gap={18} size={1} color="#e2e8f0" />
              <Controls />
              <MiniMap nodeColor="#14532D" maskColor="rgba(244, 246, 245, 0.7)" />
            </ReactFlow>
          )}
        </div>

        {/* Right Inspector */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-3">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Properti Elemen
          </h3>
          {selectedNode ? (
            <div className="mt-3 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700">Tipe Simbol</label>
                <select
                  disabled={!canEditFlowchart}
                  value={selectedNode.data.kind}
                  onChange={(e) =>
                    updateSelectedNodeData({ kind: e.target.value as FlowNodeKind })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs disabled:bg-slate-100"
                >
                  {NODE_PALETTE.map((p) => (
                    <option key={p.kind} value={p.kind}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700">Label Aktivitas</label>
                <input
                  type="text"
                  disabled={!canEditFlowchart}
                  value={selectedNode.data.label}
                  onChange={(e) => updateSelectedNodeData({ label: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700">PIC / Jabatan</label>
                <input
                  type="text"
                  disabled={!canEditFlowchart}
                  value={selectedNode.data.pic || ''}
                  onChange={(e) => updateSelectedNodeData({ pic: e.target.value })}
                  placeholder="Contoh: Petugas Security"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700">Deskripsi Singkat</label>
                <textarea
                  rows={3}
                  disabled={!canEditFlowchart}
                  value={selectedNode.data.description || ''}
                  onChange={(e) => updateSelectedNodeData({ description: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs disabled:bg-slate-100"
                />
              </div>
              {canEditFlowchart && (
                <button
                  type="button"
                  onClick={deleteSelectedElement}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-red-200 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Hapus Node</span>
                </button>
              )}
            </div>
          ) : selectedEdge ? (
            <div className="mt-3 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700">
                  Label Garis Koneksi (mis. Ya / Tidak)
                </label>
                <input
                  type="text"
                  disabled={!canEditFlowchart}
                  value={typeof selectedEdge.label === 'string' ? selectedEdge.label : ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setEdges((eds) =>
                      eds.map((ed) => (ed.id === selectedEdge.id ? { ...ed, label: val } : ed))
                    );
                  }}
                  placeholder="Ya / Tidak / Lanjut"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs disabled:bg-slate-100"
                />
              </div>
              {canEditFlowchart && (
                <button
                  type="button"
                  onClick={deleteSelectedElement}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-red-200 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Hapus Koneksi</span>
                </button>
              )}
            </div>
          ) : (
            <div className="mt-4 rounded-lg border border-dashed border-slate-200 p-4 text-xs text-slate-500">
              Klik salah satu node atau garis koneksi pada kanvas untuk mengedit label, PIC,
              deskripsi, atau menghapus elemen.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const ProcessFlowchartView: React.FC<ProcessFlowchartViewProps> = (props) => (
  <ReactFlowProvider>
    <FlowchartWorkspace {...props} />
  </ReactFlowProvider>
);
