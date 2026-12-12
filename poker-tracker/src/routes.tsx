import { createHashRouter } from "react-router-dom";
import Home from "./pages/Home";
import StartGame from "./pages/StartGame";
import History from "./pages/History";
import GameDetails from "./pages/GameDetails";
import Leaderboard from "./pages/Leaderboard";
import Calculator from "./pages/Calculator";

const router = createHashRouter([
  { path: "/", element: <Home /> },
  { path: "/calculator", element: <Calculator /> },
  { path: "/new", element: <StartGame /> },
  { path: "/history", element: <History /> },
  { path: "/history/:id", element: <GameDetails /> },
  { path: "/leaderboard", element: <Leaderboard /> },
  { path: "*", element: <Home /> },
]);

export default router;