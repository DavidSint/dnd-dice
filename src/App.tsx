import type { ReactElement } from "react";
import { Route, BrowserRouter as Router, Routes } from "react-router-dom";
import { Footer } from "./Components";
import { LoadGamePage, Page } from "./Pages";

function App(): ReactElement {
  return (
    <Router>
      <div className="app-shell">
        <Routes>
          <Route path="/" element={<LoadGamePage />} />
          <Route path="/:gameId" element={<Page />} />
        </Routes>
        <Footer />
      </div>
    </Router>
  );
}

export default App;
