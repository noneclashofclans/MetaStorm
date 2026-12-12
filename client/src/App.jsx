import React from 'react'
import { Routes, Route } from 'react-router-dom'
import Landing from './pages/Landing'
import Login from './pages/Login'
import Register from './pages/Register'
import Dashboard from './pages/Dashboard'
import EventHall from './pages/Event_hall'
import Classroom from './pages/Classroom'
import OfficeLounge from './pages/OfficeLounge'
import Forest from './pages/Forest'
import AvatarSelect from './pages/AvatarSelect'
import { SpaceRedirect, SpaceRoom } from "./pages/SpacePage";

const App = () => {
  return (
    <Routes>
      <Route path='/' element={<Landing />}></Route>
      <Route path='/signin' element={<Login />}></Route>
      <Route path='/signup' element={<Register />}></Route>
      <Route path='/dashboard' element={<Dashboard />}></Route>
      <Route path='/avatar-select' element={<AvatarSelect />}></Route>
      
      {/* For testing */}
      <Route path='/event_hall' element={<EventHall />}></Route>
      <Route path='/classroom' element={<Classroom />}></Route>
      <Route path='/office' element={<OfficeLounge />}></Route>
      <Route path='/forest' element={<Forest />}></Route>

      {/* Actual Ones */}
      <Route path='/space/:id' element={<SpaceRedirect />}></Route>
      <Route path='/space/:id/classroom' element={<SpaceRoom template="classroom" />}></Route>
      <Route path='/space/:id/office' element={<SpaceRoom template="office" />}></Route>
      <Route path='/space/:id/event_hall' element={<SpaceRoom template="event" />}></Route>
      <Route path='/space/:id/forest' element={<SpaceRoom template="forest" />}></Route>
    </Routes>
  )
}

export default App