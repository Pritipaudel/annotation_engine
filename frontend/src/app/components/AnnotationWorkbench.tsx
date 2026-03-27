import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Button, Slider, Space, Tabs, Select, Collapse, Switch, Menu, Avatar, Tooltip, Radio, Popover, message } from 'antd';
import {
  MenuOutlined,
  SaveOutlined,
  UndoOutlined,
  RedoOutlined,
  StepBackwardOutlined,
  CaretRightOutlined,
  StepForwardOutlined,
  FullscreenOutlined,
  DragOutlined,
  BorderOutlined,
  AimOutlined,
  StarOutlined,
  DeleteOutlined,
  UserOutlined,
  ZoomInOutlined,
  ZoomOutOutlined,
  RobotOutlined,
  ThunderboltOutlined,
  LoadingOutlined,
  DownloadOutlined,
  CameraOutlined,
} from '@ant-design/icons';
import type Konva from 'konva';
import { useNavigate, useParams } from 'react-router';
import { AnnotationCanvas } from './AnnotationCanvas';
import { useAnnotations } from '../hooks/useAnnotations';
import type { AnnotationTool, Annotation, LabelDef } from '../utils/annotationHelpers';
import { getColorForLabel, generateId } from '../utils/annotationHelpers';
import { modelsApi, annotationsApi, jobsApi, authApi, type MLModelSummary } from '../services/api';

type DrawingMethod = '2points' | '4points';
type DrawingMode = 'shape' | 'track';

function ToolConfigPanel({
  tool,
  currentLabel,
  labels,
  drawingMethod,
  drawingMode,
  onLabelChange,
  onMethodChange,
  onModeChange,
}: {
  tool: AnnotationTool;
  currentLabel: string;
  labels: { name: string; color: string }[];
  drawingMethod: DrawingMethod;
  drawingMode: DrawingMode;
  onLabelChange: (label: string) => void;
  onMethodChange: (method: DrawingMethod) => void;
  onModeChange: (mode: DrawingMode) => void;
}) {
  const toolName = tool === 'rectangle' ? 'rectangle' : 'polygon';

  return (
    <div
      className="absolute left-full top-0 ml-2 z-50"
      style={{
        width: '240px',
        background: '#ffffff',
        borderRadius: '8px',
        boxShadow: '0 4px 24px rgba(0,0,0,0.12), 0 1px 4px rgba(0,0,0,0.08)',
        border: '1px solid #e5e7eb',
      }}
    >
      <div className="p-4 space-y-4">
        <div style={{ fontSize: '14px', fontWeight: 600, color: '#1f1f1f' }}>
          Draw new {toolName}
        </div>

        <div>
          <label className="block mb-1.5" style={{ fontSize: '13px', color: '#595959' }}>
            Label
          </label>
          <Select
            value={currentLabel}
            onChange={onLabelChange}
            style={{ width: '100%' }}
            options={labels.map((l) => ({
              value: l.name,
              label: (
                <div className="flex items-center gap-2">
                  <div
                    className="w-3 h-3 rounded-sm shrink-0"
                    style={{ background: l.color }}
                  />
                  <span>{l.name}</span>
                </div>
              ),
            }))}
          />
        </div>

        <div>
          <label className="block mb-1.5" style={{ fontSize: '13px', color: '#595959' }}>
            Drawing method
          </label>
          <Radio.Group
            value={drawingMethod}
            onChange={(e) => onMethodChange(e.target.value)}
            style={{ display: 'flex', gap: '16px' }}
          >
            <Radio value="2points" style={{ fontSize: '13px' }}>
              By 2 Points
            </Radio>
            <Radio value="4points" style={{ fontSize: '13px' }}>
              By 4 Points
            </Radio>
          </Radio.Group>
        </div>

        <div className="flex gap-2">
          <Button
            block
            type={drawingMode === 'shape' ? 'primary' : 'default'}
            onClick={() => onModeChange('shape')}
            style={{ fontWeight: 500 }}
          >
            Shape
          </Button>
          <Button
            block
            type={drawingMode === 'track' ? 'primary' : 'default'}
            onClick={() => onModeChange('track')}
            style={{ fontWeight: 500 }}
          >
            Track
          </Button>
        </div>
      </div>
    </div>
  );
}

const { TabPane } = Tabs;
const { Panel } = Collapse;

const DEFAULT_LABELS: LabelDef[] = [
  { name: 'object', color: '#3B82F6' },
];

