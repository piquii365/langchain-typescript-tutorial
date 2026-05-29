import React from "react";
import Register from "../pages/Register";
import Login from "../pages/Login";
import Chat from "../pages/Chat";
import NotFound from "../pages/NotFound";
import Layout from "../components/layout/Layout";
import AdminDocuments from "../pages/AdminDocuments";

import { createBrowserRouter } from "react-router-dom";

export const router = createBrowserRouter([
  {
    path: "/chat",
    element: React.createElement(Layout),
    errorElement: React.createElement(NotFound),
    children: [
      {
        index: true,
        element: React.createElement(Chat),
      },
      {
        path: "admin/docs",
        element: React.createElement(AdminDocuments),
      },
    ],
  },
  {
    path: "/auth",
    children: [
      {
        path: "login",
        element: React.createElement(Login),
      },
      {
        path: "register",
        element: React.createElement(Register),
      },
    ],
  },
]);
