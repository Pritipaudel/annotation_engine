export type AnnotationType = 'rectangle' | 'polygon' | 'tag';

export interface Annotation {
  id: string;
  type: AnnotationType;
  x: number;
  y: number;
  width: number;
  height: number;
  points?: number[];
  label: string;
  parentLabel?: string;
  attributes?: Record<string, string | boolean | number>;
  color: string;
}

export type AnnotationTool = 'select' | 'rectangle' | 'polygon' | 'move' | 'pan';

export interface LabelDef {
  name: string;
  color: string;
  parentName?: string;
  type?: string;
  attributes?: {
    name: string;
    inputType: string;
    values?: string[];
  }[];
}

const FALLBACK_COLORS = [
  '#3B82F6', '#F97316', '#EF4444', '#10B981',
  '#8B5CF6', '#EC4899', '#F59E0B', '#06B6D4',
  '#A855F7', '#14B8A6', '#f44336', '#9c27b0',
];

let colorIndex = 0;
const assignedColors: Record<string, string> = {};

export function getColorForLabel(
  label: string,
  labels?: LabelDef[],
): string {
  if (labels) {
    const match = labels.find((l) => l.name === label);
    if (match) return match.color;
  }
  if (assignedColors[label]) return assignedColors[label];
  const color = FALLBACK_COLORS[colorIndex % FALLBACK_COLORS.length];
  assignedColors[label] = color;
  colorIndex++;
  return color;
}

export function generateId(): string {
  return `ann_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

export function createAnnotation(
  x: number,
  y: number,
  width: number,
  height: number,
  label: string = 'object',
  labels?: LabelDef[],
): Annotation {
  return {
    id: generateId(),
    type: 'rectangle',
    x,
    y,
    width,
    height,
    label,
    color: getColorForLabel(label, labels),
  };
}

export function createPolygonAnnotation(
  points: number[],
  label: string = 'object',
  labels?: LabelDef[],
): Annotation {
  const bounds = getPolygonBounds(points);
  return {
    id: generateId(),
    type: 'polygon',
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    points,
    label,
    color: getColorForLabel(label, labels),
  };
}

export function createTagAnnotation(
  label: string,
  labels?: LabelDef[],
): Annotation {
  return {
    id: generateId(),
    type: 'tag',
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    label,
    color: getColorForLabel(label, labels),
  };
}

export function getPolygonBounds(points: number[]): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < points.length; i += 2) {
    minX = Math.min(minX, points[i]);
    maxX = Math.max(maxX, points[i]);
    minY = Math.min(minY, points[i + 1]);
    maxY = Math.max(maxY, points[i + 1]);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

const MIN_POLYGON_POINTS = 3;

export function isValidPolygon(points: number[]): boolean {
  return points.length >= MIN_POLYGON_POINTS * 2;
}

export function distanceBetween(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  return Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
}

export function clampPosition(
  x: number,
  y: number,
  width: number,
  height: number,
  canvasWidth: number,
  canvasHeight: number,
): { x: number; y: number } {
  return {
    x: Math.max(0, Math.min(x, canvasWidth - width)),
    y: Math.max(0, Math.min(y, canvasHeight - height)),
  };
}

export function normalizeRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): { x: number; y: number; width: number; height: number } {
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    width: Math.abs(x2 - x1),
    height: Math.abs(y2 - y1),
  };
}

const MIN_ANNOTATION_SIZE = 5;

export function isValidAnnotation(width: number, height: number): boolean {
  return Math.abs(width) >= MIN_ANNOTATION_SIZE && Math.abs(height) >= MIN_ANNOTATION_SIZE;
}

export function buildLabelHierarchy(labels: LabelDef[]): {
  roots: LabelDef[];
  childrenOf: Record<string, LabelDef[]>;
} {
  const childrenOf: Record<string, LabelDef[]> = {};
  const roots: LabelDef[] = [];

  for (const label of labels) {
    if (label.parentName) {
      if (!childrenOf[label.parentName]) childrenOf[label.parentName] = [];
      childrenOf[label.parentName].push(label);
    } else {
      roots.push(label);
    }
  }

  return { roots, childrenOf };
}
