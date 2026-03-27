import { useState, useCallback, useRef } from 'react';
import {
  Annotation,
  createAnnotation,
  createPolygonAnnotation,
  normalizeRect,
  isValidAnnotation,
  isValidPolygon,
} from '../utils/annotationHelpers';

interface AnnotationHistory {
  past: Annotation[][];
  future: Annotation[][];
}

export function useAnnotations() {
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [currentLabel, setCurrentLabel] = useState('object');
  const historyRef = useRef<AnnotationHistory>({ past: [], future: [] });

  const pushHistory = useCallback((current: Annotation[]) => {
    historyRef.current.past.push(current);
    historyRef.current.future = [];
    if (historyRef.current.past.length > 50) {
      historyRef.current.past.shift();
    }
  }, []);

  const addAnnotation = useCallback(
    (x1: number, y1: number, x2: number, y2: number) => {
      const { x, y, width, height } = normalizeRect(x1, y1, x2, y2);
      if (!isValidAnnotation(width, height)) return null;

      const annotation = createAnnotation(x, y, width, height, currentLabel);
      setAnnotations((prev) => {
        pushHistory(prev);
        return [...prev, annotation];
      });
      setSelectedId(annotation.id);
      return annotation;
    },
    [currentLabel, pushHistory],
  );

  const updateAnnotation = useCallback(
    (id: string, changes: Partial<Annotation>) => {
      setAnnotations((prev) => {
        pushHistory(prev);
        return prev.map((ann) => (ann.id === id ? { ...ann, ...changes } : ann));
      });
    },
    [pushHistory],
  );

  const deleteAnnotation = useCallback(
    (id: string) => {
      setAnnotations((prev) => {
        pushHistory(prev);
        return prev.filter((ann) => ann.id !== id);
      });
      setSelectedId((prev) => (prev === id ? null : prev));
    },
    [pushHistory],
  );

  const deleteSelected = useCallback(() => {
    if (selectedId) deleteAnnotation(selectedId);
  }, [selectedId, deleteAnnotation]);

  const selectAnnotation = useCallback((id: string | null) => {
    setSelectedId(id);
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedId(null);
  }, []);

  const undo = useCallback(() => {
    const { past } = historyRef.current;
    if (past.length === 0) return;
    const previous = past.pop()!;
    setAnnotations((current) => {
      historyRef.current.future.push(current);
      return previous;
    });
  }, []);

  const redo = useCallback(() => {
    const { future } = historyRef.current;
    if (future.length === 0) return;
    const next = future.pop()!;
    setAnnotations((current) => {
      historyRef.current.past.push(current);
      return next;
    });
  }, []);

  const addPolygonAnnotation = useCallback(
    (points: number[]) => {
      if (!isValidPolygon(points)) return null;

      const annotation = createPolygonAnnotation(points, currentLabel);
      setAnnotations((prev) => {
        pushHistory(prev);
        return [...prev, annotation];
      });
      setSelectedId(annotation.id);
      return annotation;
    },
    [currentLabel, pushHistory],
  );

  const addAnnotations = useCallback(
    (newAnnotations: Annotation[]) => {
      if (!newAnnotations.length) return;
      setAnnotations((prev) => {
        pushHistory(prev);
        return [...prev, ...newAnnotations];
      });
    },
    [pushHistory],
  );

  const loadAnnotations = useCallback((loaded: Annotation[]) => {
    setAnnotations(loaded);
    setSelectedId(null);
    historyRef.current = { past: [], future: [] };
  }, []);

  const updateLabel = useCallback(
    (id: string, label: string) => {
      updateAnnotation(id, { label });
    },
    [updateAnnotation],
  );

  return {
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
    updateLabel,
  };
}
