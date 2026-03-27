/**
 * Centralised API client for the annotation platform.
 *
 * Every function here maps 1-to-1 to a backend endpoint and returns
 * typed data the frontend components already expect.
 *
 * Token management:
 *   - Access token is stored in localStorage
 *   - Refresh token is stored in localStorage
 *   - An Axios interceptor auto-refreshes expired access tokens
 */

import axios, { type AxiosInstance, type InternalAxiosRequestConfig } from "axios";

const BASE_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8000/api";

// ---------------------------------------------------------------------------
// Axios instance + interceptors
// ---------------------------------------------------------------------------

const api: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = localStorage.getItem("access_token");
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && !original._retry) {
      original._retry = true;
      try {
        const refresh = localStorage.getItem("refresh_token");
        if (!refresh) throw new Error("No refresh token");
        const { data } = await axios.post(`${BASE_URL}/auth/refresh/`, {
          refresh,
        });
        localStorage.setItem("access_token", data.access);
        localStorage.setItem("refresh_token", data.refresh);
        original.headers.Authorization = `Bearer ${data.access}`;
        return api(original);
      } catch {
        localStorage.removeItem("access_token");
        localStorage.removeItem("refresh_token");
        window.location.href = "/";
      }
    }
    return Promise.reject(error);
  }
);

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

export const authApi = {
  register: (email: string, username: string, password: string) =>
    api.post("/auth/register/", { email, username, password }).then((r) => {
      localStorage.setItem("access_token", r.data.access);
      localStorage.setItem("refresh_token", r.data.refresh);
      return r.data;
    }),

  login: (email: string, password: string) =>
    api.post("/auth/login/", { email, password }).then((r) => {
      localStorage.setItem("access_token", r.data.access);
      localStorage.setItem("refresh_token", r.data.refresh);
      return r.data;
    }),

  logout: () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
  },

  me: () => api.get("/auth/me/").then((r) => r.data),

  /** Usernames for assignee dropdowns */
  listUsersForAssign: (search = "") =>
    api
      .get("/auth/users/assign/", { params: { search } })
      .then((r) => r.data as { user_id: string; username: string; email: string }[]),
};

// ---------------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------------

export const projectsApi = {
  list: (search = "") =>
    api.get("/projects/", { params: { search } }).then((r) => r.data),

  get: (projectId: string) =>
    api.get(`/projects/${projectId}/`).then((r) => r.data),

  create: (name: string, labels: object[] = []) =>
    api.post("/projects/", { name, labels }).then((r) => r.data),

  update: (projectId: string, data: { name?: string; labels?: object[] }) =>
    api.put(`/projects/${projectId}/`, data).then((r) => r.data),

  delete: (projectId: string) => api.delete(`/projects/${projectId}/`),
};

// ---------------------------------------------------------------------------
// Tasks
// ---------------------------------------------------------------------------

export const tasksApi = {
  list: (search = "") =>
    api.get("/tasks/", { params: { search } }).then((r) => r.data),

  listForProject: (projectId: string) =>
    api.get(`/projects/${projectId}/tasks/`).then((r) => r.data),

  get: (taskId: string) => api.get(`/tasks/${taskId}/`).then((r) => r.data),

  create: (
    projectId: string,
    payload: {
      name: string;
      subset?: string;
      annotation_type?: string;
      assignee?: string;
      default_ml_model_id?: string;
      labels?: object[];
    }
  ) =>
    api
      .post(`/projects/${projectId}/tasks/`, {
        name: payload.name,
        subset: payload.subset ?? "Train",
        annotation_type: payload.annotation_type ?? "detection",
        assignee: payload.assignee ?? "",
        default_ml_model_id: payload.default_ml_model_id ?? "",
        labels: payload.labels ?? [],
      })
      .then((r) => r.data),

  update: (taskId: string, data: Record<string, unknown>) =>
    api.patch(`/tasks/${taskId}/`, data).then((r) => r.data),

  delete: (taskId: string) => api.delete(`/tasks/${taskId}/`),

  uploadImages: (taskId: string, files: File[]) => {
    const form = new FormData();
    files.forEach((f) => form.append("images", f));
    return api
      .post(`/tasks/${taskId}/data/`, form, {
        headers: { "Content-Type": "multipart/form-data" },
      })
      .then((r) => r.data);
  },

  listImages: (taskId: string) =>
    api.get(`/tasks/${taskId}/data/`).then((r) => r.data),
};

// ---------------------------------------------------------------------------
// Jobs
// ---------------------------------------------------------------------------

export const jobsApi = {
  /** When assignee is set (exact username), returns only that user's jobs */
  list: (search = "", assignee = "") =>
    api
      .get("/jobs/", { params: { search, assignee } })
      .then((r) => r.data),

  listForTask: (taskId: string) =>
    api.get(`/tasks/${taskId}/jobs/`).then((r) => r.data),

  get: (jobId: string) => api.get(`/jobs/${jobId}/`).then((r) => r.data),

  create: (taskId: string, data: {
    assignee?: string;
    job_type?: string;
    frame_selection_method?: string;
    quantity?: number;
    frame_count?: number;
    seed?: number | null;
  }) =>
    api.post(`/tasks/${taskId}/jobs/`, data).then((r) => r.data),

  update: (jobId: string, data: Record<string, unknown>) =>
    api.patch(`/jobs/${jobId}/`, data).then((r) => r.data),

  delete: (jobId: string) => api.delete(`/jobs/${jobId}/`),

  /** Get the image list for a job's frame range */
  getFrames: (jobId: string) =>
    api.get(`/jobs/${jobId}/data/`).then((r) => r.data),
};

