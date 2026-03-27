import { useState, useRef, useCallback, useEffect } from 'react';
import { Stage, Layer, Rect, Line, Circle, Image as KonvaImage, Group, Text, Transformer } from 'react-konva';
import type Konva from 'konva';
import { Annotation, AnnotationTool, normalizeRect, distanceBetween, getPolygonBounds } from '../utils/annotationHelpers';

interface AnnotationCanvasProps {
  imageUrl: string | null;
  annotations: Annotation[];
  selectedId: string | null;
  hoveredId: string | null;
  activeTool: AnnotationTool;
  opacity: number;
  showLabels: boolean;
  onAddAnnotation: (x1: number, y1: number, x2: number, y2: number) => Annotation | null;
  onAddPolygonAnnotation: (points: number[]) => Annotation | null;
  onUpdateAnnotation: (id: string, changes: Partial<Annotation>) => void;
  onSelectAnnotation: (id: string | null) => void;
  onClearSelection: () => void;
  onDrawingStart?: () => void;
  stageRefCallback?: (stage: Konva.Stage | null) => void;
}

interface RectDrawingState {
  isDrawing: boolean;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
}

interface PolygonDrawingState {
  isDrawing: boolean;
  points: number[];
  currentX: number;
  currentY: number;
}

function useImage(url: string | null): [HTMLImageElement | undefined, string] {
  const [image, setImage] = useState<HTMLImageElement | undefined>(undefined);
  const [status, setStatus] = useState<string>('loading');

  useEffect(() => {
    if (!url) {
      setImage(undefined);
      setStatus('failed');
      return;
    }
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.src = url;
    img.onload = () => {
      setImage(img);
      setStatus('loaded');
    };
    img.onerror = () => {
      setStatus('failed');
    };
  }, [url]);

  return [image, status];
}

// --- Rectangle annotation shape ---

function AnnotationRect({
  annotation,
  isSelected,
  isHovered,
  opacity,
  showLabel,
  onSelect,
  onChange,
}: {
  annotation: Annotation;
  isSelected: boolean;
  isHovered: boolean;
  opacity: number;
  showLabel: boolean;
  onSelect: () => void;
  onChange: (changes: Partial<Annotation>) => void;
}) {
  const shapeRef = useRef<Konva.Rect>(null);
  const transformerRef = useRef<Konva.Transformer>(null);

  useEffect(() => {
    if (isSelected && transformerRef.current && shapeRef.current) {
      transformerRef.current.nodes([shapeRef.current]);
      transformerRef.current.getLayer()?.batchDraw();
    }
  }, [isSelected]);

  const handleDragEnd = (e: Konva.KonvaEventObject<DragEvent>) => {
    onChange({
      x: Math.round(e.target.x()),
      y: Math.round(e.target.y()),
    });
  };

  const handleTransformEnd = () => {
    const node = shapeRef.current;
    if (!node) return;
    const scaleX = node.scaleX();
    const scaleY = node.scaleY();
    node.scaleX(1);
    node.scaleY(1);
    onChange({
      x: Math.round(node.x()),
      y: Math.round(node.y()),
      width: Math.round(Math.max(5, node.width() * scaleX)),
      height: Math.round(Math.max(5, node.height() * scaleY)),
    });
  };

  return (
    <Group>
      <Rect
        ref={shapeRef}
        x={annotation.x}
        y={annotation.y}
        width={annotation.width}
        height={annotation.height}
        stroke={annotation.color}
        strokeWidth={isSelected ? 3 : isHovered ? 3 : 2}
        fill={isHovered && !isSelected ? `${annotation.color}30` : `${annotation.color}18`}
        opacity={opacity / 100}
        shadowColor={isHovered && !isSelected ? annotation.color : undefined}
        shadowBlur={isHovered && !isSelected ? 12 : 0}
        shadowOpacity={isHovered && !isSelected ? 0.6 : 0}
        draggable
        onClick={onSelect}
        onTap={onSelect}
        onDragEnd={handleDragEnd}
        onTransformEnd={handleTransformEnd}
        cornerRadius={2}
      />
      {showLabel && (
        <Group x={annotation.x} y={annotation.y - 22} listening={false}>
          <Rect
            width={Math.max(60, annotation.label.length * 8 + 24)}
            height={20}
            fill={annotation.color}
            cornerRadius={[4, 4, 0, 0]}
            opacity={opacity / 100}
          />
          <Text
            text={`${annotation.label} #${annotation.id.slice(-4)}`}
            fontSize={11}
            fontFamily="Inter, system-ui, sans-serif"
            fill="#ffffff"
            padding={4}
            width={Math.max(60, annotation.label.length * 8 + 24)}
          />
        </Group>
      )}
      {isSelected && (
        <Transformer
          ref={transformerRef}
          rotateEnabled={false}
          boundBoxFunc={(_oldBox, newBox) => {
            if (Math.abs(newBox.width) < 5 || Math.abs(newBox.height) < 5) return _oldBox;
            return newBox;
          }}
          borderStroke={annotation.color}
          anchorStroke={annotation.color}
          anchorFill="#ffffff"
          anchorSize={8}
          anchorCornerRadius={2}
        />
      )}
    </Group>
  );
}

