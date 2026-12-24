require('dotenv').config();

const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const loginRoutes = require('./routes/userLogin');
const spacesRoutes = require('./routes/spaces');
const questionRoutes = require('./routes/questions'); 
const internal_quiz_route = require('./routes/internalQuiz');

const Space = require('./models/Space');
const { createPresence } = require('./presence');

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 7000;


const allowedOrigins = [
  'http://localhost:5173',
  "http://127.0.0.1:5173",
  'https://meta-storm.vercel.app',
  process.env.CLIENT_URL,
].filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  })
);

const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    credentials: true,
  },
});

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/', (req, res) => {
  res.send('Welcome to the MetaStorm server..');
});

app.use('/api', loginRoutes);
app.use('/api/spaces', spacesRoutes);
app.use('/api/questions', questionRoutes);
app.use('/api', internal_quiz_route);


io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (token && token !== 'null' && token !== 'undefined') {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET_KEY);
      const key = decoded?.email || decoded?.guest_id;
      if (key) socket.data.userKey = String(key).trim().toLowerCase();
    } catch (err) {
    
    }
  }
  next();
});

const rooms = {};

const COMM = 'comm:';
const MAX_PLAYERS = 10;
const MAX_CALL_SIZE = 6;
const HISTORY_LIMIT = 50;
const chatHistory = {};
const callMembers = {}; // spaceId -> { socketId: name }

// who is online where: feeds the dashboard cards and the in-space player list
const presence = createPresence(io, rooms, MAX_PLAYERS);

const cleanName = (n) => String(n || 'Guest').replace(/\s+/g, ' ').trim().slice(0, 20) || 'Guest';

io.on('connection', (socket) => {
  presence.register(socket);

  const handleLeave = () => {
    const rid = socket.data.roomId;
    if (!rid || !rooms[rid]) return;

    delete rooms[rid][socket.id];
    socket.to(rid).emit('player-left', socket.id);

    if (Object.keys(rooms[rid]).length === 0) {
      delete rooms[rid];
    }

    socket.leave(rid);
    socket.data.roomId = null;

    presence.changed(rid);
  };

  socket.on('join-space', ({ roomId, name, avatarIndex, pos, heading } = {}) => {
    if (!roomId) return;

    if (socket.data.roomId && socket.data.roomId !== roomId) {
      handleLeave();
    }

    if (!rooms[roomId]) rooms[roomId] = {};

    // Remove any previous stale socket belonging to the same logged-in user
    const userKey = socket.data.userKey;
    if (userKey) {
      for (const [sid, player] of Object.entries(rooms[roomId])) {
        if (sid !== socket.id && player.userKey === userKey) {
          delete rooms[roomId][sid];
          socket.to(roomId).emit('player-left', sid);
        }
      }
    }

    const current_members = Object.keys(rooms[roomId]).length;
    if (current_members >= MAX_PLAYERS && !rooms[roomId][socket.id]) {
      // stale removal above may have changed the room, so refresh watchers
      presence.changed(roomId);
      return socket.emit('space-full', {
        message: `Maximum of ${MAX_PLAYERS} players are allowed in this space.`,
      });
    }

    socket.join(roomId);
    socket.data.roomId = roomId;

    rooms[roomId][socket.id] = {
      id: socket.id,
      userKey: userKey || null,
      name: cleanName(name),
      avatarIndex: Number(avatarIndex) || 0,
      pos: pos || { x: 0, y: 0, z: 9 },
      heading: heading ?? Math.PI,
      moving: false,
    };

    socket.emit('space-players', rooms[roomId]);
    socket.to(roomId).emit('player-joined', rooms[roomId][socket.id]);

    presence.changed(roomId);
  });

  socket.on('player-move', ({ roomId, pos, heading, moving } = {}) => {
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

  socket.on('leave-space', handleLeave);

  /* ----- chat ----- */
  const leaveCall = () => {
    const rid = socket.data.commRoom;
    if (!rid || !callMembers[rid]?.[socket.id]) return;

    delete callMembers[rid][socket.id];
    for (const pid of Object.keys(callMembers[rid])) {
      io.to(pid).emit('call-peer-left', socket.id);
    }
    if (Object.keys(callMembers[rid]).length === 0) delete callMembers[rid];
  };

  const leaveComm = () => {
    leaveCall();
    const rid = socket.data.commRoom;
    if (rid) socket.leave(COMM + rid);
    socket.data.commRoom = null;
  };

  socket.on('comm-join', async ({ roomId, name } = {}) => {
    try {
      if (!socket.data.userKey) {
        return socket.emit('comm-error', 'Please sign in again to use chat.');
      }
      if (!mongoose.isValidObjectId(roomId)) {
        return socket.emit('comm-error', 'Invalid space.');
      }

      // only members of the space may chat or call
      const space = await Space.findById(roomId).select('ownerEmail members.emailId');
      const key = socket.data.userKey;
      const allowed =
        space && (space.ownerEmail === key || space.members.some((m) => m.emailId === key));
      if (!allowed) {
        return socket.emit('comm-error', 'You are not a member of this space.');
      }

      leaveComm();
      socket.data.commRoom = String(roomId);
      socket.data.commName = cleanName(name);
      socket.join(COMM + roomId);

      socket.emit('comm-ready', {
        id: socket.id,
        history: chatHistory[roomId] || [],
      });
    } catch (err) {
      console.log('comm-join error:', err.message);
      socket.emit('comm-error', 'Could not join chat.');
    }
  });

  socket.on('chat-send', ({ text } = {}) => {
    const rid = socket.data.commRoom;
    if (!rid) return;

    // simple rate limit: 8 messages per 5 seconds
    const now = Date.now();
    socket.data.chatTimes = (socket.data.chatTimes || []).filter((t) => now - t < 5000);
    if (socket.data.chatTimes.length >= 8) return;
    socket.data.chatTimes.push(now);

    const clean = String(text || '').trim().slice(0, 500);
    if (!clean) return;

    const msg = {
      id: `${now}-${socket.id.slice(0, 4)}`,
      from: { id: socket.id, name: socket.data.commName },
      text: clean,
      ts: now,
    };

    chatHistory[rid] = [...(chatHistory[rid] || []), msg].slice(-HISTORY_LIMIT);
    io.to(COMM + rid).emit('chat-message', msg);
  });

  /* ----- video call (WebRTC signaling) ----- */
  socket.on('call-join', () => {
    const rid = socket.data.commRoom;
    if (!rid) return;

    if (!callMembers[rid]) callMembers[rid] = {};
    const members = callMembers[rid];

    if (!members[socket.id] && Object.keys(members).length >= MAX_CALL_SIZE) {
      return socket.emit('call-full', MAX_CALL_SIZE);
    }

    // the newcomer offers to everyone already in the call
    const existing = Object.entries(members).map(([id, name]) => ({ id, name }));
    members[socket.id] = socket.data.commName;

    socket.emit('call-peers', existing);
    for (const { id } of existing) {
      io.to(id).emit('call-peer-joined', { id: socket.id, name: socket.data.commName });
    }
  });

  socket.on('call-leave', leaveCall);

  socket.on('rtc-signal', ({ to, data } = {}) => {
    const rid = socket.data.commRoom;
    const members = rid && callMembers[rid];
    // only relay between two people who are both in this space's call
    if (!members || !members[socket.id] || !members[to] || !data) return;
    io.to(to).emit('rtc-signal', { from: socket.id, data });
  });

  socket.on('comm-leave', leaveComm);

  socket.on('disconnect', () => {
    handleLeave();
    leaveComm();
  });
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