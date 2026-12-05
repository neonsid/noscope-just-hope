import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AddRoom } from './pages/AddRoom'
import { Capture } from './pages/capture/Capture'
import { CreateHome } from './pages/CreateHome'
import { DebugPage } from './pages/DebugPage'
import { HomeHub } from './pages/HomeHub'
import { HomesList } from './pages/HomesList'
import { StoreProvider } from './store'

// HashRouter keeps deep links working on any static host without rewrite rules.
export default function App() {
  return (
    <StoreProvider>
      <HashRouter>
        <Routes>
          <Route path="/" element={<HomesList />} />
          <Route path="/new" element={<CreateHome />} />
          <Route path="/debug" element={<DebugPage />} />
          <Route path="/home/:homeId" element={<Navigate to="rooms" replace />} />
          <Route path="/home/:homeId/rooms/new" element={<AddRoom />} />
          <Route path="/home/:homeId/room/:roomId/capture" element={<Capture />} />
          <Route path="/home/:homeId/:tab" element={<HomeHub />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </HashRouter>
    </StoreProvider>
  )
}