// --- Polygon annotation shape ---

function AnnotationPolygon({
  annotation,
  isSelected,
  isHovered,
  opacity,
  showLabel,
  onSelect,
  onChange,
}: {
  annotation: Annotation;
  isSelected: boolean;
  isHovered: boolean;
  opacity: number;
  showLabel: boolean;
  onSelect: () => void;
  onChange: (changes: Partial<Annotation>) => void;
}) {
  const shapeRef = useRef<Konva.Line>(null);

  const handleDragEnd = (e: Konva.KonvaEventObject<DragEvent>) => {
    if (!annotation.points) return;
    const dx = e.target.x();
    const dy = e.target.y();

    // Translate all points by the drag delta, then reset position to 0,0
    const newPoints = annotation.points.map((val, i) =>
      i % 2 === 0 ? val + dx : val + dy,
    );
    const bounds = getPolygonBounds(newPoints);

    e.target.position({ x: 0, y: 0 });

    onChange({
      points: newPoints,
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
    });
  };

  if (!annotation.points || annotation.points.length < 4) return null;

  const labelX = annotation.x;
  const labelY = annotation.y - 22;

  return (
    <Group>
      <Line
        ref={shapeRef}
        points={annotation.points}
        stroke={annotation.color}
        strokeWidth={isSelected ? 3 : isHovered ? 3 : 2}
        fill={isHovered && !isSelected ? `${annotation.color}30` : `${annotation.color}18`}
        closed
        opacity={opacity / 100}
        shadowColor={isHovered && !isSelected ? annotation.color : undefined}
        shadowBlur={isHovered && !isSelected ? 12 : 0}
        shadowOpacity={isHovered && !isSelected ? 0.6 : 0}
        draggable
        onClick={onSelect}
        onTap={onSelect}
        onDragEnd={handleDragEnd}
        hitStrokeWidth={12}
      />

      {/* Vertex circles for selected polygons */}
      {isSelected &&
        annotation.points.reduce<React.ReactNode[]>((acc, _val, i) => {
          if (i % 2 !== 0) return acc;
          const vx = annotation.points![i];
          const vy = annotation.points![i + 1];
          acc.push(
            <Circle
              key={i}
              x={vx}
              y={vy}
              radius={5}
              fill="#ffffff"
              stroke={annotation.color}
              strokeWidth={2}
              draggable
              onDragMove={(e) => {
                const newPoints = [...annotation.points!];
                newPoints[i] = e.target.x();
                newPoints[i + 1] = e.target.y();
                const bounds = getPolygonBounds(newPoints);
                onChange({
                  points: newPoints,
                  x: bounds.x,
                  y: bounds.y,
                  width: bounds.width,
                  height: bounds.height,
                });
              }}
              onDragEnd={(e) => {
                // Reset circle position since points are absolute
                e.target.position({ x: annotation.points![i], y: annotation.points![i + 1] });
              }}
            />,
          );
          return acc;
        }, [])}

      {showLabel && (
        <Group x={labelX} y={labelY} listening={false}>
          <Rect
            width={Math.max(60, annotation.label.length * 8 + 24)}
            height={20}
            fill={annotation.color}
            cornerRadius={[4, 4, 0, 0]}
            opacity={opacity / 100}
          />
          <Text
            text={`${annotation.label} #${annotation.id.slice(-4)}`}
            fontSize={11}
            fontFamily="Inter, system-ui, sans-serif"
            fill="#ffffff"
            padding={4}
            width={Math.max(60, annotation.label.length * 8 + 24)}
          />
        </Group>
      )}
    </Group>
  );
}

// --- Main Canvas ---

const CLOSE_THRESHOLD = 12;

