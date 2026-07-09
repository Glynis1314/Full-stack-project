import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import "./styles.css";

import Layout from "./components/Layout";
import NewAnalysis from "./pages/NewAnalysis";
import Results from "./pages/Results";
import HistoryPage from "./pages/History";
import ComparePage from "./pages/Compare";
import Login from "./pages/Login";
import Register from "./pages/Register";
import { fetchHealth, fetchMe } from "./lib/api";

function App() {
  const [apiStatus, setApiStatus] = useState("checking");
  const [user, setUser] = useState(null);
  const [userLoading, setUserLoading] = useState(true);
  const [lastAnalysisId, setLastAnalysisId] = useState(() => localStorage.getItem("lastAnalysisId"));

  useEffect(() => {
    fetchHealth()
      .then(() => setApiStatus("online"))
      .catch(() => setApiStatus("offline"));

    const token = localStorage.getItem("token");
    if (token) {
      fetchMe()
        .then((res) => {
          setUser(res);
        })
        .catch(() => {
          localStorage.removeItem("token");
        })
        .finally(() => setUserLoading(false));
    } else {
      setUserLoading(false);
    }
  }, []);

  const handleLoginSuccess = (userData) => {
    setUser(userData);
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("lastAnalysisId");
    setUser(null);
    setLastAnalysisId(null);
  };

  if (userLoading) {
    return (
      <div style={{ display: "flex", height: "100vh", alignItems: "center", justifyContent: "center", background: "var(--bg-0)", color: "var(--text-secondary)" }}>
        Loading onboarding agent...
      </div>
    );
  }

  return (
    <BrowserRouter>
      {user ? (
        <Layout apiStatus={apiStatus} user={user} onLogout={handleLogout}>
          <Routes>
            <Route
              path="/"
              element={
                <NewAnalysis
                  apiStatus={apiStatus}
                  onCreated={(id) => {
                    setLastAnalysisId(id);
                    localStorage.setItem("lastAnalysisId", id);
                  }}
                />
              }
            />
            <Route
              path="/results"
              element={
                lastAnalysisId
                  ? <Navigate to={`/results/${lastAnalysisId}`} replace />
                  : <Results />
              }
            />
            <Route path="/results/:id" element={<Results />} />
            <Route path="/compare" element={<ComparePage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      ) : (
        <Routes>
          <Route path="/login" element={<Login onLoginSuccess={handleLoginSuccess} />} />
          <Route path="/register" element={<Register onLoginSuccess={handleLoginSuccess} />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      )}
    </BrowserRouter>
  );
}

createRoot(document.getElementById("root")).render(<App />);