export function AnnotationWorkbench() {
  const navigate = useNavigate();
  const { id: jobId } = useParams<{ id: string }>();
  /** Ordered frames for this job (from GET /jobs/:id/data/). Slider uses slot index; API uses frame_index. */
  const [jobFrames, setJobFrames] = useState<{ frame_index: number; url: string }[]>([]);
  const [frameSlot, setFrameSlot] = useState(0);
  const [selectedTool, setSelectedTool] = useState<AnnotationTool>('rectangle');
  const [opacity, setOpacity] = useState(100);
  const [showLabels, setShowLabels] = useState(true);
  const [colorByLabel, setColorByLabel] = useState(true);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [drawingMethod, setDrawingMethod] = useState<DrawingMethod>('2points');
  const [drawingMode, setDrawingMode] = useState<DrawingMode>('shape');
  const [showToolConfig, setShowToolConfig] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [lastSavedVersion, setLastSavedVersion] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  // Dynamic labels from the project and annotation type from the task
  const [labels, setLabels] = useState<LabelDef[]>(DEFAULT_LABELS);
  const [annotationType, setAnnotationType] = useState<string>('detection');
  const [userName, setUserName] = useState<string>('');

  const {
    annotations,
    selectedId,
    currentLabel,
    setCurrentLabel,
    addAnnotation,
    addAnnotations,
    addPolygonAnnotation,
    loadAnnotations,
    updateAnnotation,
    deleteAnnotation,
    deleteSelected,
    selectAnnotation,
    clearSelection,
    undo,
    redo,
  } = useAnnotations();

  useEffect(() => {
    authApi.me().then((m: { username?: string }) => setUserName(m.username || '')).catch(() => {});
  }, []);

  const absFrame = useMemo(
    () => jobFrames[frameSlot]?.frame_index ?? 0,
    [jobFrames, frameSlot],
  );
  const imageUrl = jobFrames[frameSlot]?.url ?? '';
  const frameCount = jobFrames.length;
  const maxFrameSlot = Math.max(0, frameCount - 1);

  // ── Fetch job metadata + frames for this job's range ──
  useEffect(() => {
    if (!jobId) return;
    let cancelled = false;
    setFrameSlot(0);
    setJobFrames([]);
    Promise.all([jobsApi.get(jobId), jobsApi.getFrames(jobId)])
      .then(([data, frames]) => {
        if (cancelled) return;
        const mapLabel = (l: {
          name: string;
          color: string;
          parent_name?: string;
          label_type?: string;
          attributes?: { name: string; input_type?: string; values?: string[] }[];
        }): LabelDef => ({
          name: l.name,
          color: l.color || '#3B82F6',
          parentName: l.parent_name || '',
          type: l.label_type || 'any',
          attributes: (l.attributes || []).map((a) => ({
            name: a.name,
            inputType: a.input_type || 'select',
            values: a.values || [],
          })),
        });
        const taskLbl = data.task?.labels;
        const source = Array.isArray(taskLbl) && taskLbl.length > 0 ? taskLbl : data.project?.labels;
        if (source?.length) {
          const next: LabelDef[] = source.map(mapLabel);
          setLabels(next);
          if (next.length > 0) setCurrentLabel(next[0].name);
        }
        if (data.task?.annotation_type) {
          setAnnotationType(data.task.annotation_type);
        }
        const list = Array.isArray(frames) ? frames : [];
        setJobFrames(
          list.map((f: { frame_index?: number; url?: string }) => ({
            frame_index: Number(f.frame_index) || 0,
            url: f.url || '',
          })),
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [jobId, setCurrentLabel]);

  // ── Resume: load saved annotations when workbench opens / frame changes ──
  useEffect(() => {
    if (!jobId) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    annotationsApi
      .load(jobId, absFrame)
      .then((data) => {
        if (data.shapes?.length) {
          const restored: Annotation[] = data.shapes.map((s: Annotation & { parent_label?: string; parentLabel?: string }) => ({
            id: s.id,
            type: s.type || 'rectangle',
            x: s.x,
            y: s.y,
            width: s.width,
            height: s.height,
            ...(s.points?.length ? { points: s.points } : {}),
            label: s.label,
            parentLabel: s.parentLabel || s.parent_label || '',
            attributes: s.attributes || {},
            color: s.color || getColorForLabel(s.label, labels),
          }));
          loadAnnotations(restored);
        } else {
          loadAnnotations([]);
        }
        setLastSavedVersion(data.version || 0);
      })
      .catch(() => {
        loadAnnotations([]);
      })
      .finally(() => setIsLoading(false));
  }, [jobId, absFrame, loadAnnotations, labels]);

  // ── Explicit save (Save button / Ctrl+S) ────────────────────────────
  const handleSave = useCallback(async () => {
    if (!jobId) return;
    setIsSaving(true);
    try {
      const result = await annotationsApi.save(
        jobId, absFrame, annotations, false, annotationType,
      );
      setLastSavedVersion(result.version || 0);
      message.success('Annotations saved');
    } catch {
      message.error('Failed to save annotations');
    } finally {
      setIsSaving(false);
    }
  }, [jobId, absFrame, annotations, annotationType]);

  // ── Auto-save: debounced 3s after every annotation change ───────────
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const annotationsRef = useRef(annotations);
  annotationsRef.current = annotations;

  useEffect(() => {
    if (!jobId || isLoading) return;
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(() => {
      if (annotationsRef.current.length > 0) {
        annotationsApi
          .save(jobId, absFrame, annotationsRef.current, true, annotationType)
          .then((r) => setLastSavedVersion(r.version || 0))
          .catch(() => {});
      }
    }, 3000);
    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  }, [annotations, jobId, absFrame, isLoading]);

  // ── Stage ref for canvas export ─────────────────────────────────────
  const konvaStageRef = useRef<Konva.Stage | null>(null);
  const handleStageRef = useCallback((stage: Konva.Stage | null) => {
    konvaStageRef.current = stage;
  }, []);

  const handleDownloadImage = useCallback(() => {
    const stage = konvaStageRef.current;
    if (!stage) {
      message.warning('Canvas not ready');
      return;
    }
    try {
      const dataUrl = stage.toDataURL({ pixelRatio: 2 });
      const link = document.createElement('a');
      link.download = `annotated_job_${jobId ?? 'unknown'}_frame_${absFrame}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      message.success('Annotated image downloaded');
    } catch {
      message.error('Failed to export canvas image');
    }
  }, [jobId, absFrame]);

  // ── ML Model state ──────────────────────────────────────────────────
  const [availableModels, setAvailableModels] = useState<MLModelSummary[]>([]);
  const [selectedModelId, setSelectedModelId] = useState<string | null>(null);
  const [confidenceThreshold, setConfidenceThreshold] = useState(0.5);
  const [isPredicting, setIsPredicting] = useState(false);
  const [modelPopoverOpen, setModelPopoverOpen] = useState(false);

  useEffect(() => {
    modelsApi.listActive().then(setAvailableModels).catch(() => {});
  }, []);

  const handleRunPrediction = useCallback(async () => {
    if (!selectedModelId) {
      message.warning('Please select a model first');
      return;
    }
    setIsPredicting(true);
    try {
      const stage = konvaStageRef.current;
      const stageW = stage?.width() || 1000;
      const stageH = stage?.height() || 700;
      const result = await modelsApi.predict(
        selectedModelId, '', confidenceThreshold, imageUrl, stageW, stageH,
      );
      const newAnnotations: Annotation[] = result.predictions.map((p) => ({
        id: p.id || generateId(),
        type: p.type || 'rectangle',
        x: p.x,
        y: p.y,
        width: p.width,
        height: p.height,
        ...(p.points?.length ? { points: p.points } : {}),
        label: p.label,
        color: p.color || getColorForLabel(p.label, labels),
      }));
      addAnnotations(newAnnotations);
      message.success(`Added ${newAnnotations.length} predictions from ${result.model_name}`);
      setModelPopoverOpen(false);
    } catch {
      message.error('Prediction failed. Check if the model server is running.');
    } finally {
      setIsPredicting(false);
    }
  }, [selectedModelId, confidenceThreshold, addAnnotations, imageUrl, labels]);

  const menuItems = [
    { key: 'projects', label: 'Projects' },
    { key: 'tasks', label: 'Tasks' },
    { key: 'jobs', label: 'Jobs' },
    { key: 'export', label: 'Export' },
    { key: 'models', label: 'Models' },
  ];

  const handleMenuClick = (e: { key: string }) => {
    if (e.key === 'projects') navigate('/dashboard');
    else if (e.key === 'tasks') navigate('/dashboard/tasks');
    else if (e.key === 'jobs') navigate('/dashboard/jobs');
    else if (e.key === 'export') navigate('/dashboard/export');
    else if (e.key === 'models') navigate('/dashboard/models');
  };

  const allTools: { id: AnnotationTool; icon: React.ReactNode; label: string; shortcut: string }[] = [
    { id: 'select', icon: <AimOutlined />, label: 'Select', shortcut: 'V' },
    { id: 'rectangle', icon: <BorderOutlined />, label: 'Rectangle', shortcut: 'R' },
    { id: 'polygon', icon: <StarOutlined />, label: 'Polygon', shortcut: 'P' },
    { id: 'move', icon: <DragOutlined />, label: 'Move', shortcut: 'M' },
    { id: 'pan', icon: <DragOutlined style={{ transform: 'rotate(45deg)' }} />, label: 'Pan', shortcut: 'H' },
  ];

  const tools = annotationType === 'classification'
    ? allTools.filter((t) => t.id === 'select' || t.id === 'pan')
    : annotationType === 'segmentation'
      ? allTools
      : allTools;

  const handleAddTag = useCallback((label: string) => {
    const tag: Annotation = {
      id: generateId(),
      type: 'tag',
      x: 0, y: 0, width: 0, height: 0,
      label,
      color: getColorForLabel(label, labels),
    };
    addAnnotations([tag]);
  }, [labels, addAnnotations]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      switch (e.key.toLowerCase()) {
        case 'v': setSelectedTool('select'); setShowToolConfig(false); break;
        case 'r': setSelectedTool('rectangle'); setShowToolConfig(true); break;
        case 'p': setSelectedTool('polygon'); setShowToolConfig(true); break;
        case 'm': setSelectedTool('move'); setShowToolConfig(false); break;
        case 'h': setSelectedTool('pan'); setShowToolConfig(false); break;
        case 'delete':
        case 'backspace': deleteSelected(); break;
        case 'escape': clearSelection(); break;
        case 's':
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            handleSave();
          }
          break;
        case 'z':
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            if (e.shiftKey) redo();
            else undo();
          }
          break;
      }
    },
    [deleteSelected, clearSelection, undo, redo, handleSave],
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  const selectedAnnotation = annotations.find((a) => a.id === selectedId);

  return (
    <div className="h-screen flex flex-col bg-white">
      {/* Top Navigation */}
      <div
        className="flex items-center justify-between px-6 shrink-0"
        style={{ background: '#001529', height: '64px' }}
      >
        <div className="flex items-center gap-8">
          <div
            className="text-white font-bold tracking-wider cursor-pointer"
            style={{ fontSize: '20px' }}
            onClick={() => navigate('/dashboard')}
          >
            Annot
          </div>
          <Menu
            theme="dark"
            mode="horizontal"
            items={menuItems}
            onClick={handleMenuClick}
            style={{ background: 'transparent', border: 'none', minWidth: '500px' }}
          />
        </div>
        <Space size="large">
          <Space>
            <Avatar style={{ backgroundColor: '#1890ff' }} icon={<UserOutlined />} />
            <span className="text-white">{userName || 'User'}</span>
          </Space>
        </Space>
      </div>

      {/* Top Toolbar */}
      <div
        className="border-b px-4 py-2 flex items-center justify-between shrink-0"
        style={{ borderColor: '#e5e7eb' }}
      >
        <Space size="middle">
          <Button icon={<MenuOutlined />} />
          <Tooltip title="Save (Ctrl+S)">
            <Button
              type="primary"
              icon={isSaving ? <LoadingOutlined /> : <SaveOutlined />}
              loading={isSaving}
              onClick={handleSave}
            >
              Save
            </Button>
          </Tooltip>
          <Tooltip title="Undo (Ctrl+Z)">
            <Button icon={<UndoOutlined />} onClick={undo} />
          </Tooltip>
          <Tooltip title="Redo (Ctrl+Shift+Z)">
            <Button icon={<RedoOutlined />} onClick={redo} />
          </Tooltip>
          <Tooltip title="Delete selected (Del)">
            <Button
              icon={<DeleteOutlined />}
              danger
              disabled={!selectedId}
              onClick={deleteSelected}
            />
          </Tooltip>

          <div className="border-l mx-1 h-6" style={{ borderColor: '#d9d9d9' }} />

          <Tooltip title="Download Annotated Image">
            <Button
              icon={<CameraOutlined />}
              onClick={handleDownloadImage}
              disabled={annotations.length === 0}
            >
              Export Image
            </Button>
          </Tooltip>

          <div className="border-l mx-1 h-6" style={{ borderColor: '#d9d9d9' }} />

          <Popover
            open={modelPopoverOpen}
            onOpenChange={setModelPopoverOpen}
            trigger="click"
            placement="bottomLeft"
            content={
              <div style={{ width: 280 }} className="space-y-3">
                <div style={{ fontSize: 14, fontWeight: 600 }}>AI Model Predict</div>

                <div>
                  <label className="block mb-1" style={{ fontSize: 12, color: '#8c8c8c' }}>
                    Select Model
                  </label>
                  <Select
                    value={selectedModelId}
                    onChange={setSelectedModelId}
                    placeholder="Choose a model..."
                    style={{ width: '100%' }}
                    options={availableModels.map((m) => ({
                      value: m.model_id,
                      label: (
                        <div className="flex items-center gap-2">
                          <RobotOutlined style={{ color: '#8B5CF6' }} />
                          <span>{m.name}</span>
                          <span style={{ fontSize: 11, color: '#8c8c8c', marginLeft: 'auto' }}>
                            {m.model_type}
                          </span>
                        </div>
                      ),
                    }))}
                    notFoundContent={
                      <div className="text-center py-2" style={{ color: '#8c8c8c', fontSize: 12 }}>
                        No models available. Upload models in the Models page.
                      </div>
                    }
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label style={{ fontSize: 12, color: '#8c8c8c' }}>Confidence</label>
                    <span style={{ fontSize: 12, fontWeight: 500 }}>
                      {Math.round(confidenceThreshold * 100)}%
                    </span>
                  </div>
                  <Slider
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={confidenceThreshold}
                    onChange={setConfidenceThreshold}
                  />
                </div>

                <Button
                  type="primary"
                  block
                  icon={isPredicting ? <LoadingOutlined /> : <ThunderboltOutlined />}
                  loading={isPredicting}
                  disabled={!selectedModelId}
                  onClick={handleRunPrediction}
                  style={{ background: '#8B5CF6', borderColor: '#8B5CF6' }}
                >
                  {isPredicting ? 'Running...' : 'Run Prediction'}
                </Button>

                {selectedModelId && (
                  <div style={{ fontSize: 11, color: '#8c8c8c', textAlign: 'center' }}>
                    Predictions will be added as editable annotations
                  </div>
                )}
              </div>
            }
          >
            <Tooltip title="AI Model Predict">
              <Button
                icon={<RobotOutlined />}
                style={
                  modelPopoverOpen
                    ? { borderColor: '#8B5CF6', color: '#8B5CF6' }
                    : {}
                }
              />
            </Tooltip>
          </Popover>
        </Space>

        <Space size="middle">
          <Button
            icon={<StepBackwardOutlined />}
            disabled={frameSlot <= 0 || frameCount === 0}
            onClick={() => setFrameSlot((s) => Math.max(0, s - 1))}
          />
          <Button icon={<CaretRightOutlined />} disabled={frameCount === 0} />
          <Button
            icon={<StepForwardOutlined />}
            disabled={frameSlot >= maxFrameSlot || frameCount === 0}
            onClick={() => setFrameSlot((s) => Math.min(maxFrameSlot, s + 1))}
          />
          <div className="flex items-center gap-3 px-4">
            <span style={{ fontSize: '14px', fontWeight: 500 }}>
              Frame #{absFrame}
              {frameCount > 0 ? ` (${frameSlot + 1} / ${frameCount})` : ''}
            </span>
            <Slider
              min={0}
              max={maxFrameSlot}
              value={Math.min(frameSlot, maxFrameSlot)}
              onChange={setFrameSlot}
              disabled={frameCount === 0}
              style={{ width: 300 }}
            />
            <span style={{ fontSize: '14px', color: '#8c8c8c' }}>
              {frameCount === 0 ? 'No images in job' : `${frameCount} frame(s)`}
            </span>
          </div>
        </Space>

        <Space>
          <Tooltip title="Zoom In">
            <Button icon={<ZoomInOutlined />} />
          </Tooltip>
          <Tooltip title="Zoom Out">
            <Button icon={<ZoomOutOutlined />} />
          </Tooltip>
          <Button icon={<FullscreenOutlined />} />
        </Space>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Toolbar */}
        <div
          className="w-16 border-r flex flex-col items-center py-4 gap-2 shrink-0 relative"
          style={{ borderColor: '#e5e7eb', background: '#fafafa' }}
        >
          {tools.map((tool) => (
            <Tooltip key={tool.id} title={`${tool.label} (${tool.shortcut})`} placement="right">
              <Button
                type={selectedTool === tool.id ? 'primary' : 'text'}
                icon={tool.icon}
                style={{ width: '40px', height: '40px' }}
                onClick={() => {
                  setSelectedTool(tool.id);
                  setShowToolConfig(tool.id === 'rectangle' || tool.id === 'polygon');
                }}
              />
            </Tooltip>
          ))}

          <div className="border-t my-2 w-8" style={{ borderColor: '#e5e7eb' }} />

          <Tooltip title="Active Label" placement="right">
            <div
              className="w-10 h-10 rounded-md flex items-center justify-center cursor-pointer border"
              style={{
                borderColor: '#d9d9d9',
                background: getColorForLabel(currentLabel),
              }}
              onClick={() => setShowToolConfig((v) => !v)}
            >
              <span className="text-white text-xs font-bold">
                {currentLabel.slice(0, 2).toUpperCase()}
              </span>
            </div>
          </Tooltip>

          {/* Tool config panel */}
          {showToolConfig && (selectedTool === 'rectangle' || selectedTool === 'polygon') && (
            <ToolConfigPanel
              tool={selectedTool}
              currentLabel={currentLabel}
              labels={labels}
              drawingMethod={drawingMethod}
              drawingMode={drawingMode}
              onLabelChange={setCurrentLabel}
              onMethodChange={setDrawingMethod}
              onModeChange={setDrawingMode}
            />
          )}
        </div>

        {/* Canvas Area */}
        <div className="flex-1 relative">
          <AnnotationCanvas
            imageUrl={imageUrl}
            annotations={annotations.filter((a) => a.type !== 'tag')}
            selectedId={selectedId}
            hoveredId={hoveredId}
            activeTool={annotationType === 'classification' ? 'select' : selectedTool}
            opacity={opacity}
            showLabels={showLabels}
            onAddAnnotation={addAnnotation}
            onAddPolygonAnnotation={addPolygonAnnotation}
            onUpdateAnnotation={updateAnnotation}
            onSelectAnnotation={selectAnnotation}
            onClearSelection={clearSelection}
            onDrawingStart={() => setShowToolConfig(false)}
            stageRefCallback={handleStageRef}
          />

          {/* Classification tag panel overlay */}
          {annotationType === 'classification' && (
            <div className="absolute top-4 left-4 z-10" style={{
              background: '#fff', borderRadius: 8, padding: 16, minWidth: 220,
              boxShadow: '0 4px 16px rgba(0,0,0,0.12)', border: '1px solid #e5e7eb',
            }}>
              <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 12 }}>
                Image Tags
              </div>
              <div className="space-y-2 mb-3">
                {annotations.filter((a) => a.type === 'tag').map((tag) => (
                  <div key={tag.id} className="flex items-center justify-between p-2 rounded"
                    style={{ background: `${tag.color}12`, border: `1px solid ${tag.color}40` }}>
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-sm" style={{ background: tag.color }} />
                      <span style={{ fontSize: 13 }}>{tag.label}</span>
                    </div>
                    <Button type="text" size="small" danger icon={<DeleteOutlined />}
                      onClick={() => deleteAnnotation(tag.id)}
                      style={{ width: 24, height: 24, padding: 0 }} />
                  </div>
                ))}
              </div>
              <Select
                placeholder="Add a tag..."
                style={{ width: '100%' }}
                onChange={(val) => {
                  if (typeof val === 'string' && val) handleAddTag(val);
                }}
                options={labels
                  .filter((l) => !annotations.some((a) => a.type === 'tag' && a.label === l.name))
                  .map((l) => ({
                    value: l.name,
                    label: (
                      <div className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-sm" style={{ background: l.color }} />
                        <span>{l.name}</span>
                      </div>
                    ),
                  }))}
              />
            </div>
          )}

          {annotations.length === 0 && (
            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 pointer-events-none">
              <div
                className="px-4 py-2 rounded-lg text-sm"
                style={{ background: 'rgba(0,0,0,0.7)', color: '#a1a1aa' }}
              >
                {annotationType === 'classification'
                  ? 'Select labels from the tag panel to classify this image'
                  : 'Select Rectangle (R) or Polygon (P) tool and draw on the image to annotate'}
              </div>
            </div>
          )}
        </div>

        {/* Right Sidebar */}
        <div className="w-80 border-l flex flex-col shrink-0" style={{ borderColor: '#e5e7eb' }}>
          <Tabs defaultActiveKey="objects" className="flex-1" style={{ height: '100%' }}>
            <TabPane tab={`Objects (${annotations.length})`} key="objects">
              <div className="p-4 overflow-y-auto" style={{ maxHeight: 'calc(100vh - 380px)' }}>
                {annotations.length === 0 ? (
                  <div className="text-center py-8" style={{ color: '#8c8c8c' }}>
                    <BorderOutlined style={{ fontSize: '32px', marginBottom: '8px', display: 'block' }} />
                    <p>No annotations yet</p>
                    <p className="text-xs mt-1">Draw rectangles or polygons on the canvas</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {annotations.map((ann) => (
                      <div
                        key={ann.id}
                        className="p-3 border rounded-md cursor-pointer transition-colors"
                        style={{
                          borderColor:
                            ann.id === selectedId
                              ? ann.color
                              : ann.id === hoveredId
                                ? `${ann.color}80`
                                : '#e5e7eb',
                          background:
                            ann.id === selectedId
                              ? `${ann.color}08`
                              : ann.id === hoveredId
                                ? `${ann.color}06`
                                : 'transparent',
                        }}
                        onClick={() => selectAnnotation(ann.id)}
                        onMouseEnter={() => setHoveredId(ann.id)}
                        onMouseLeave={() => setHoveredId(null)}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <Select
                            value={ann.label}
                            size="small"
                            variant="borderless"
                            popupMatchSelectWidth={140}
                            style={{ marginLeft: '-8px', maxWidth: '140px' }}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(val) => {
                              updateAnnotation(ann.id, {
                                label: val,
                                color: getColorForLabel(val, labels),
                              });
                            }}
                            options={labels.map((l) => ({
                              value: l.name,
                              label: (
                                <div className="flex items-center gap-2">
                                  <div
                                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                                    style={{ background: l.color }}
                                  />
                                  <span style={{ fontSize: '12px' }}>{l.name}</span>
                                </div>
                              ),
                            }))}
                          />
                          <div className="flex items-center gap-1">
                            <span style={{ fontSize: '11px', color: '#8c8c8c' }}>
                              #{ann.id.slice(-4)}
                            </span>
                            <Button
                              type="text"
                              size="small"
                              danger
                              icon={<DeleteOutlined />}
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteAnnotation(ann.id);
                              }}
                              style={{ width: '24px', height: '24px', padding: 0 }}
                            />
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5" style={{ fontSize: '11px', color: '#8c8c8c' }}>
                          <div
                            className="w-2 h-2 rounded-sm shrink-0"
                            style={{ background: ann.color }}
                          />
                          {ann.type === 'tag'
                            ? 'Tag (image-level)'
                            : ann.type === 'polygon'
                              ? `Polygon · ${(ann.points?.length ?? 0) / 2} pts`
                              : `Rect · ${Math.round(ann.width)}×${Math.round(ann.height)}`}
                          {ann.type !== 'tag' && ` at (${Math.round(ann.x)}, ${Math.round(ann.y)})`}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </TabPane>

            <TabPane tab="Labels" key="labels">
              <div className="p-4">
                <div className="space-y-1">
                  {labels.filter((l) => !l.parentName).map((label) => {
                    const count = annotations.filter((a) => a.label === label.name).length;
                    const children = labels.filter((l) => l.parentName === label.name);
                    return (
                      <div key={label.name}>
                        <div
                          className="flex items-center justify-between p-2 rounded-md cursor-pointer hover:bg-gray-50"
                          onClick={() => setCurrentLabel(label.name)}
                          style={{
                            background: currentLabel === label.name ? '#f0f5ff' : undefined,
                          }}
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-4 h-4 rounded-sm" style={{ background: label.color }} />
                            <span style={{ fontSize: '13px' }}>{label.name}</span>
                          </div>
                          {count > 0 && (
                            <span className="px-2 py-0.5 rounded-full text-xs"
                              style={{ background: '#f0f0f0', color: '#595959' }}>{count}</span>
                          )}
                        </div>
                        {children.length > 0 && (
                          <div className="ml-6 space-y-0.5">
                            {children.map((child) => {
                              const cCount = annotations.filter((a) => a.label === child.name).length;
                              return (
                                <div key={child.name}
                                  className="flex items-center justify-between p-1.5 rounded cursor-pointer hover:bg-gray-50"
                                  onClick={() => setCurrentLabel(child.name)}
                                  style={{ background: currentLabel === child.name ? '#f0f5ff' : undefined }}>
                                  <div className="flex items-center gap-2">
                                    <div className="w-3 h-3 rounded-sm" style={{ background: child.color }} />
                                    <span style={{ fontSize: '12px' }}>{child.name}</span>
                                  </div>
                                  {cCount > 0 && (
                                    <span className="px-1.5 py-0.5 rounded-full"
                                      style={{ fontSize: '10px', background: '#f0f0f0', color: '#595959' }}>{cCount}</span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </TabPane>

            <TabPane tab="Details" key="details">
              <div className="p-4">
                {selectedAnnotation ? (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs mb-1" style={{ color: '#8c8c8c' }}>
                        Label
                      </label>
                      <Select
                        value={selectedAnnotation.label}
                        onChange={(val) =>
                          updateAnnotation(selectedAnnotation.id, {
                            label: val,
                            color: getColorForLabel(val, labels),
                          })
                        }
                        style={{ width: '100%' }}
                        options={labels.map((l) => ({
                          value: l.name,
                          label: (
                            <div className="flex items-center gap-2">
                              <div
                                className="w-3 h-3 rounded-sm"
                                style={{ background: l.color }}
                              />
                              <span>{l.name}</span>
                            </div>
                          ),
                        }))}
                      />
                    </div>
                    <div>
                      <label className="block text-xs mb-1" style={{ color: '#8c8c8c' }}>
                        Type
                      </label>
                      <div className="text-sm capitalize">{selectedAnnotation.type}</div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs mb-1" style={{ color: '#8c8c8c' }}>
                          X
                        </label>
                        <div className="text-sm font-mono">{Math.round(selectedAnnotation.x)}</div>
                      </div>
                      <div>
                        <label className="block text-xs mb-1" style={{ color: '#8c8c8c' }}>
                          Y
                        </label>
                        <div className="text-sm font-mono">{Math.round(selectedAnnotation.y)}</div>
                      </div>
                      <div>
                        <label className="block text-xs mb-1" style={{ color: '#8c8c8c' }}>
                          {selectedAnnotation.type === 'polygon' ? 'Vertices' : 'Width'}
                        </label>
                        <div className="text-sm font-mono">
                          {selectedAnnotation.type === 'polygon'
                            ? (selectedAnnotation.points?.length ?? 0) / 2
                            : Math.round(selectedAnnotation.width)}
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs mb-1" style={{ color: '#8c8c8c' }}>
                          {selectedAnnotation.type === 'polygon' ? 'Bounds' : 'Height'}
                        </label>
                        <div className="text-sm font-mono">
                          {selectedAnnotation.type === 'polygon'
                            ? `${Math.round(selectedAnnotation.width)}×${Math.round(selectedAnnotation.height)}`
                            : Math.round(selectedAnnotation.height)}
                        </div>
                      </div>
                    </div>
                    {/* Attributes from label definition */}
                    {(() => {
                      const labelDef = labels.find((l) => l.name === selectedAnnotation.label);
                      const attrs = labelDef?.attributes || [];
                      if (attrs.length === 0) return null;
                      return (
                        <div>
                          <label className="block text-xs mb-2" style={{ color: '#8c8c8c' }}>
                            Attributes
                          </label>
                          <div className="space-y-2">
                            {attrs.map((attr: { name: string; inputType: string; values?: string[] }) => (
                              <div key={attr.name}>
                                <label className="block text-xs mb-1" style={{ color: '#595959' }}>
                                  {attr.name}
                                </label>
                                {(attr.inputType === 'select' || attr.inputType === 'radio') && attr.values?.length ? (
                                  <Select
                                    size="small"
                                    style={{ width: '100%' }}
                                    value={selectedAnnotation.attributes?.[attr.name] as string || undefined}
                                    placeholder={`Select ${attr.name}`}
                                    onChange={(val) => updateAnnotation(selectedAnnotation.id, {
                                      attributes: { ...selectedAnnotation.attributes, [attr.name]: val },
                                    })}
                                    options={attr.values.map((v) => ({ value: v, label: v }))}
                                  />
                                ) : attr.inputType === 'checkbox' ? (
                                  <Switch
                                    size="small"
                                    checked={!!selectedAnnotation.attributes?.[attr.name]}
                                    onChange={(val) => updateAnnotation(selectedAnnotation.id, {
                                      attributes: { ...selectedAnnotation.attributes, [attr.name]: val },
                                    })}
                                  />
                                ) : (
                                  <input
                                    type={attr.inputType === 'number' ? 'number' : 'text'}
                                    className="w-full text-sm border rounded px-2 py-1"
                                    style={{ borderColor: '#d9d9d9' }}
                                    value={(selectedAnnotation.attributes?.[attr.name] as string) || ''}
                                    onChange={(e) => updateAnnotation(selectedAnnotation.id, {
                                      attributes: {
                                        ...selectedAnnotation.attributes,
                                        [attr.name]: attr.inputType === 'number' ? Number(e.target.value) : e.target.value,
                                      },
                                    })}
                                  />
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}

                    <Button
                      danger
                      block
                      icon={<DeleteOutlined />}
                      onClick={() => deleteAnnotation(selectedAnnotation.id)}
                    >
                      Delete Annotation
                    </Button>
                  </div>
                ) : (
                  <div className="text-center py-8" style={{ color: '#8c8c8c' }}>
                    <p>Select an annotation to view details</p>
                  </div>
                )}
              </div>
            </TabPane>
          </Tabs>

          {/* Appearance Panel */}
          <div className="border-t p-4 shrink-0" style={{ borderColor: '#e5e7eb' }}>
            <Collapse defaultActiveKey={['appearance']} ghost>
              <Panel header="Appearance" key="appearance">
                <div className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label style={{ fontSize: '13px' }}>Opacity</label>
                      <span style={{ fontSize: '13px' }}>{opacity}%</span>
                    </div>
                    <Slider min={10} max={100} value={opacity} onChange={setOpacity} />
                  </div>
                  <div className="flex items-center justify-between">
                    <label style={{ fontSize: '13px' }}>Color by label</label>
                    <Switch checked={colorByLabel} onChange={setColorByLabel} />
                  </div>
                  <div className="flex items-center justify-between">
                    <label style={{ fontSize: '13px' }}>Show labels</label>
                    <Switch checked={showLabels} onChange={setShowLabels} />
                  </div>
                </div>
              </Panel>
            </Collapse>
          </div>
        </div>
      </div>
    </div>
  );
}