export function AnnotationCanvas({
  imageUrl,
  annotations,
  selectedId,
  hoveredId,
  activeTool,
  opacity,
  showLabels,
  onAddAnnotation,
  onAddPolygonAnnotation,
  onUpdateAnnotation,
  onSelectAnnotation,
  onClearSelection,
  onDrawingStart,
  stageRefCallback,
}: AnnotationCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const [containerSize, setContainerSize] = useState({ width: 800, height: 600 });

  useEffect(() => {
    stageRefCallback?.(stageRef.current);
    return () => stageRefCallback?.(null);
  }, [stageRefCallback]);

  const [rectDrawing, setRectDrawing] = useState<RectDrawingState>({
    isDrawing: false,
    startX: 0, startY: 0, currentX: 0, currentY: 0,
  });

  const [polyDrawing, setPolyDrawing] = useState<PolygonDrawingState>({
    isDrawing: false,
    points: [],
    currentX: 0,
    currentY: 0,
  });

  const [stagePos, setStagePos] = useState({ x: 0, y: 0 });
  const [scale, setScale] = useState(1);
  const [image] = useImage(imageUrl);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerSize({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
      }
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!image) return;
    const scaleX = containerSize.width / image.width;
    const scaleY = containerSize.height / image.height;
    const fitScale = Math.min(scaleX, scaleY, 1) * 0.9;
    setScale(fitScale);
    setStagePos({
      x: (containerSize.width - image.width * fitScale) / 2,
      y: (containerSize.height - image.height * fitScale) / 2,
    });
  }, [image, containerSize]);

  // Cancel polygon drawing when tool changes away from polygon
  useEffect(() => {
    if (activeTool !== 'polygon' && polyDrawing.isDrawing) {
      setPolyDrawing({ isDrawing: false, points: [], currentX: 0, currentY: 0 });
    }
  }, [activeTool, polyDrawing.isDrawing]);

  // Enter key auto-closes polygon; Escape cancels it
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (!polyDrawing.isDrawing) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        if (polyDrawing.points.length >= 6) {
          onAddPolygonAnnotation(polyDrawing.points);
        }
        setPolyDrawing({ isDrawing: false, points: [], currentX: 0, currentY: 0 });
      }
      if (e.key === 'Escape') {
        setPolyDrawing({ isDrawing: false, points: [], currentX: 0, currentY: 0 });
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [polyDrawing, onAddPolygonAnnotation]);

  const getPointerPosition = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return null;
    const pointer = stage.getPointerPosition();
    if (!pointer) return null;
    return {
      x: (pointer.x - stagePos.x) / scale,
      y: (pointer.y - stagePos.y) / scale,
    };
  }, [stagePos, scale]);

  const isClickOnEmpty = useCallback((e: Konva.KonvaEventObject<MouseEvent>) => {
    return e.target === e.target.getStage() || e.target.getClassName() === 'Image';
  }, []);

  // --- Rectangle drawing handlers ---

  const handleMouseDown = useCallback(
    (e: Konva.KonvaEventObject<MouseEvent>) => {
      if (activeTool === 'pan' || activeTool === 'polygon') return;

      const clickedOnEmpty = isClickOnEmpty(e);

      if (activeTool === 'rectangle' && clickedOnEmpty) {
        const pos = getPointerPosition();
        if (!pos) return;
        onClearSelection();
        onDrawingStart?.();
        setRectDrawing({
          isDrawing: true,
          startX: pos.x, startY: pos.y,
          currentX: pos.x, currentY: pos.y,
        });
      } else if (activeTool === 'select' && clickedOnEmpty) {
        onClearSelection();
      }
    },
    [activeTool, getPointerPosition, onClearSelection, isClickOnEmpty],
  );

  const handleMouseMove = useCallback(() => {
    const pos = getPointerPosition();
    if (!pos) return;

    if (rectDrawing.isDrawing) {
      setRectDrawing((prev) => ({ ...prev, currentX: pos.x, currentY: pos.y }));
    }
    if (polyDrawing.isDrawing) {
      setPolyDrawing((prev) => ({ ...prev, currentX: pos.x, currentY: pos.y }));
    }
  }, [rectDrawing.isDrawing, polyDrawing.isDrawing, getPointerPosition]);

  const handleMouseUp = useCallback(() => {
    if (!rectDrawing.isDrawing) return;
    onAddAnnotation(rectDrawing.startX, rectDrawing.startY, rectDrawing.currentX, rectDrawing.currentY);
    setRectDrawing({ isDrawing: false, startX: 0, startY: 0, currentX: 0, currentY: 0 });
  }, [rectDrawing, onAddAnnotation]);

  // --- Polygon drawing handlers ---

  const handleCanvasClick = useCallback(
    (e: Konva.KonvaEventObject<MouseEvent>) => {
      if (activeTool !== 'polygon') return;
      if (!isClickOnEmpty(e)) return;

      const pos = getPointerPosition();
      if (!pos) return;

      if (!polyDrawing.isDrawing) {
        onClearSelection();
        onDrawingStart?.();
        setPolyDrawing({
          isDrawing: true,
          points: [pos.x, pos.y],
          currentX: pos.x,
          currentY: pos.y,
        });
        return;
      }

      // Check if clicking near the first vertex to close the polygon
      const firstX = polyDrawing.points[0];
      const firstY = polyDrawing.points[1];
      const dist = distanceBetween(pos.x, pos.y, firstX, firstY);
      const closeThreshold = CLOSE_THRESHOLD / scale;

      if (polyDrawing.points.length >= 6 && dist < closeThreshold) {
        onAddPolygonAnnotation(polyDrawing.points);
        setPolyDrawing({ isDrawing: false, points: [], currentX: 0, currentY: 0 });
        return;
      }

      setPolyDrawing((prev) => ({
        ...prev,
        points: [...prev.points, pos.x, pos.y],
      }));
    },
    [activeTool, polyDrawing, getPointerPosition, onClearSelection, onAddPolygonAnnotation, scale, isClickOnEmpty],
  );

  const handleCanvasDblClick = useCallback(
    (e: Konva.KonvaEventObject<MouseEvent>) => {
      if (activeTool !== 'polygon' || !polyDrawing.isDrawing) return;
      if (!isClickOnEmpty(e)) return;

      if (polyDrawing.points.length >= 6) {
        onAddPolygonAnnotation(polyDrawing.points);
      }
      setPolyDrawing({ isDrawing: false, points: [], currentX: 0, currentY: 0 });
    },
    [activeTool, polyDrawing, onAddPolygonAnnotation, isClickOnEmpty],
  );

  // --- Right-click to auto-close polygon ---

  const handleContextMenu = useCallback(
    (e: Konva.KonvaEventObject<PointerEvent>) => {
      e.evt.preventDefault();
      if (activeTool !== 'polygon' || !polyDrawing.isDrawing) return;
      if (polyDrawing.points.length >= 6) {
        onAddPolygonAnnotation(polyDrawing.points);
      }
      setPolyDrawing({ isDrawing: false, points: [], currentX: 0, currentY: 0 });
    },
    [activeTool, polyDrawing, onAddPolygonAnnotation],
  );

  // --- Zoom / Pan ---

  const handleWheel = useCallback(
    (e: Konva.KonvaEventObject<WheelEvent>) => {
      e.evt.preventDefault();
      const stage = stageRef.current;
      if (!stage) return;
      const pointer = stage.getPointerPosition();
      if (!pointer) return;

      const scaleBy = 1.08;
      const oldScale = scale;
      const newScale = e.evt.deltaY < 0 ? oldScale * scaleBy : oldScale / scaleBy;
      const clampedScale = Math.max(0.1, Math.min(5, newScale));

      const mousePointTo = {
        x: (pointer.x - stagePos.x) / oldScale,
        y: (pointer.y - stagePos.y) / oldScale,
      };
      setScale(clampedScale);
      setStagePos({
        x: pointer.x - mousePointTo.x * clampedScale,
        y: pointer.y - mousePointTo.y * clampedScale,
      });
    },
    [scale, stagePos],
  );

  const handleStageDragEnd = useCallback((e: Konva.KonvaEventObject<DragEvent>) => {
    if (e.target !== stageRef.current) return;
    setStagePos({ x: e.target.x(), y: e.target.y() });
  }, []);

  // --- Drawing preview geometry ---

  const drawingRect = rectDrawing.isDrawing
    ? normalizeRect(rectDrawing.startX, rectDrawing.startY, rectDrawing.currentX, rectDrawing.currentY)
    : null;

  const polyPreviewPoints = polyDrawing.isDrawing
    ? [...polyDrawing.points, polyDrawing.currentX, polyDrawing.currentY]
    : null;

  // Determine if mouse is near the first polygon vertex (for close affordance)
  const isNearFirstVertex =
    polyDrawing.isDrawing &&
    polyDrawing.points.length >= 6 &&
    distanceBetween(
      polyDrawing.currentX,
      polyDrawing.currentY,
      polyDrawing.points[0],
      polyDrawing.points[1],
    ) < CLOSE_THRESHOLD / scale;

  const cursorStyle =
    activeTool === 'rectangle' || activeTool === 'polygon'
      ? 'crosshair'
      : activeTool === 'pan'
        ? 'grab'
        : 'default';

  return (
    <div
      ref={containerRef}
      className="w-full h-full overflow-hidden"
      style={{ background: '#1e1e2e', cursor: cursorStyle }}
    >
      <Stage
        ref={stageRef}
        width={containerSize.width}
        height={containerSize.height}
        x={stagePos.x}
        y={stagePos.y}
        scaleX={scale}
        scaleY={scale}
        draggable={activeTool === 'pan'}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onClick={handleCanvasClick}
        onDblClick={handleCanvasDblClick}
        onContextMenu={handleContextMenu}
        onWheel={handleWheel}
        onDragEnd={handleStageDragEnd}
      >
        <Layer>
          {image && <KonvaImage image={image} />}

          {annotations.map((ann) =>
            ann.type === 'polygon' ? (
              <AnnotationPolygon
                key={ann.id}
                annotation={ann}
                isSelected={ann.id === selectedId}
                isHovered={ann.id === hoveredId}
                opacity={opacity}
                showLabel={showLabels}
                onSelect={() => onSelectAnnotation(ann.id)}
                onChange={(changes) => onUpdateAnnotation(ann.id, changes)}
              />
            ) : (
              <AnnotationRect
                key={ann.id}
                annotation={ann}
                isSelected={ann.id === selectedId}
                isHovered={ann.id === hoveredId}
                opacity={opacity}
                showLabel={showLabels}
                onSelect={() => onSelectAnnotation(ann.id)}
                onChange={(changes) => onUpdateAnnotation(ann.id, changes)}
              />
            ),
          )}

          {/* Rectangle drawing preview */}
          {drawingRect && (
            <Rect
              x={drawingRect.x}
              y={drawingRect.y}
              width={drawingRect.width}
              height={drawingRect.height}
              stroke="#3B82F6"
              strokeWidth={2}
              fill="rgba(59, 130, 246, 0.1)"
              dash={[6, 3]}
              listening={false}
            />
          )}

          {/* Polygon drawing preview */}
          {polyPreviewPoints && polyPreviewPoints.length >= 4 && (
            <>
              <Line
                points={polyPreviewPoints}
                stroke="#3B82F6"
                strokeWidth={2}
                fill="rgba(59, 130, 246, 0.08)"
                closed={false}
                dash={[6, 3]}
                listening={false}
              />
              {/* Closing guide line from cursor to first vertex (when 3+ pts) */}
              {polyDrawing.points.length >= 6 && (
                <Line
                  points={[
                    polyDrawing.currentX, polyDrawing.currentY,
                    polyDrawing.points[0], polyDrawing.points[1],
                  ]}
                  stroke="#3B82F6"
                  strokeWidth={1}
                  dash={[4, 4]}
                  opacity={0.4}
                  listening={false}
                />
              )}
              {/* Placed vertices */}
              {polyDrawing.points.reduce<React.ReactNode[]>((acc, _val, i) => {
                if (i % 2 !== 0) return acc;
                const isFirst = i === 0;
                acc.push(
                  <Circle
                    key={`pv-${i}`}
                    x={polyDrawing.points[i]}
                    y={polyDrawing.points[i + 1]}
                    radius={isFirst && isNearFirstVertex ? 8 : 4}
                    fill={isFirst ? '#3B82F6' : '#ffffff'}
                    stroke="#3B82F6"
                    strokeWidth={2}
                    listening={false}
                  />,
                );
                return acc;
              }, [])}
              {/* Hint text near cursor */}
              {polyDrawing.points.length >= 6 && (
                <Text
                  x={polyDrawing.currentX + 14}
                  y={polyDrawing.currentY - 8}
                  text={isNearFirstVertex ? 'Click to close' : 'Enter / Right-click to close'}
                  fontSize={11}
                  fontFamily="Inter, system-ui, sans-serif"
                  fill="#94a3b8"
                  listening={false}
                />
              )}
            </>
          )}
        </Layer>
      </Stage>
    </div>
  );
}
