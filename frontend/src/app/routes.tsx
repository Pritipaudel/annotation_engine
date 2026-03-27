import { createBrowserRouter } from "react-router";
import { Layout } from "./components/Layout";
import { Login } from "./components/Login";
import { Signup } from "./components/Signup";
import { ProjectsDashboard } from "./components/ProjectsDashboard";
import { CreateProject } from "./components/CreateProject";
import { ProjectDetail } from "./components/ProjectDetail";
import { TasksList } from "./components/TasksList";
import { TaskDetail } from "./components/TaskDetail";
import { JobsList } from "./components/JobsList";
import { ModelsDashboard } from "./components/ModelsDashboard";
import { ExportDashboard } from "./components/ExportDashboard";
import { AnnotationWorkbench } from "./components/AnnotationWorkbench";

export const router = createBrowserRouter([
  {
    path: "/",
    Component: Login,
  },
  {
    path: "/signup",
    Component: Signup,
  },
  {
    path: "/dashboard",
    Component: Layout,
    children: [
      { index: true, Component: ProjectsDashboard },
      { path: "create-project", Component: CreateProject },
      { path: "projects/:id", Component: ProjectDetail },
      { path: "tasks", Component: TasksList },
      { path: "tasks/:id", Component: TaskDetail },
      { path: "jobs", Component: JobsList },
      { path: "export", Component: ExportDashboard },
      { path: "models", Component: ModelsDashboard },
    ],
  },
  {
    path: "/dashboard/jobs/:id/annotate",
    Component: AnnotationWorkbench,
  },
]);