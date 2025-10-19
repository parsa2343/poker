import { createBrowserRouter } from "react-router-dom";
import Home from "./pages/Home";
import StartGame from "./pages/StartGame"; // <-- make sure this is here

function History() { return <div style={{ padding: 24 }}>History Page</div>; }
function Leaderboard() { return <div style={{ padding: 24 }}>Leaderboards Page</div>; }

export const router = createBrowserRouter([
  { path: "/", element: <Home /> },
  { path: "/new", element: <StartGame /> }, // <-- use it here
  { path: "/history", element: <History /> },
  { path: "/leaderboard", element: <Leaderboard /> },
]);