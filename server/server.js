require('dotenv').config();

const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const cors = require('cors');
const mongoose = require('mongoose');

const loginRoutes = require('./routes/userLogin');
const spacesRoutes = require('./routes/spaces');

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 7000;

const allowedOrigins = [
  'http://localhost:5173',
  'https://meta-storm.vercel.app',
  process.env.CLIENT_URL,
].filter(Boolean);

const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    credentials: true,
  },
});

app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/', (req, res) => {
  res.send('Welcome to the MetaStorm server..');
});

app.use('/api', loginRoutes);
app.use('/api/spaces', spacesRoutes);

const rooms = {};

io.on('connection', (socket) => {
  socket.on('join-space', ({ roomId, name, avatarIndex, pos, heading }) => {
    if (!roomId) return;

    socket.join(roomId);
    socket.data.roomId = roomId;

    if (!rooms[roomId]) rooms[roomId] = {};
    rooms[roomId][socket.id] = {
      id: socket.id,
      name: name || 'Guest',
      avatarIndex: Number(avatarIndex) || 0,
      pos: pos || { x: 0, y: 0, z: 9 },
      heading: heading ?? Math.PI,
      moving: false,
    };

    socket.emit('space-players', rooms[roomId]);

    socket.to(roomId).emit('player-joined', rooms[roomId][socket.id]);
  });

  socket.on('player-move', ({ roomId, pos, heading, moving }) => {
    const rid = roomId || socket.data.roomId;
    if (!rid || !rooms[rid]?.[socket.id]) return;

    rooms[rid][socket.id].pos = pos;
    rooms[rid][socket.id].heading = heading;
    rooms[rid][socket.id].moving = Boolean(moving);

    socket.to(rid).emit('player-moved', {
      id: socket.id,
      pos,
      heading,
      moving: Boolean(moving),
    });
  });

  const handleLeave = () => {
    const rid = socket.data.roomId;
    if (!rid || !rooms[rid]) return;

    delete rooms[rid][socket.id];
    socket.to(rid).emit('player-left', socket.id);

    if (Object.keys(rooms[rid]).length === 0) {
      delete rooms[rid];
    }
  };

  socket.on('leave-space', handleLeave);
  socket.on('disconnect', handleLeave);
});

async function start() {
  const uri = process.env.MONGO_URI;

  if (!uri) {
    console.error('MONGO_URI is missing');
    process.exit(1);
  }

  try {
    await mongoose.connect(uri);
    console.log('MongoDB connected');
  } catch (err) {
    console.error('MongoDB connection failed', err.message);
    process.exit(1);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on PORT: ${PORT}`);
  });
}

start();