// ---------------------------------------------------------------------------
// Annotations (core engine)
// ---------------------------------------------------------------------------

import type { Annotation } from "../utils/annotationHelpers";

export const annotationsApi = {
  /**
   * Resume flow — load the saved annotation state for a frame.
   * Returns { shapes, version } where shapes is an Annotation[].
   */
  load: (jobId: string, frame = 0) =>
    api
      .get(`/jobs/${jobId}/annotations/`, { params: { frame } })
      .then((r) => r.data),

  /**
   * Save / auto-save annotations.
   *
   * @param jobId   - The job being annotated
   * @param frame   - Current frame index
   * @param shapes  - The full Annotation[] array from useAnnotations
   * @param autoSave - true for debounced auto-save, false for explicit save
   */
  save: (
    jobId: string,
    frame: number,
    shapes: Annotation[],
    autoSave = false,
    annotationType = "detection"
  ) =>
    api
      .put(`/jobs/${jobId}/annotations/`, {
        frame,
        shapes: shapes.map((s) => ({
          id: s.id,
          type: s.type,
          x: s.x,
          y: s.y,
          width: s.width,
          height: s.height,
          ...(s.points?.length ? { points: s.points } : {}),
          label: s.label,
          color: s.color,
          ...(s.parentLabel ? { parent_label: s.parentLabel } : {}),
          ...(s.attributes && Object.keys(s.attributes).length
            ? { attributes: s.attributes }
            : {}),
        })),
        auto_save: autoSave,
        annotation_type: annotationType,
      })
      .then((r) => r.data),

  /** Delete a single shape from the server state */
  deleteShape: (jobId: string, shapeId: string, frame = 0) =>
    api
      .delete(`/jobs/${jobId}/annotations/${shapeId}/`, {
        params: { frame },
      })
      .then((r) => r.data),

  /** Get version history for a frame */
  history: (jobId: string, frame = 0) =>
    api
      .get(`/jobs/${jobId}/annotations/history/`, { params: { frame } })
      .then((r) => r.data),

  /** Get a full snapshot by ID */
  snapshot: (snapshotId: string) =>
    api.get(`/annotations/snapshots/${snapshotId}/`).then((r) => r.data),

  /** Export all annotations for a job (ML pipeline) */
  export: (jobId: string) =>
    api.get(`/jobs/${jobId}/annotations/export/`).then((r) => r.data),

  /**
   * Get a server-rendered annotated image (PNG) for a frame.
   * Returns the raw PNG blob for download.
   */
  renderImage: (jobId: string, frame = 0, imageUrl = ""): Promise<Blob> =>
    api
      .get(`/jobs/${jobId}/annotations/render/`, {
        params: { frame, image_url: imageUrl },
        responseType: "blob",
      })
      .then((r) => r.data),
};

// ---------------------------------------------------------------------------
// ML Models
// ---------------------------------------------------------------------------

export interface MLModelSummary {
  model_id: string;
  name: string;
  model_type: string;
  framework: string;
}

export interface PredictionResult {
  model_id: string;
  model_name: string;
  model_type: string;
  predictions: Annotation[];
}

export const modelsApi = {
  list: (params?: { type?: string; status?: string; search?: string }) =>
    api.get("/models/", { params }).then((r) => r.data),

  /** Active models only — for the workbench selector dropdown */
  listActive: (): Promise<MLModelSummary[]> =>
    api.get("/models/active/").then((r) => r.data),

  get: (modelId: string) =>
    api.get(`/models/${modelId}/`).then((r) => r.data),

  create: (data: {
    name: string;
    model_type: string;
    framework?: string;
    description?: string;
    labels?: string[];
  }) => api.post("/models/", data).then((r) => r.data),

  delete: (modelId: string) => api.delete(`/models/${modelId}/`),

  /**
   * Run model inference on the current image.
   * Returns predictions as Konva-compatible Annotation shapes.
   */
  predict: (
    modelId: string,
    imageId = "",
    confidenceThreshold = 0.5,
    imageUrl = "",
    imageWidth = 0,
    imageHeight = 0,
  ): Promise<PredictionResult> =>
    api
      .post("/models/predict/", {
        model_id: modelId,
        image_id: imageId,
        image_url: imageUrl,
        image_width: imageWidth,
        image_height: imageHeight,
        confidence_threshold: confidenceThreshold,
      })
      .then((r) => r.data),
};

// ---------------------------------------------------------------------------
// Export (ZIP downloads)
// ---------------------------------------------------------------------------

export const exportApi = {
  downloadZip: (
    jobId: string,
    format: "yolo" | "coco" | "custom" = "yolo",
    imageWidth = 1280,
    imageHeight = 720
  ): Promise<Blob> =>
    api
      .get(`/jobs/${jobId}/annotations/export-zip/`, {
        params: { 
          export_format: format, 
          image_width: imageWidth, 
          image_height: imageHeight
        },
        responseType: "blob",
      })
      .then((r) => r.data),
};

export default api;
