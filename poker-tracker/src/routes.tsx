import { createBrowserRouter } from "react-router-dom";
import Home from "./pages/Home";
import StartGame from "./pages/StartGame";
import History from "./pages/History";
import GameDetails from "./pages/GameDetails";
import Leaderboard from "./pages/Leaderboard";

const router = createBrowserRouter([
  { path: "/", element: <Home /> },
  { path: "/new", element: <StartGame /> },
  { path: "/history", element: <History /> },
  { path: "/history/:id", element: <GameDetails /> },
  { path: "/leaderboard", element: <Leaderboard /> },
]);

export default router;